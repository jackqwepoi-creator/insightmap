-- 知见地图 InsightMap 数据表
-- 设计原则：每份研究结果都必须能追溯到真实原始来源；模型分析必须与真实材料分开存储。

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- 研究任务
CREATE TABLE IF NOT EXISTS research (
    id            TEXT PRIMARY KEY,
    question      TEXT NOT NULL,
    status        TEXT NOT NULL DEFAULT 'pending',   -- pending | running | done | failed
    stage         TEXT,                              -- 当前阶段标识
    stage_note    TEXT,                              -- 面向用户的阶段说明
    error         TEXT,                              -- 失败原因（如实展示）
    source_count  INTEGER DEFAULT 0,                 -- 真实返回的材料数
    is_demo       INTEGER DEFAULT 0,                 -- 1 = 演示数据，界面必须标注
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
);

-- 子问题（模块一：智能问题拆解器）
CREATE TABLE IF NOT EXISTS subquestion (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    research_id  TEXT NOT NULL REFERENCES research(id) ON DELETE CASCADE,
    idx          INTEGER NOT NULL,
    text         TEXT NOT NULL,
    rationale    TEXT,      -- 为什么值得研究
    keywords     TEXT,      -- JSON 数组：搜索关键词
    selected     INTEGER DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_subq_research ON subquestion(research_id);

-- 原始材料（模块二：真实搜索结果，不做任何改写）
CREATE TABLE IF NOT EXISTS source (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    research_id  TEXT NOT NULL REFERENCES research(id) ON DELETE CASCADE,
    platform     TEXT NOT NULL,        -- zhihu | web | other
    title        TEXT,
    url          TEXT NOT NULL,
    author       TEXT,
    published_at TEXT,
    snippet      TEXT,                 -- 搜索返回的摘要/片段，不等于全文
    content_kind TEXT DEFAULT 'snippet', -- snippet | fulltext（明确区分，禁止把摘要当全文）
    voteup       INTEGER,              -- 知乎点赞数，仅作参考，不作可信度依据
    comment_cnt  INTEGER,
    query        TEXT,                 -- 由哪个检索词召回
    fetched_at   TEXT NOT NULL,
    UNIQUE(research_id, url)
);
CREATE INDEX IF NOT EXISTS idx_source_research ON source(research_id);

-- 观点（模块二/三）
CREATE TABLE IF NOT EXISTS viewpoint (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    research_id    TEXT NOT NULL REFERENCES research(id) ON DELETE CASCADE,
    idx            INTEGER NOT NULL,
    claim          TEXT NOT NULL,      -- 核心主张，一句话
    stance         TEXT,               -- support | oppose | conditional |补充
    scope          TEXT,               -- 适用人群/对象
    conditions     TEXT,               -- 成立前提
    evidence_status TEXT DEFAULT 'insufficient', -- supported | refuted | disputed | insufficient
    origin         TEXT DEFAULT 'model',         -- model = 模型归纳；source = 源自具体材料
    merged_from    INTEGER             -- 合并了几条重复观点
);
CREATE INDEX IF NOT EXISTS idx_vp_research ON viewpoint(research_id);

-- 证据（模块三：证据对照中心）
CREATE TABLE IF NOT EXISTS evidence (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    research_id  TEXT NOT NULL REFERENCES research(id) ON DELETE CASCADE,
    viewpoint_id INTEGER NOT NULL REFERENCES viewpoint(id) ON DELETE CASCADE,
    source_id    INTEGER NOT NULL REFERENCES source(id) ON DELETE CASCADE,
    relation     TEXT NOT NULL,   -- direct_support | partial_support | refute | irrelevant | unknown
    quote        TEXT,            -- 原文片段（必须来自 snippet/正文，不得编造）
    note         TEXT,
    UNIQUE(viewpoint_id, source_id)
);
CREATE INDEX IF NOT EXISTS idx_ev_vp ON evidence(viewpoint_id);

-- 观点关系（模块四：观点冲突分析）
CREATE TABLE IF NOT EXISTS relation (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    research_id  TEXT NOT NULL REFERENCES research(id) ON DELETE CASCADE,
    from_vp      INTEGER NOT NULL REFERENCES viewpoint(id) ON DELETE CASCADE,
    to_vp        INTEGER NOT NULL REFERENCES viewpoint(id) ON DELETE CASCADE,
    kind         TEXT NOT NULL,   -- fact | premise | goal | population | time | value | complementary | contradiction
    explanation  TEXT NOT NULL,
    basis        TEXT,             -- JSON：共同来源 id；为空表示仅基于主张分析
    UNIQUE(from_vp, to_vp, kind)
);
CREATE INDEX IF NOT EXISTS idx_rel_research ON relation(research_id);

-- 报告（模块五）
CREATE TABLE IF NOT EXISTS report (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    research_id  TEXT NOT NULL UNIQUE REFERENCES research(id) ON DELETE CASCADE,
    content      TEXT NOT NULL,   -- JSON：结构化报告
    created_at   TEXT NOT NULL
);

-- 用户反馈
CREATE TABLE IF NOT EXISTS feedback (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    research_id  TEXT,
    target_type  TEXT,   -- viewpoint | evidence | source | report
    target_id    TEXT,
    kind         TEXT,   -- 归类错误 | 来源打不开 | 证据不支持 | 缺少反方 | 分析错误
    note         TEXT,
    created_at   TEXT NOT NULL
);

-- 研究结果缓存：相同问题直接复用，避免重复消耗稀缺的直答额度
CREATE TABLE IF NOT EXISTS question_cache (
    norm_question TEXT PRIMARY KEY,     -- 归一化后的问题文本
    research_id   TEXT NOT NULL REFERENCES research(id) ON DELETE CASCADE,
    hit_count     INTEGER DEFAULT 0,    -- 被复用次数
    created_at    TEXT NOT NULL,
    last_hit_at   TEXT
);
CREATE INDEX IF NOT EXISTS idx_cache_rid ON question_cache(research_id);

-- 用户收藏（观点 / 证据 / 来源）
CREATE TABLE IF NOT EXISTS favorite (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    key         TEXT NOT NULL UNIQUE,      -- 研究ID:类型:对象ID，避免重复收藏
    research_id TEXT NOT NULL,
    kind        TEXT NOT NULL,
    payload     TEXT NOT NULL,             -- JSON：完整快照，便于离线展示
    created_at  TEXT NOT NULL
);
