"""研究流水线：问题拆解 → 检索 → 观点提取 → 证据判定。

额度纪律（直答仅 100 次/天）：
  - 拆解 1 次；观点提取 1 次；证据判定 1 次 → 每次研究固定消耗 3 次直答。
  - 检索按子问题并发，知乎 + 全网各一次，消耗的是 5000/天 的搜索额度。
  - 任何一步失败都如实写入 research.error，绝不用假数据兜底。

真实性纪律：
  - 模型给出的 source_id 必须命中真实材料，否则丢弃该引用。
  - quote 必须能在材料正文中逐字找到，否则置空并把关系降级为 unknown。
"""
import json
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

from . import prompts
from .db import db
from .llm import chat, chat_json, LLMError
from .zhihu import zhihu_search, global_search, ZhihuError

MAX_SOURCES_FOR_LLM = 18      # 送进模型的材料上限，控制上下文体积
SNIPPET_LIMIT = 900           # 单条材料截断长度
SEARCH_WORKERS = 2            # 并发数：实测 5 并发会触发 Code=30001 限流
SEARCH_GAP = 0.45             # 每次检索之间的间隔（秒）
SEARCH_RETRY = 2              # 限流后的重试次数
VALID_RELATIONS = {"direct_support", "partial_support", "refute", "irrelevant", "unknown"}
VALID_STANCES = {"support", "oppose", "conditional", "supplement"}
VALID_KINDS = {"fact", "premise", "goal", "population", "time", "value",
               "complementary", "contradiction"}


def _now() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def _set_stage(rid: str, stage: str, note: str, status: str = "running") -> None:
    with db() as conn:
        conn.execute(
            "UPDATE research SET status=?, stage=?, stage_note=?, updated_at=? WHERE id=?",
            (status, stage, note, _now(), rid),
        )


def _fail(rid: str, stage: str, err: str) -> None:
    with db() as conn:
        conn.execute(
            "UPDATE research SET status='failed', stage=?, stage_note=?, error=?, updated_at=? WHERE id=?",
            (stage, "研究未能完成", err, _now(), rid),
        )


def _norm(text: str) -> str:
    """归一化空白字符，用于 quote 的逐字校验。"""
    return re.sub(r"\s+", "", text or "")


def _claim_key(text: str) -> str:
    """观点去重用的文本键：去空白、标点与大小写差异。"""
    return re.sub(r"[\s\W_]+", "", (text or "").lower())


def _claim_similarity(a: str, b: str) -> float:
    """中文主张相似度：包含关系按长度比例，否则用二字词组 Jaccard。"""
    x, y = _claim_key(a), _claim_key(b)
    if not x or not y:
        return 0.0
    if x in y or y in x:
        return min(len(x), len(y)) / max(len(x), len(y))
    gx = {x[i:i + 2] for i in range(len(x) - 1)}
    gy = {y[i:i + 2] for i in range(len(y) - 1)}
    return len(gx & gy) / max(1, len(gx | gy))


def _dedupe_claims(items: list[dict], threshold: float = 0.82) -> list[dict]:
    """对模型输出的观点做确定性去重；只合并同立场且文本高度相近的主张。"""
    kept: list[dict] = []
    for item in items:
        best_idx, best_score = None, 0.0
        for i, k in enumerate(kept):
            if k.get("stance") != item.get("stance"):
                continue
            score = _claim_similarity(item.get("claim", ""), k.get("claim", ""))
            if score > best_score:
                best_idx, best_score = i, score
        if best_idx is not None and best_score >= threshold:
            target = kept[best_idx]
            target["merged_from"] = int(target.get("merged_from") or 1) + 1
            merged_sids = list(target.get("source_ids") or [])
            for sid in item.get("source_ids") or []:
                if sid not in merged_sids:
                    merged_sids.append(sid)
            target["source_ids"] = merged_sids
            continue
        kept.append({
            "claim": item.get("claim", ""),
            "stance": item.get("stance", "supplement"),
            "scope": item.get("scope"),
            "conditions": item.get("conditions"),
            "source_ids": list(item.get("source_ids") or []),
            "merged_from": 1,
        })
    return kept


# ── 阶段一：拆解 ─────────────────────────────────────────────────
def decompose(rid: str, question: str) -> dict:
    _set_stage(rid, "decompose", "正在理解并拆解问题")
    data = chat_json([
        {"role": "system", "content": prompts.DECOMPOSE_SYS},
        {"role": "user", "content": prompts.DECOMPOSE_USER.format(
            question=question, json_only=prompts.JSON_ONLY)},
    ])

    subs = data.get("subquestions") or []
    if not isinstance(subs, list) or not subs:
        raise LLMError("问题拆解未返回任何子问题")

    cleaned = []
    seen = set()
    for s in subs:
        if not isinstance(s, dict):
            continue
        q = (s.get("q") or "").strip()
        if not q or q in seen:          # 去重，避免换汤不换药
            continue
        seen.add(q)
        kws = [k.strip() for k in (s.get("keywords") or []) if isinstance(k, str) and k.strip()]
        cleaned.append({"q": q, "why": (s.get("why") or "").strip() or None,
                        "keywords": kws or [q]})
    if not cleaned:
        raise LLMError("问题拆解结果为空")

    with db() as conn:
        conn.execute("DELETE FROM subquestion WHERE research_id=?", (rid,))
        for i, s in enumerate(cleaned):
            conn.execute(
                "INSERT INTO subquestion (research_id, idx, text, rationale, keywords, selected)"
                " VALUES (?,?,?,?,?,1)",
                (rid, i, s["q"], s["why"], json.dumps(s["keywords"], ensure_ascii=False)),
            )
    data["subquestions"] = cleaned
    return data


# ── 阶段二：检索 ─────────────────────────────────────────────────
def collect_sources(rid: str, question: str, subs: list[dict]) -> tuple[list[dict], list[str]]:
    """并发检索。返回 (入库后的材料, 失败说明)。部分失败不中断整体。"""
    _set_stage(rid, "search", "正在检索知乎社区与全网资料")

    queries: list[tuple[str, str]] = [("zhihu", question), ("web", question)]
    for s in subs[:4]:
        for kw in s["keywords"][:2]:
            queries.append(("zhihu", kw))
    for s in subs[:2]:
        if s["keywords"]:
            queries.append(("web", s["keywords"][0]))

    # 去重查询，避免重复消耗额度
    uniq, seen_q = [], set()
    for scope, q in queries:
        key = (scope, q)
        if key not in seen_q:
            seen_q.add(key)
            uniq.append(key)

    errors: list[str] = []
    lock = threading.Lock()

    def run(item):
        """单次检索，遇限流（Code=30001）退避重试。"""
        scope, q = item
        last = ""
        for attempt in range(SEARCH_RETRY + 1):
            try:
                with lock:                      # 串行化发起时刻，平滑请求速率
                    time.sleep(SEARCH_GAP)
                return zhihu_search(q, 6) if scope == "zhihu" else global_search(q, 5)
            except ZhihuError as exc:
                last = str(exc)
                if "30001" in last or "rate limit" in last.lower():
                    time.sleep(1.2 * (attempt + 1))
                    continue
                break
        errors.append(f"[{scope}] {q}: {last}")
        return []

    with ThreadPoolExecutor(max_workers=SEARCH_WORKERS) as pool:
        batches = list(pool.map(run, uniq))

    # 按 URL 去重入库
    stored, seen_url = [], set()
    with db() as conn:
        for batch in batches:
            for s in batch:
                url = (s.get("url") or "").strip()
                if not url or url in seen_url:
                    continue
                seen_url.add(url)
                cur = conn.execute(
                    "INSERT OR IGNORE INTO source (research_id, platform, title, url, author,"
                    " published_at, snippet, content_kind, voteup, comment_cnt, query, fetched_at)"
                    " VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                    (rid, s["platform"], s["title"], url, s["author"], s["published_at"],
                     s["snippet"], s["content_kind"], s["voteup"], s["comment_cnt"],
                     s["query"], _now()),
                )
                if cur.lastrowid:
                    s = dict(s)
                    s["id"] = cur.lastrowid
                    stored.append(s)
        conn.execute("UPDATE research SET source_count=?, updated_at=? WHERE id=?",
                     (len(stored), _now(), rid))
    return stored, errors


def _materials_block(sources: list[dict]) -> tuple[str, dict[int, dict]]:
    """渲染材料清单，并返回『模型可见编号 → 材料』映射。"""
    lines, mapping = [], {}
    for n, s in enumerate(sources, 1):
        mapping[n] = s
        meta = [s["platform"] == "zhihu" and "知乎" or "全网"]
        if s.get("author"):
            meta.append(f"作者{s['author']}")
        if s.get("published_at"):
            meta.append(s["published_at"])
        if s.get("voteup") is not None:
            meta.append(f"赞{s['voteup']}")
        body = (s.get("snippet") or "")[:SNIPPET_LIMIT]
        lines.append(f"[S{n}]（{' / '.join(meta)}）{s.get('title') or '无标题'}\n{body}\n")
    return "\n".join(lines), mapping


# ── 阶段三：观点提取 ─────────────────────────────────────────────
def extract_viewpoints(rid: str, question: str, sources: list[dict]) -> tuple[list[dict], list[str]]:
    _set_stage(rid, "viewpoints", "正在归纳不同观点")
    picked = sources[:MAX_SOURCES_FOR_LLM]
    block, mapping = _materials_block(picked)

    data = chat_json([
        {"role": "system", "content": prompts.EXTRACT_SYS},
        {"role": "user", "content": prompts.EXTRACT_USER.format(
            guard=prompts.GUARD, question=question, materials=block,
            json_only=prompts.JSON_ONLY)},
    ])

    raw = data.get("viewpoints") or []
    cleaned: list[dict] = []
    for v in raw:
        if not isinstance(v, dict):
            continue
        claim = (v.get("claim") or "").strip()
        if not claim:
            continue
        stance = v.get("stance") if v.get("stance") in VALID_STANCES else "supplement"
        # 只保留命中真实材料的引用
        sids = [mapping[i]["id"] for i in (v.get("source_ids") or [])
                if isinstance(i, int) and i in mapping]
        cleaned.append({
            "claim": claim, "stance": stance,
            "scope": (v.get("scope") or "").strip() or None,
            "conditions": (v.get("conditions") or "").strip() or None,
            "source_ids": sids,
        })

    # 确定性去重：不依赖模型自报的 merged_from
    deduped = _dedupe_claims(cleaned)

    rows = []
    with db() as conn:
        conn.execute("DELETE FROM viewpoint WHERE research_id=?", (rid,))
        idx = 0
        for v in deduped:
            claim, stance, sids = v["claim"], v["stance"], v["source_ids"]
            cur = conn.execute(
                "INSERT INTO viewpoint (research_id, idx, claim, stance, scope, conditions,"
                " evidence_status, origin, merged_from) VALUES (?,?,?,?,?,?,?,?,?)",
                (rid, idx, claim, stance, v["scope"], v["conditions"],
                 "insufficient", "source" if sids else "model", v["merged_from"]),
            )
            rows.append({"id": cur.lastrowid, "idx": idx, "claim": claim,
                         "stance": stance, "source_ids": sids})
            idx += 1
    return rows, data.get("uncovered_angles") or []


# ── 阶段四：证据判定 ─────────────────────────────────────────────
def judge_evidence(rid: str, viewpoints: list[dict], sources: list[dict]) -> list[dict]:
    """只判定模型自己声明过关联的配对，避免组合爆炸与额度浪费。"""
    _set_stage(rid, "evidence", "正在核对证据与观点的对应关系")
    picked = sources[:MAX_SOURCES_FOR_LLM]
    block, mapping = _materials_block(picked)
    rev = {s["id"]: n for n, s in mapping.items()}       # 真实 id → 模型编号

    pairs = []
    for v in viewpoints:
        for sid in v["source_ids"][:4]:
            if sid in rev:
                pairs.append((v, sid))
    if not pairs:
        return []

    vp_block = "\n".join(f"[V{v['idx'] + 1}] {v['claim']}" for v in viewpoints)
    pair_block = "\n".join(
        f"- viewpoint_id={v['idx'] + 1}, source_id={rev[sid]}" for v, sid in pairs)

    data = chat_json([
        {"role": "system", "content": prompts.EVIDENCE_SYS},
        {"role": "user", "content": prompts.EVIDENCE_USER.format(
            guard=prompts.GUARD, viewpoints=vp_block, materials=block,
            pairs=pair_block, json_only=prompts.JSON_ONLY)},
    ])

    by_idx = {v["idx"] + 1: v for v in viewpoints}
    out = []
    with db() as conn:
        conn.execute("DELETE FROM evidence WHERE research_id=?", (rid,))
        for j in data.get("judgements") or []:
            if not isinstance(j, dict):
                continue
            v = by_idx.get(j.get("viewpoint_id"))
            src = mapping.get(j.get("source_id"))
            if not v or not src:
                continue
            rel = j.get("relation")
            if rel not in VALID_RELATIONS:
                rel = "unknown"

            # 逐字校验 quote：对不上就作废并降级，杜绝模型改写原文
            quote = (j.get("quote") or "").strip() or None
            if quote and _norm(quote) not in _norm(src.get("snippet") or ""):
                quote = None
                if rel in ("direct_support", "partial_support", "refute"):
                    rel = "unknown"

            conn.execute(
                "INSERT OR IGNORE INTO evidence (research_id, viewpoint_id, source_id,"
                " relation, quote, note) VALUES (?,?,?,?,?,?)",
                (rid, v["id"], src["id"], rel, quote, (j.get("note") or "").strip() or None),
            )
            out.append({"viewpoint_id": v["id"], "source_id": src["id"],
                        "relation": rel, "quote_ok": quote is not None})

        # 依据证据分布回填观点的证据状态
        for v in viewpoints:
            rels = [r[0] for r in conn.execute(
                "SELECT relation FROM evidence WHERE viewpoint_id=?", (v["id"],)).fetchall()]
            sup = sum(r in ("direct_support", "partial_support") for r in rels)
            ref = sum(r == "refute" for r in rels)
            if sup and ref:
                st = "disputed"
            elif sup:
                st = "supported"
            elif ref:
                st = "refuted"
            else:
                st = "insufficient"
            conn.execute("UPDATE viewpoint SET evidence_status=? WHERE id=?", (st, v["id"]))
    return out


# ── 阶段五：观点冲突分析 ─────────────────────────────────────────
def _shared_source_ids(conn, a_id: int, b_id: int) -> list[int]:
    """两个观点共同引用的材料；没有共同材料时返回空列表。"""
    rows = conn.execute(
        "SELECT source_id FROM evidence WHERE viewpoint_id IN (?,?)"
        " GROUP BY source_id HAVING COUNT(DISTINCT viewpoint_id)=2",
        (a_id, b_id)).fetchall()
    return [r[0] for r in rows]


def analyze_conflicts(rid: str, question: str, viewpoints: list[dict]) -> dict:
    """识别观点之间的真实关系。这是产品最核心的差异化能力。"""
    _set_stage(rid, "conflicts", "正在分析观点之间的分歧")
    if len(viewpoints) < 2:
        return {"relations": [], "core_disagreement": None, "consensus": []}

    vp_block = "\n".join(f"[V{v['idx'] + 1}] {v['claim']}" for v in viewpoints)
    data = chat_json([
        {"role": "system", "content": prompts.CONFLICT_SYS},
        {"role": "user", "content": prompts.CONFLICT_USER.format(
            question=question, viewpoints=vp_block, n=len(viewpoints),
            json_only=prompts.JSON_ONLY)},
    ])

    by_idx = {v["idx"] + 1: v for v in viewpoints}
    seen: set[tuple[int, int]] = set()
    stored = []
    with db() as conn:
        conn.execute("DELETE FROM relation WHERE research_id=?", (rid,))
        for r in data.get("relations") or []:
            if not isinstance(r, dict):
                continue
            a, b = by_idx.get(r.get("from")), by_idx.get(r.get("to"))
            kind = r.get("kind")
            expl = (r.get("explanation") or "").strip()
            # 关系必须指向真实观点、类型合法、且带有具体解释
            if not a or not b or a["id"] == b["id"] or kind not in VALID_KINDS or not expl:
                continue
            key = tuple(sorted((a["id"], b["id"])))     # 同一对观点只保留一条
            if key in seen:
                continue
            seen.add(key)
            shared = _shared_source_ids(conn, a["id"], b["id"])
            conn.execute(
                "INSERT OR IGNORE INTO relation"
                " (research_id, from_vp, to_vp, kind, explanation, basis)"
                " VALUES (?,?,?,?,?,?)",
                (rid, a["id"], b["id"], kind, expl,
                 json.dumps({"shared_source_ids": shared}, ensure_ascii=False)))
            stored.append({"from": a["id"], "to": b["id"], "kind": kind,
                           "explanation": expl,
                           "basis_source_ids": shared,
                           "from_idx": a["idx"], "to_idx": b["idx"]})
    return {
        "relations": stored,
        "core_disagreement": (data.get("core_disagreement") or "").strip() or None,
        "consensus": [c for c in (data.get("consensus") or []) if isinstance(c, str)],
    }


# ── 阶段六：报告生成 ─────────────────────────────────────────────
def build_report(rid: str, question: str, plan: dict, viewpoints: list[dict],
                 conflicts: dict, sources: list[dict]) -> dict:
    _set_stage(rid, "report", "正在生成研究报告")

    with db() as conn:
        detail = {r["id"]: dict(r) for r in conn.execute(
            "SELECT id, claim, stance, scope, conditions, evidence_status"
            " FROM viewpoint WHERE research_id=?", (rid,)).fetchall()}
        ev_count = {}
        for row in conn.execute(
            "SELECT viewpoint_id, relation, COUNT(*) n FROM evidence"
            " WHERE research_id=? GROUP BY viewpoint_id, relation", (rid,)).fetchall():
            ev_count.setdefault(row["viewpoint_id"], {})[row["relation"]] = row["n"]

    lines = []
    for v in viewpoints:
        d = detail.get(v["id"], {})
        counts = ev_count.get(v["id"], {})
        sup = counts.get("direct_support", 0) + counts.get("partial_support", 0)
        ref = counts.get("refute", 0)
        lines.append(
            f"[V{v['idx'] + 1}] {d.get('claim')}\n"
            f"    立场={d.get('stance')} 证据状态={d.get('evidence_status')}"
            f" 支持材料={sup} 反驳材料={ref}\n"
            f"    适用人群={d.get('scope') or '未说明'} 成立前提={d.get('conditions') or '未说明'}")
    vp_block = "\n".join(lines)

    def _rel_line(r: dict) -> str:
        n = len(r.get("basis_source_ids") or [])
        basis = f"共同材料 {n} 条" if n else "仅基于主张分析，无共同材料"
        return (f"[V{r['from_idx'] + 1}] ↔ [V{r['to_idx'] + 1}] ({r['kind']}) "
                f"{r['explanation']}（依据：{basis}）")

    rel_block = "\n".join(_rel_line(r) for r in conflicts["relations"]) or "（未识别出明确关系）"
    if conflicts.get("core_disagreement"):
        rel_block += f"\n\n争议核心：{conflicts['core_disagreement']}"

    sq_block = "\n".join(f"{i + 1}. {s['q']}" for i, s in enumerate(plan["subquestions"]))
    n_zhihu = sum(1 for s in sources if s["platform"] == "zhihu")

    data = chat_json([
        {"role": "system", "content": prompts.REPORT_SYS},
        {"role": "user", "content": prompts.REPORT_USER.format(
            question=question, subquestions=sq_block, viewpoints=vp_block,
            relations=rel_block, n_sources=len(sources), n_zhihu=n_zhihu,
            n_web=len(sources) - n_zhihu, json_only=prompts.JSON_ONLY)},
    ], deep=True)

    if conflicts["relations"]:
        with_basis = sum(1 for r in conflicts["relations"] if r.get("basis_source_ids"))
        without_basis = len(conflicts["relations"]) - with_basis
        note = (data.get("model_analysis_note") or "").strip()
        basis_note = (
            f"关系依据说明：本次识别 {len(conflicts['relations'])} 条观点关系，"
            f"其中 {with_basis} 条有共同材料依据，{without_basis} 条仅基于观点主张的模型分析。"
        )
        data["model_analysis_note"] = (note + "\n\n" + basis_note).strip()

    data["_meta"] = {
        "source_count": len(sources), "zhihu_count": n_zhihu,
        "web_count": len(sources) - n_zhihu,
        "viewpoint_count": len(viewpoints),
        "relation_count": len(conflicts["relations"]),
        "core_disagreement": conflicts.get("core_disagreement"),
        "consensus": conflicts.get("consensus", []),
        "generated_at": _now(),
    }
    with db() as conn:
        conn.execute("DELETE FROM report WHERE research_id=?", (rid,))
        conn.execute("INSERT INTO report (research_id, content, created_at) VALUES (?,?,?)",
                     (rid, json.dumps(data, ensure_ascii=False), _now()))
    return data


# ── 编排 ─────────────────────────────────────────────────────────
def run_research(rid: str, question: str) -> dict:
    try:
        plan = decompose(rid, question)
        sources, search_errors = collect_sources(rid, question, plan["subquestions"])
        if not sources:
            _fail(rid, "search", "检索未返回任何材料。" + ("；".join(search_errors) or ""))
            return {"ok": False, "error": "检索未返回任何材料"}

        viewpoints, uncovered = extract_viewpoints(rid, question, sources)
        if not viewpoints:
            _fail(rid, "viewpoints", "未能从材料中归纳出有效观点")
            return {"ok": False, "error": "未能归纳出有效观点"}

        # 以下阶段失败均不作废整次研究：前面的材料与观点已是有效成果，
        # 降级保留并如实记录缺口。
        warnings: list[str] = []

        judgements = []
        try:
            judgements = judge_evidence(rid, viewpoints, sources)
        except (LLMError, ZhihuError) as exc:
            warnings.append(f"证据核对未完成：{exc}")

        conflicts = {"relations": [], "core_disagreement": None, "consensus": []}
        try:
            conflicts = analyze_conflicts(rid, question, viewpoints)
        except (LLMError, ZhihuError) as exc:
            warnings.append(f"冲突分析未完成：{exc}")

        report = None
        try:
            report = build_report(rid, question, plan, viewpoints, conflicts, sources)
        except (LLMError, ZhihuError) as exc:
            warnings.append(f"报告生成未完成：{exc}")

        note = "研究完成" if not warnings else "研究完成（部分环节未完成）"
        _set_stage(rid, "done", note, status="done")
        if warnings:
            with db() as conn:
                conn.execute("UPDATE research SET error=? WHERE id=?",
                             ("；".join(warnings), rid))
        return {
            "ok": True, "plan": plan, "source_count": len(sources),
            "viewpoint_count": len(viewpoints), "evidence_count": len(judgements),
            "relation_count": len(conflicts["relations"]),
            "has_report": report is not None,
            "core_disagreement": conflicts.get("core_disagreement"),
            "uncovered_angles": uncovered, "search_errors": search_errors,
            "warnings": warnings,
        }
    except (LLMError, ZhihuError) as exc:
        _fail(rid, "error", str(exc))
        return {"ok": False, "error": str(exc)}


# ── 继续探索：围绕单个观点增量研究 ───────────────────────────────
def _persist_explore_viewpoints(conn, rid: str, raw: list, mapping: dict[int, dict]) -> list[dict]:
    """把探索中新出现的主张并入观点地图；重复主张只补来源，不重复建节点。"""
    existing = [dict(r) for r in conn.execute(
        "SELECT id, idx, claim, stance FROM viewpoint WHERE research_id=? ORDER BY idx",
        (rid,)).fetchall()]
    next_idx = max([v["idx"] for v in existing], default=-1) + 1
    out: list[dict] = []

    for v in raw:
        if not isinstance(v, dict):
            continue
        claim = (v.get("claim") or "").strip()
        if not claim:
            continue
        stance = v.get("stance") if v.get("stance") in VALID_STANCES else "supplement"
        sids = [mapping[i]["id"] for i in (v.get("source_ids") or [])
                if isinstance(i, int) and i in mapping]

        # 先和已有观点做确定性去重
        dup_id, dup_score = None, 0.0
        for e in existing:
            if e["stance"] != stance:
                continue
            score = _claim_similarity(claim, e["claim"])
            if score > dup_score:
                dup_id, dup_score = e["id"], score
        if dup_id is not None and dup_score >= 0.82:
            for sid in sids:
                conn.execute(
                    "INSERT OR IGNORE INTO evidence (research_id, viewpoint_id, source_id,"
                    " relation, quote, note) VALUES (?,?,?,?,?,?)",
                    (rid, dup_id, sid, "unknown", None, "继续探索补充的来源"))
            out.append({"id": dup_id, "claim": claim, "stance": stance,
                        "source_ids": sids, "merged_into_existing": True})
            continue

        cur = conn.execute(
            "INSERT INTO viewpoint (research_id, idx, claim, stance, scope, conditions,"
            " evidence_status, origin, merged_from) VALUES (?,?,?,?,?,?,?,?,?)",
            (rid, next_idx, claim, stance,
             (v.get("scope") or "").strip() or None,
             (v.get("conditions") or "").strip() or None,
             "insufficient", "explore", 1),
        )
        new_id = cur.lastrowid
        # 新主张先挂来源，但没有逐字引文时只能标 unknown，不能伪装成支持
        for sid in sids:
            conn.execute(
                "INSERT OR IGNORE INTO evidence (research_id, viewpoint_id, source_id,"
                " relation, quote, note) VALUES (?,?,?,?,?,?)",
                (rid, new_id, sid, "unknown", None, "继续探索新增主张的来源"))
        existing.append({"id": new_id, "idx": next_idx, "claim": claim, "stance": stance})
        out.append({"id": new_id, "idx": next_idx, "claim": claim, "stance": stance,
                    "source_ids": sids, "merged_into_existing": False})
        next_idx += 1
    return out


def _persist_reverse_viewpoints(conn, rid: str, raw: list, mapping: dict[int, dict]) -> list[dict]:
    """把反向探索发现的反例作为新观点并入地图；重复主张不重复建节点。"""
    existing = [dict(r) for r in conn.execute(
        "SELECT id, idx, claim, stance FROM viewpoint WHERE research_id=? ORDER BY idx",
        (rid,)).fetchall()]
    next_idx = max([v["idx"] for v in existing], default=-1) + 1
    out: list[dict] = []

    for c in raw:
        if not isinstance(c, dict):
            continue
        point = (c.get("point") or "").strip()
        if not point:
            continue
        quote = (c.get("quote") or "").strip() or None
        sids = [mapping[i]["id"] for i in (c.get("source_ids") or [])
                if isinstance(i, int) and i in mapping]
        if not sids:
            continue

        dup_id, dup_score = None, 0.0
        for e in existing:
            score = _claim_similarity(point, e["claim"])
            if score > dup_score:
                dup_id, dup_score = e["id"], score
        if dup_id is not None and dup_score >= 0.82:
            out.append({"id": dup_id, "claim": point, "stance": "supplement",
                        "source_ids": sids, "merged_into_existing": True})
            continue

        cur = conn.execute(
            "INSERT INTO viewpoint (research_id, idx, claim, stance, scope, conditions,"
            " evidence_status, origin, merged_from) VALUES (?,?,?,?,?,?,?,?,?)",
            (rid, next_idx, point, "supplement", None, None,
             "insufficient", "reverse", 1),
        )
        new_id = cur.lastrowid
        for n in (c.get("source_ids") or []):
            if not isinstance(n, int) or n not in mapping:
                continue
            s = mapping[n]
            hit = bool(quote and _norm(quote) in _norm(s.get("snippet") or ""))
            conn.execute(
                "INSERT OR IGNORE INTO evidence (research_id, viewpoint_id, source_id,"
                " relation, quote, note) VALUES (?,?,?,?,?,?)",
                (rid, new_id, s["id"], "partial_support" if hit else "unknown",
                 quote if hit else None, "反向探索新增反例"))
        existing.append({"id": new_id, "idx": next_idx, "claim": point, "stance": "supplement"})
        out.append({"id": new_id, "idx": next_idx, "claim": point, "stance": "supplement",
                    "source_ids": sids, "merged_into_existing": False})
        next_idx += 1
    return out


def explore_viewpoint(rid: str, viewpoint_id: int, action: str) -> dict:
    """围绕某个观点继续探索。

    增量语义（重要）：
      - 新材料追加进 source 表，不清空原有材料
      - 新证据挂到这个观点上，不动其他观点
      - 原有的观点、关系、报告全部保留不变
    额度：1 次直答生成关键词 + 1 次直答分析 = 2 次。
    """
    label = prompts.EXPLORE_ACTIONS.get(action)
    if not label:
        raise LLMError(f"不支持的探索方向：{action}")

    with db() as conn:
        vp = conn.execute(
            "SELECT * FROM viewpoint WHERE id=? AND research_id=?",
            (viewpoint_id, rid)).fetchone()
        if not vp:
            raise LLMError("观点不存在")
        question = conn.execute(
            "SELECT question FROM research WHERE id=?", (rid,)).fetchone()["question"]
        known_urls = {r[0] for r in conn.execute(
            "SELECT url FROM source WHERE research_id=?", (rid,)).fetchall()}

    # 1) 生成针对性的检索关键词
    kw_data = chat_json([
        {"role": "system", "content": prompts.EXPLORE_QUERY_SYS},
        {"role": "user", "content": prompts.EXPLORE_QUERY_USER.format(
            question=question, claim=vp["claim"], action_label=label,
            json_only=prompts.JSON_ONLY)},
    ])
    keywords = [k.strip() for k in (kw_data.get("keywords") or [])
                if isinstance(k, str) and k.strip()][:3]
    if not keywords:
        keywords = [vp["claim"][:30]]

    # 2) 检索（串行并留间隔，避免触发限流）
    fresh, errors = [], []
    for kw in keywords:
        for scope in ("zhihu", "web"):
            try:
                time.sleep(SEARCH_GAP)
                items = zhihu_search(kw, 5) if scope == "zhihu" else global_search(kw, 4)
                fresh.extend(items)
            except ZhihuError as exc:
                errors.append(f"[{scope}] {kw}: {exc}")

    # 3) 只保留本研究中尚未出现过的材料
    new_sources, seen = [], set()
    with db() as conn:
        for s in fresh:
            url = (s.get("url") or "").strip()
            if not url or url in known_urls or url in seen:
                continue
            seen.add(url)
            cur = conn.execute(
                "INSERT OR IGNORE INTO source (research_id, platform, title, url, author,"
                " published_at, snippet, content_kind, voteup, comment_cnt, query, fetched_at)"
                " VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                (rid, s["platform"], s["title"], url, s["author"], s["published_at"],
                 s["snippet"], s["content_kind"], s["voteup"], s["comment_cnt"],
                 s["query"], _now()))
            if cur.lastrowid:
                s = dict(s); s["id"] = cur.lastrowid
                new_sources.append(s)
        conn.execute(
            "UPDATE research SET source_count=(SELECT COUNT(*) FROM source WHERE research_id=?),"
            " updated_at=? WHERE id=?", (rid, _now(), rid))

    if not new_sources:
        return {"ok": True, "action": action, "action_label": label,
                "keywords": keywords, "new_source_count": 0, "answer": None,
                "findings": [], "new_viewpoints": [],
                "note": "本次检索没有发现该研究中尚未收录的新材料。",
                "search_errors": errors}

    # 4) 分析新材料
    block, mapping = _materials_block(new_sources[:MAX_SOURCES_FOR_LLM])
    data = chat_json([
        {"role": "system", "content": prompts.EXPLORE_SYS},
        {"role": "user", "content": prompts.EXPLORE_USER.format(
            guard=prompts.GUARD, question=question, claim=vp["claim"],
            evidence_status=vp["evidence_status"], scope=vp["scope"] or "未说明",
            conditions=vp["conditions"] or "未说明", action_label=label,
            materials=block, json_only=prompts.JSON_ONLY)},
    ])

    # 5) 把发现落成证据，挂到当前观点（增量，不动其他数据）
    relation = {"counter": "refute", "support": "partial_support"}.get(action, "unknown")
    added = 0
    findings = []
    with db() as conn:
        for f in data.get("findings") or []:
            if not isinstance(f, dict):
                continue
            point = (f.get("point") or "").strip()
            if not point:
                continue
            quote = (f.get("quote") or "").strip() or None
            sids: list[int] = []
            display_quote = None
            for n in (f.get("source_ids") or []):
                if not isinstance(n, int) or n not in mapping:
                    continue
                s = mapping[n]
                # 逐条校验：引文必须能在「这条」材料中逐字找到，
                # 不能因为它在另一条材料里出现就挂到所有来源上。
                hit = bool(quote and _norm(quote) in _norm(s.get("snippet") or ""))
                q = quote if hit else None
                rel_i = relation if hit else "unknown"
                cur = conn.execute(
                    "INSERT OR IGNORE INTO evidence (research_id, viewpoint_id, source_id,"
                    " relation, quote, note) VALUES (?,?,?,?,?,?)",
                    (rid, viewpoint_id, s["id"], rel_i, q, point[:400]))
                if cur.rowcount:
                    added += 1
                sids.append(s["id"])
                if q and not display_quote:
                    display_quote = q
            findings.append({"point": point, "quote": display_quote,
                             "source_ids": sids,
                             "relation": relation if display_quote else "unknown"})

        # 6) 依据最新证据分布刷新该观点状态（只刷新这一个观点）
        rels = [r[0] for r in conn.execute(
            "SELECT relation FROM evidence WHERE viewpoint_id=?", (viewpoint_id,)).fetchall()]
        sup = sum(r in ("direct_support", "partial_support") for r in rels)
        ref = sum(r == "refute" for r in rels)
        st = ("disputed" if sup and ref else "supported" if sup
              else "refuted" if ref else "insufficient")
        conn.execute("UPDATE viewpoint SET evidence_status=? WHERE id=?", (st, viewpoint_id))

        # 7) 把探索中新出现的主张并入地图；重复主张只补来源
        persisted_new = _persist_explore_viewpoints(
            conn, rid, data.get("new_viewpoints") or [], mapping)
        conn.execute("UPDATE research SET updated_at=? WHERE id=?", (_now(), rid))

    merged_count = sum(1 for v in persisted_new if v.get("merged_into_existing"))
    return {
        "ok": True, "action": action, "action_label": label, "keywords": keywords,
        "new_source_count": len(new_sources), "evidence_added": added,
        "answer": (data.get("answer") or "").strip() or None,
        "findings": findings,
        "new_viewpoints": persisted_new,
        "new_viewpoint_count": len(persisted_new) - merged_count,
        "merged_viewpoint_count": merged_count,
        "note": (data.get("note") or "").strip() or None,
        "evidence_status": st,
        "search_errors": errors,
    }


# ── 反向探索：在自己相信的观点里找盲区 ───────────────────────────
def reverse_explore(rid: str, claim: str) -> dict:
    """围绕用户自述的主张，主动寻找反例、前提假设与认知偏差。

    区别于普通继续探索：输入是用户自己相信的观点，
    系统默认立场是「它可能有盲区」，因此检索关键词刻意偏向反方。
    结果以增量方式并入当前研究，不覆盖已有报告。
    """
    with db() as conn:
        r = conn.execute(
            "SELECT question, status FROM research WHERE id=?", (rid,)).fetchone()
        if not r:
            raise LLMError("研究不存在")
        if r["status"] != "done":
            raise LLMError("研究尚未完成，暂时无法反向探索")

    # 1) 生成偏向反方的检索关键词
    kw_data = chat_json([
        {"role": "system", "content": "你负责生成反方检索关键词。"},
        {"role": "user", "content": prompts.REVERSE_QUERY_USER.format(
            question=r["question"], claim=claim, json_only=prompts.JSON_ONLY)},
    ])
    keywords = [k.strip() for k in (kw_data.get("keywords") or [])
                if isinstance(k, str) and k.strip()][:3]
    if not keywords:
        keywords = [claim[:30] + " 值得质疑吗"]

    # 2) 检索（串行并留间隔，避免触发限流）
    fresh, errors = [], []
    for scope in ("zhihu", "web"):
        for k in keywords[:2]:
            try:
                time.sleep(SEARCH_GAP)
                fresh.extend(
                    zhihu_search(k, 5) if scope == "zhihu" else global_search(k, 4))
            except ZhihuError as exc:
                errors.append(f"[{scope}] {k}: {exc}")

    # 3) 去重入库（增量，不动已有材料）
    stored, seen = [], set()
    with db() as conn:
        existing = {row[0] for row in conn.execute(
            "SELECT url FROM source WHERE research_id=?", (rid,)).fetchall()}
        for s in fresh:
            url = (s.get("url") or "").strip()
            if not url or url in existing or url in seen:
                continue
            seen.add(url)
            cur = conn.execute(
                "INSERT OR IGNORE INTO source (research_id, platform, title, url, author,"
                " published_at, snippet, content_kind, voteup, comment_cnt, query, fetched_at)"
                " VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                (rid, s["platform"], s["title"], url, s["author"], s["published_at"],
                 s["snippet"], s["content_kind"], s["voteup"], s["comment_cnt"],
                 s["query"], _now()))
            if cur.lastrowid:
                s2 = dict(s); s2["id"] = cur.lastrowid
                stored.append(s2)
        conn.execute(
            "UPDATE research SET source_count=(SELECT COUNT(*) FROM source WHERE research_id=?),"
            " updated_at=? WHERE id=?", (rid, _now(), rid))

    if not stored:
        return {"ok": True, "action_label": "帮我找出这个观点可能忽略了什么",
                "keywords": keywords, "new_source_count": 0, "analysis": None,
                "counter": [], "premises": [], "blindspots": [], "biases": [],
                "balanced_note": None,
                "new_viewpoints": [], "new_viewpoint_count": 0,
                "merged_viewpoint_count": 0, "target_viewpoint_id": None,
                "note": "本次没有检索到新的材料，换个表述再试一次可能会有收获。",
                "search_errors": errors}

    # 4) 分析盲区（反例 / 未检验的假设 / 被忽略的角度 / 认知偏差）
    block, mapping = _materials_block(stored[:MAX_SOURCES_FOR_LLM])
    data = chat_json([
        {"role": "system", "content": prompts.REVERSE_SYS},
        {"role": "user", "content": prompts.REVERSE_ANALYZE_USER.format(
            guard=prompts.GUARD, question=r["question"], claim=claim,
            materials=block, json_only=prompts.JSON_ONLY)},
    ])

    # 5) 把找到的反例挂到最接近该主张的观点上（增量追加，不动其他观点）
    def add_evidence(vp_id, rels):
        n = 0
        with db() as conn:
            for p in rels:
                point = (p.get("point") or "").strip()
                if not point:
                    continue
                quote = (p.get("quote") or "").strip() or None
                for i in (p.get("source_ids") or []):
                    if not isinstance(i, int) or i not in mapping:
                        continue
                    s = mapping[i]
                    # 引文逐条校验，只对确实含有原文的材料判为反驳
                    hit = bool(quote and _norm(quote) in _norm(s.get("snippet") or ""))
                    q = quote if hit else None
                    cur = conn.execute(
                        "INSERT OR IGNORE INTO evidence (research_id, viewpoint_id, source_id,"
                        " relation, quote, note) VALUES (?,?,?,?,?,?)",
                        (rid, vp_id, s["id"], "refute" if hit else "unknown",
                         q, point[:400]))
                    n += cur.rowcount
        return n

    def _overlap(a: str, b: str) -> int:
        """中文主张按二字词组计算重合度，避免 split() 对中文整句失效。"""
        x, y = _norm(a), _norm(b)
        if not x or not y:
            return 0
        if x in y or y in x:
            return max(len(x), len(y))
        gx = {x[i:i + 2] for i in range(len(x) - 1)}
        gy = {y[i:i + 2] for i in range(len(y) - 1)}
        return len(gx & gy)

    added = 0
    target_id = None
    new_viewpoints: list[dict] = []
    with db() as conn:
        rows = conn.execute(
            "SELECT id, claim FROM viewpoint WHERE research_id=? ORDER BY idx",
            (rid,)).fetchall()
    if rows:
        # 选取文字与主张最接近的观点挂载；完全不匹配时退化为第一个观点
        target = max(rows, key=lambda v: _overlap(claim, v["claim"]))
        target_id = target["id"]
        added = add_evidence(target["id"], data.get("counter_examples") or [])
        if added:
            # 与 explore_viewpoint 保持一致：新增证据后刷新该观点状态
            with db() as conn:
                rels = [r[0] for r in conn.execute(
                    "SELECT relation FROM evidence WHERE viewpoint_id=?",
                    (target["id"],)).fetchall()]
                sup = sum(r in ("direct_support", "partial_support") for r in rels)
                ref = sum(r == "refute" for r in rels)
                st = ("disputed" if sup and ref else "supported" if sup
                      else "refuted" if ref else "insufficient")
                conn.execute(
                    "UPDATE viewpoint SET evidence_status=? WHERE id=?", (st, target["id"]))

    # 把反例作为新观点并入地图，用户可以直接点击查看证据
    if data.get("counter_examples"):
        with db() as conn:
            new_viewpoints = _persist_reverse_viewpoints(
                conn, rid, data.get("counter_examples") or [], mapping)
            conn.execute("UPDATE research SET updated_at=? WHERE id=?", (_now(), rid))
    merged_new = sum(1 for v in new_viewpoints if v.get("merged_into_existing"))

    return {
        "ok": True, "action_label": "帮我找出这个观点可能忽略了什么",
        "keywords": keywords, "new_source_count": len(stored),
        "evidence_added": added,
        "analysis": (data.get("answer") or "").strip() or None,
        "counter": [
            {"point": c.get("point"), "quote": c.get("quote"),
             "source_ids": c.get("source_ids") or []}
            for c in (data.get("counter_examples") or []) if isinstance(c, dict)
        ],
        "premises": [p for p in (data.get("premises") or []) if isinstance(p, str)],
        "blindspots": [b for b in (data.get("blindspots") or []) if isinstance(b, str)],
        "biases": [
            {"type": b.get("type"), "explanation": b.get("explanation"),
             "source_ids": b.get("source_ids") or []}
            for b in (data.get("biases") or []) if isinstance(b, dict)
        ],
        "balanced_note": (data.get("balanced_note") or "").strip() or None,
        "new_viewpoints": new_viewpoints,
        "new_viewpoint_count": len(new_viewpoints) - merged_new,
        "merged_viewpoint_count": merged_new,
        "target_viewpoint_id": target_id,
        "note": None,
        "search_errors": errors,
    }


# ── 假设挑战：只基于已有研究材料做条件推演，不新增检索 ──────────
def whatif_analyze(rid: str, condition: str) -> dict:
    condition = (condition or "").strip()
    if len(condition) < 2:
        raise LLMError("请写下一个具体条件，至少 2 个字。")

    with db() as conn:
        r = conn.execute("SELECT question, status FROM research WHERE id=?", (rid,)).fetchone()
        if not r:
            raise LLMError("研究不存在")
        if r["status"] != "done":
            raise LLMError("研究尚未完成，暂时无法做条件推演")
        vps = [dict(x) for x in conn.execute(
            "SELECT * FROM viewpoint WHERE research_id=? ORDER BY idx", (rid,)).fetchall()]
        evs = [dict(x) for x in conn.execute(
            "SELECT e.*, s.title AS source_title FROM evidence e"
            " LEFT JOIN source s ON s.id=e.source_id WHERE e.research_id=?", (rid,)).fetchall()]

    if not vps:
        raise LLMError("当前研究没有可用的观点，无法做条件推演")

    by_vp: dict[int, list] = {}
    for e in evs:
        by_vp.setdefault(e["viewpoint_id"], []).append(e)

    lines = []
    valid_vp = {v["id"] for v in vps}
    valid_ev = {e["id"] for e in evs}
    for v in vps[:20]:
        lines.append(f"V{v['idx']+1} (id={v['id']}, 立场={v['stance']}): {v['claim']}")
        if v.get("scope"):
            lines.append(f"  适用范围：{v['scope']}")
        if v.get("conditions"):
            lines.append(f"  成立条件：{v['conditions']}")
        for e in (by_vp.get(v["id"]) or [])[:3]:
            lines.append(
                f"  E{e['id']} [{e['relation']}] {(e.get('quote') or e.get('note') or '')[:180]}"
                f"（来源：{(e.get('source_title') or '未知来源')[:60]}）")
    materials = "\n".join(lines)[:12000]

    try:
        data = chat_json([
            {"role": "system", "content": prompts.WHATIF_SYS},
            {"role": "user", "content": prompts.WHATIF_USER.format(
                guard=prompts.GUARD, question=r["question"], condition=condition,
                materials=materials, json_only=prompts.JSON_ONLY)},
        ])
        method = "llm_existing_materials"
    except LLMError as exc:
        # 模型不可用时退回明确标注的规则推演，不伪装成模型结论
        data = _whatif_fallback(vps, by_vp, condition, str(exc))
        method = "rule_based_fallback"

    def norm_items(items, allow_confidence=False):
        out = []
        for x in items or []:
            if not isinstance(x, dict):
                continue
            try:
                vid = int(x.get("viewpoint_id"))
            except (TypeError, ValueError):
                continue
            if vid not in valid_vp:
                continue
            eids = [int(i) for i in (x.get("evidence_ids") or [])
                    if isinstance(i, int) and i in valid_ev][:6]
            item = {
                "viewpoint_id": vid,
                "claim": (x.get("claim") or "").strip()[:400],
                "why": (x.get("why") or "").strip()[:600],
                "evidence_ids": eids,
            }
            if allow_confidence:
                item["direction"] = (x.get("direction") or "改变边界").strip()[:20]
                item["confidence"] = (x.get("confidence") or "low").strip().lower()
                if item["confidence"] not in ("high", "medium", "low"):
                    item["confidence"] = "low"
            out.append(item)
        return out[:8]

    impacted = norm_items(data.get("impacted_viewpoints"), allow_confidence=True)
    still = norm_items(data.get("still_applicable"))
    return {
        "ok": True,
        "condition": condition,
        "question": r["question"],
        "condition_analysis": (data.get("condition_analysis") or "").strip() or None,
        "impacted_viewpoints": impacted,
        "still_applicable": still,
        "needs_research": [str(x).strip() for x in (data.get("needs_research") or []) if str(x).strip()][:6],
        "evidence_note": (data.get("evidence_note") or "").strip() or (
            "本结果只基于当前研究已有的观点与证据，未重新检索；"
            "没有 evidence_ids 的判断均为模型推演，不代表新证据。"),
        "model_inference": True,
        "method": method,
        "source_count": len(evs),
    }


def _whatif_fallback(vps, by_vp, condition, error: str) -> dict:
    """模型失败时的保守规则推演：只按条件词与观点/条件的文本重合排序。"""
    def grams(s: str) -> set[str]:
        s = re.sub(r"[\s\W_]+", "", s or "")
        return {s[i:i + 2] for i in range(max(0, len(s) - 1))}

    cg = grams(condition)
    scored = []
    for v in vps:
        text = " ".join([v.get("claim") or "", v.get("scope") or "", v.get("conditions") or ""])
        score = len(cg & grams(text))
        scored.append((score, v))
    scored.sort(key=lambda x: x[0], reverse=True)
    impacted, still = [], []
    for score, v in scored:
        item = {
            "viewpoint_id": v["id"], "claim": v["claim"], "why": "",
            "evidence_ids": [e["id"] for e in (by_vp.get(v["id"]) or [])[:2]],
            "direction": "改变边界" if score else "可能不受影响",
            "confidence": "low",
        }
        if score:
            item["why"] = f"条件“{condition}”与该观点的表述有 {score} 个二字词重合；这只是规则匹配，需人工确认。"
            impacted.append(item)
        else:
            item["why"] = "条件词与该观点没有明显文本重合，可能仍然适用，但不能据此断言。"
            still.append(item)
    return {
        "condition_analysis": f"模型不可用（{error[:80]}），以下仅按条件词与观点文本的重合度做保守推演。",
        "impacted_viewpoints": impacted[:5],
        "still_applicable": still[:5],
        "needs_research": ["该条件是否会改变证据适用性，需要重新检索确认。"],
        "evidence_note": "规则推演，不是模型结论；没有 evidence_ids 的判断不构成证据。",
    }


# ── 直答 Agent 档位：辅助解释，不参与核心研究流程 ──────────────
def assist_explain(rid: str, viewpoint_id: int) -> dict:
    with db() as conn:
        r = conn.execute("SELECT question FROM research WHERE id=?", (rid,)).fetchone()
        v = conn.execute("SELECT * FROM viewpoint WHERE id=? AND research_id=?",
                         (viewpoint_id, rid)).fetchone()
        v = dict(v) if v else None
        evs = [dict(x) for x in conn.execute(
            "SELECT e.id, e.relation, e.quote, e.note, s.title AS source_title, s.url"
            " FROM evidence e LEFT JOIN source s ON s.id=e.source_id"
            " WHERE e.viewpoint_id=?", (viewpoint_id,)).fetchall()]
    if not r or not v:
        raise LLMError("观点不存在")
    if not evs:
        raise LLMError("该观点暂无证据，无法做基于材料的辅助解释")

    lines = [f"观点：{v['claim']}"]
    if v.get('scope'): lines.append(f"适用范围：{v['scope']}")
    if v.get('conditions'): lines.append(f"成立条件：{v['conditions']}")
    for e in evs[:12]:
        lines.append(f"E{e['id']} [{e['relation']}] {(e.get('quote') or e.get('note') or '')[:220]}（来源：{(e.get('source_title') or '')[:60]}）")
    materials = "\n".join(lines)[:8000]

    answer = chat([
        {"role": "system", "content": "你是辅助解释器。只使用给定材料，不新增事实，不重新检索，不做胜负判断。"},
        {"role": "user", "content": f"原问题：{r['question']}\n\n{materials}\n\n请解释：这个观点为什么成立或部分成立？它依赖什么条件？哪些证据仍有不足？用中文，300字以内。"},
    ], model="zhida-agent")
    return {
        "ok": True,
        "answer": answer.strip(),
        "model": "zhida-agent",
        "based_on_existing_materials": True,
        "evidence_ids": [e["id"] for e in evs[:12]],
        "note": "辅助解释，不参与核心研究结论；未重新检索。",
    }
