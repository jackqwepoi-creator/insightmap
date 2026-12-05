import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { ViewpointItem, EvidenceItem, RelationItem } from '../lib/api'
import { favoriteApi, feedbackApi, assistApi, type AssistResult } from '../lib/api'
import {
  STANCE_LABEL, STANCE_COLOR, EV_STATUS_LABEL, EV_STATUS_COLOR,
  RELATION_LABEL, RELATION_COLOR, KIND_LABEL, KIND_COLOR,
} from '../lib/constants'

type Tab = 'evidence' | 'relations' | 'explore'

function hostOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' }
}

const EV_STATUS_NOTE: Record<string, string> = {
  supported: '当前材料整体上支持这个观点，但不代表它已被证明。',
  refuted: '当前材料整体上反驳这个观点，但仍可能存在反例。',
  disputed: '支持与反驳的材料同时存在，需要看具体条件。',
  insufficient: '当前材料不足以支持或反驳这个观点。',
}

/* ── 证据条目：像卷宗里的剪报，而不是通用卡片 ── */

function EvidenceCard({
  e, rid, focus,
}: { e: EvidenceItem; rid: string; focus: boolean }) {
  const s = e.source
  const color = RELATION_COLOR[e.relation] ?? '#665f4f'
  const [saved, setSaved] = useState(false)

  async function toggleFav() {
    if (!s?.url) return
    try {
      const res = await favoriteApi.toggle('source', {
        id: e.source_id, title: s.title, url: s.url, author: s.author,
        platform: s.platform, published_at: s.published_at,
      }, rid)
      setSaved(res.action === 'added')
    } catch { /* 网络异常时保留按钮，让用户可以重试 */ }
  }

  return (
    <article
      id={`ev-${e.id}`}
      className={`scroll-mt-4 border-t border-ink-0/12 pt-4 first:border-0 first:pt-0 ${
        focus ? 'bg-accent-soft/25 ring-1 ring-accent/35' : ''}`}
      style={focus ? { margin: '0 -8px', padding: '12px 8px 10px' } : undefined}
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="chip border" style={{ color, borderColor: color + '55' }}>
          {RELATION_LABEL[e.relation] ?? e.relation}
        </span>
        <span className="font-mono text-[11px] tracking-[0.08em] text-ink-4">
          {s?.platform === 'zhihu' ? '知乎 / ZHIHU' : '全网 / WEB'}
        </span>
        {typeof s?.voteup === 'number' && (
          <span className="font-mono text-[11px] text-ink-4" title="点赞数仅供参考，不代表可信度">
            赞同 {s.voteup}
          </span>
        )}
      </div>

      <h4 className="mt-2 text-[14.5px] font-medium leading-[1.6] text-ink-0">
        {s?.title || '（无标题）'}
      </h4>

      {e.quote ? (
        <blockquote className="quote-mark mt-2 py-0.5 pl-3 text-[13.5px] leading-[1.9] text-ink-2">
          {e.quote}
        </blockquote>
      ) : (
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-4">
          未能从返回文本中定位到可逐字引用的片段。
        </p>
      )}

      {e.note && <p className="mt-2 text-[12.5px] leading-[1.8] text-ink-3">{e.note}</p>}

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 truncate font-mono text-[11px] text-ink-4">
          {s?.author || '作者未提供'}{s?.published_at ? ` · ${s.published_at}` : ''}
          {s?.content_kind === 'snippet' ? ' · 摘要' : ''}
        </span>
        <div className="flex items-center gap-3.5">
          <button onClick={toggleFav} type="button"
                  className="font-mono text-[11.5px] tracking-[0.02em] transition-colors hover:text-accent"
                  style={{ color: saved ? '#bc4128' : '#6b6453' }}>
            {saved ? '已收藏 ✓' : '收藏'}
          </button>
          {s?.url && (
            <a href={s.url} target="_blank" rel="noreferrer"
               className="font-mono text-[11.5px] tracking-[0.02em] text-accent hover:underline">
              原文核实 ↗
            </a>
          )}
        </div>
      </div>
    </article>
  )
}

/* ── 主面板 ── */

export function ViewpointPanel({
  vp, rid, viewpoints, relations, onSelect, onClose, footer, focusEvidence,
}: {
  vp: ViewpointItem | null
  rid?: string
  viewpoints?: ViewpointItem[]
  relations?: RelationItem[]
  onSelect?: (v: ViewpointItem) => void
  onClose?: () => void
  footer?: React.ReactNode
  focusEvidence?: { id: number; nonce: number } | null
}) {
  const [tab, setTab] = useState<Tab>('evidence')
  const [saved, setSaved] = useState(false)
  const [highlight, setHighlight] = useState<number | null>(null)
  const [fbTarget, setFbTarget] = useState('')
  const [fbKind, setFbKind] = useState('归类错误')
  const [fbNote, setFbNote] = useState('')
  const [fbState, setFbState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [assistBusy, setAssistBusy] = useState(false)
  const [assistResult, setAssistResult] = useState<AssistResult | null>(null)
  const [assistErr, setAssistErr] = useState<string | null>(null)
  const bodyRef = useRef<HTMLDivElement>(null)

  useEffect(() => { setTab('evidence') }, [vp?.id])

  useEffect(() => {
    if (!vp || !rid) return
    favoriteApi.list()
      .then((r) => setSaved(r.items.some((f) => f.key === `${rid}:viewpoint:${vp.id}`)))
      .catch(() => {})
  }, [vp?.id, rid])

  /** 从地图证据簇点进来：切到证据页并定位到那一条 */
  useEffect(() => {
    if (!focusEvidence) return
    setTab('evidence')
    setHighlight(focusEvidence.id)
    const t = window.setTimeout(() => {
      const el = document.getElementById(`ev-${focusEvidence.id}`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 120)
    const t2 = window.setTimeout(() => setHighlight(null), 2600)
    return () => { window.clearTimeout(t); window.clearTimeout(t2) }
  }, [focusEvidence?.nonce, focusEvidence?.id])

  const linked = useMemo(() => {
    if (!vp || !relations || !viewpoints) return []
    return relations
      .filter((r) => r.from_vp === vp.id || r.to_vp === vp.id)
      .map((r) => {
        const otherId = r.from_vp === vp.id ? r.to_vp : r.from_vp
        const other = viewpoints.find((v) => v.id === otherId)
        return { r, other }
      })
  }, [vp, relations, viewpoints])

  if (!vp) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-5 bg-paper-1 px-8 text-center">
        <svg width="62" height="62" viewBox="0 0 62 62" fill="none" aria-hidden className="opacity-55">
          <circle cx="31" cy="31" r="21" stroke="#665f4f" strokeWidth="1" strokeDasharray="4 4" />
          <circle cx="31" cy="31" r="5" fill="#bc4128" />
          <path d="M31 31L47 17M31 31L15 46" stroke="#b9af9a" strokeWidth="1" />
          <circle cx="47" cy="17" r="2.4" fill="#3f6349" />
          <circle cx="15" cy="46" r="2.4" fill="#8a6114" />
        </svg>
        <div>
          <p className="font-display text-[18px] font-bold text-ink-1">点击地图中的任意观点</p>
          <p className="mt-2 text-[13.5px] leading-[1.8] text-ink-3">
            查看它的依据、适用条件、与其它观点的关系，
            <br />以及每一条原始来源。
          </p>
        </div>
      </div>
    )
  }

  const sc = STANCE_COLOR[vp.stance] ?? '#665f4f'
  const ec = EV_STATUS_COLOR[vp.evidence_status] ?? '#665f4f'
  const ORDER = ['direct_support', 'partial_support', 'refute', 'unknown', 'irrelevant']
  const sorted = [...vp.evidence].sort(
    (a, b) => ORDER.indexOf(a.relation) - ORDER.indexOf(b.relation))
  const counts = sorted.reduce<Record<string, number>>((m, e) => {
    m[e.relation] = (m[e.relation] ?? 0) + 1
    return m
  }, {})
  const quality = useMemo(() => {
    const withSource = vp.evidence.filter((e) => e.source?.url)
    const urls = withSource.map((e) => String(e.source?.url))
    const hosts = new Set(urls.map(hostOf).filter(Boolean))
    const duplicated = urls.length - new Set(urls).size
    const dupTitles = withSource
      .filter((e) => urls.indexOf(String(e.source?.url)) !== urls.lastIndexOf(String(e.source?.url)))
      .map((e) => e.source?.title || e.source?.url || '无标题')
      .slice(0, 3)
    const dates = withSource.map((e) => e.source?.published_at).filter(Boolean).sort()
    return {
      total: vp.evidence.length,
      traceable: withSource.length,
      hosts: hosts.size,
      duplicated,
      dupTitles,
      dateSpan: dates.length > 1 ? `${String(dates[0]).slice(0, 10)} → ${String(dates[dates.length - 1]).slice(0, 10)}` : null,
      quoted: withSource.filter((e) => !!e.quote).length,
      unknown: vp.evidence.filter((e) => e.relation === 'unknown').length,
      refute: vp.evidence.filter((e) => e.relation === 'refute').length,
      conflict: vp.evidence.some((e) => e.relation === 'refute')
        && vp.evidence.some((e) => e.relation === 'direct_support' || e.relation === 'partial_support'),
    }
  }, [vp])

  async function runAssist() {
    if (!vp || !rid) return
    setAssistBusy(true); setAssistErr(null); setAssistResult(null)
    try { setAssistResult(await assistApi.explain(rid, vp.id)) }
    catch (e: any) { setAssistErr(String(e.message || e)) }
    finally { setAssistBusy(false) }
  }

  async function submitFeedback() {
    if (!vp || !rid) return
    setFbState('sending')
    const [targetType, targetId] = (fbTarget || `viewpoint:${vp.id}`).split(':')
    try {
      await feedbackApi.submit({
        research_id: rid,
        target_type: targetType,
        target_id: targetId,
        kind: fbKind,
        note: fbNote.trim(),
      })
      setFbState('sent'); setFbNote('')
    } catch { setFbState('error') }
  }

  async function toggleFav() {
    if (!vp || !rid) return
    try {
      const res = await favoriteApi.toggle('viewpoint', {
        id: vp.id, claim: vp.claim, stance: vp.stance, scope: vp.scope,
        conditions: vp.conditions, evidence_status: vp.evidence_status,
      }, rid)
      setSaved(res.action === 'added')
    } catch { /* 保留按钮可重试 */ }
  }

  const tabs: { k: Tab; label: string; n?: number }[] = [
    { k: 'evidence', label: '证据', n: sorted.length },
    { k: 'relations', label: '关系', n: linked.length },
    { k: 'explore', label: '继续探索' },
  ]

  return (
    <div className="flex h-full flex-col bg-paper-1">
      {/* 卷宗头 */}
      <div className="relative shrink-0 border-b border-ink-0/15 px-5 pb-4 pt-4">
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-[12px] tracking-[0.14em] text-ink-4">
            V{String(vp.idx + 1).padStart(2, '0')} / 观点卷宗
          </span>
          <div className="flex items-center gap-3">
            <button onClick={toggleFav} type="button"
                    className="font-mono text-[12px] tracking-[0.02em] transition-colors hover:text-accent"
                    style={{ color: saved ? '#bc4128' : '#6b6453' }}>
              {saved ? '已收藏 ✓' : '收藏观点'}
            </button>
            {onClose && (
              <button onClick={onClose} aria-label="关闭观点卷宗"
                      className="flex h-10 w-10 items-center justify-center border border-ink-0/20 text-[18px] text-ink-2 transition-colors hover:border-ink-0 hover:bg-paper-2">
                ×
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="chip border" style={{ background: sc + '14', color: sc, borderColor: sc + '45' }}>
            {STANCE_LABEL[vp.stance] ?? vp.stance}
          </span>
          <span className="chip border" style={{ background: ec + '12', color: ec, borderColor: ec + '40' }}>
            {EV_STATUS_LABEL[vp.evidence_status] ?? vp.evidence_status}
          </span>
          {vp.origin === 'model' && (
            <span className="font-mono text-[11px] tracking-[0.06em] text-ink-4">模型归纳</span>
          )}
          {vp.origin === 'explore' && (
            <span className="font-mono text-[11px] tracking-[0.06em] text-moss">继续探索新增</span>
          )}
          {vp.origin === 'reverse' && (
            <span className="font-mono text-[11px] tracking-[0.06em] text-accent">反向探索新增</span>
          )}
          {typeof vp.merged_from === 'number' && vp.merged_from > 1 && (
            <span className="font-mono text-[11px] text-ink-4">合并 {vp.merged_from} 条相似表述</span>
          )}
        </div>

        <h3 className="mt-3 font-display text-[21px] font-bold leading-[1.55] text-ink-0">{vp.claim}</h3>

        <dl className="mt-4 space-y-2.5 border-t border-ink-0/10 pt-3.5">
          <div className="flex gap-3">
            <dt className="w-[60px] shrink-0 pt-[2px] font-mono text-[11.5px] tracking-[0.04em] text-ink-4">适用人群</dt>
            <dd className={`text-[13px] leading-[1.75] ${vp.scope ? 'text-ink-2' : 'text-ink-4'}`}>
              {vp.scope || '材料未说明'}
            </dd>
          </div>
          <div className="flex gap-3">
            <dt className="w-[60px] shrink-0 pt-[2px] font-mono text-[11.5px] tracking-[0.04em] text-ink-4">成立前提</dt>
            <dd className={`text-[13px] leading-[1.75] ${vp.conditions ? 'text-ink-2' : 'text-ink-4'}`}>
              {vp.conditions || '材料未说明'}
            </dd>
          </div>
        </dl>

        <p className="mt-3 border-l-2 pl-3 text-[12.5px] leading-[1.8] text-ink-3"
           style={{ borderColor: ec + '70' }}>
          {EV_STATUS_NOTE[vp.evidence_status] || '证据状态仅表示当前材料情况。'}
        </p>
      </div>

      {/* 标签 */}
      <div className="flex shrink-0 items-center gap-1 border-b border-ink-0/15 px-3">
        {tabs.map((t) => (
          <button key={t.k} onClick={() => setTab(t.k)}
                  className={`relative min-h-[44px] px-3 text-[14px] transition-colors ${
                    tab === t.k ? 'font-medium text-ink-0' : 'text-ink-3 hover:text-ink-1'}`}>
            {t.label}
            {typeof t.n === 'number' && (
              <span className="ml-1.5 font-mono text-[11px] text-ink-4">{t.n}</span>
            )}
            {tab === t.k && <span className="absolute inset-x-2.5 bottom-0 h-[2px] bg-accent" />}
          </button>
        ))}
        <span className="ml-auto pr-2 font-mono text-[11px] tracking-[0.04em] text-ink-4">
          可逐条核实
        </span>
      </div>

      {/* 内容 */}
      <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {tab === 'evidence' && (
          <>
            {sorted.length > 0 && (
              <div className="mb-4 flex flex-wrap gap-x-3.5 gap-y-2 border-b border-ink-0/10 pb-3">
                {Object.entries(counts).map(([rel, n]) => (
                  <span key={rel} className="inline-flex items-center gap-1.5 font-mono text-[11.5px]"
                        style={{ color: RELATION_COLOR[rel] ?? '#665f4f' }}>
                    <span className="h-[7px] w-[7px] rounded-full" style={{ background: RELATION_COLOR[rel] }} />
                    {RELATION_LABEL[rel] ?? rel} {n}
                  </span>
                ))}
              </div>
            )}

            {sorted.length > 0 && (
              <div className="mb-4 border border-ink-0/12 bg-paper-0/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] tracking-[0.08em] text-ink-4">
                    EVIDENCE QUALITY / 证据质量（不打分）
                  </span>
                  <span className="font-mono text-[10.5px] text-ink-4">仅据当前材料</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[13px] leading-[1.65] text-ink-2 sm:grid-cols-3">
                  <span>可追溯原文 {quality.traceable}/{quality.total}</span>
                  <span>独立域名 {quality.hosts}</span>
                  <span>逐字引文 {quality.quoted}</span>
                  <span>重复转载 {quality.duplicated}</span>
                  <span>反驳材料 {quality.refute}</span>
                  <span>关系未判 {quality.unknown}</span>
                  {quality.dateSpan && <span>材料时间 {quality.dateSpan}</span>}
                  {quality.conflict && <span className="text-ochre">存在相互冲突材料</span>}
                </div>
                {quality.dupTitles.length > 0 && (
                  <p className="mt-1.5 truncate font-mono text-[11px] text-ink-4" title={quality.dupTitles.join('；')}>
                    重复转载：{quality.dupTitles.join('；')}
                  </p>
                )}
                {(quality.duplicated > 0 || quality.unknown > 0) && (
                  <p className="mt-2 border-t border-ink-0/10 pt-2 text-[12.5px] leading-[1.7] text-ochre">
                    {quality.duplicated > 0 ? `检测到 ${quality.duplicated} 条重复链接，不要当作独立来源。` : ''}
                    {quality.unknown > 0 ? `${quality.unknown} 条材料的关系尚未判定，需回原文核实。` : ''}
                  </p>
                )}
              </div>
            )}

            <div className="mb-4 border border-indigo/30 bg-paper-0/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10.5px] tracking-[0.08em] text-indigo">
                  ASSIST / 直答 Agent 档位辅助解释
                </span>
                <button onClick={runAssist} disabled={assistBusy}
                        className="h-8 border border-indigo/35 px-2.5 font-mono text-[10px] text-indigo hover:bg-indigo/5 disabled:opacity-50">
                  {assistBusy ? '解释中…' : '基于现有证据解释'}
                </button>
              </div>
              {assistErr && <p className="mt-2 text-[11.5px] leading-[1.6] text-ochre">{assistErr}</p>}
              {assistResult && (
                <div className="mt-2 border-t border-ink-0/10 pt-2">
                  <p className="text-[12.5px] leading-[1.8] text-ink-2">{assistResult.answer}</p>
                  <p className="mt-1 font-mono text-[10px] text-ink-4">
                    {assistResult.model} · 已有材料 {assistResult.evidence_ids.length} 条 · 未重新检索
                  </p>
                </div>
              )}
            </div>

            {sorted.length === 0 ? (
              <div className="state">
                <p className="state-title text-[16px]">当前材料不足以判断</p>
                <p className="state-body">
                  系统不会用模型猜测填补空白。你可以用下方的「继续探索」
                  围绕这个观点再检索一次支持或反方材料。
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {sorted.map((e) => (
                  <EvidenceCard key={e.id} e={e} rid={rid || ''} focus={highlight === e.id} />
                ))}
              </div>
            )}

            <div className="mt-5 border-t border-ink-0/10 pt-3">
              <p className="font-mono text-[11px] tracking-[0.08em] text-ink-4">USER CORRECTION / 知识纠错</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <select value={fbTarget || `viewpoint:${vp.id}`} onChange={(e) => setFbTarget(e.target.value)}
                        className="field h-9 min-h-0 py-1.5 text-[12px]">
                  <option value={`viewpoint:${vp.id}`}>观点 V{String(vp.idx + 1).padStart(2, '0')}</option>
                  {sorted.map((e) => <option key={`ev-${e.id}`} value={`evidence:${e.id}`}>证据 E{e.id}</option>)}
                  {Array.from(new Map(sorted.filter((e) => e.source).map((e) => [e.source_id, e.source])).entries()).map(([sid, src]) => (
                    <option key={`src-${sid}`} value={`source:${sid}`}>来源 {src?.title?.slice(0, 18) || sid}</option>
                  ))}
                </select>
                <select value={fbKind} onChange={(e) => setFbKind(e.target.value)}
                        className="field h-9 min-h-0 py-1.5 text-[12px]">
                  {['证据不支持', '归类错误', '来源打不开', '缺少反方材料', '分析错误'].map((k) => (
                    <option key={k} value={k}>{k}</option>
                  ))}
                </select>
              </div>
              <textarea value={fbNote} onChange={(e) => setFbNote(e.target.value)} rows={2}
                        placeholder="说明具体问题；反馈不会自动改变数据。"
                        className="mt-2 w-full resize-none border border-ink-0/15 bg-paper-0 px-2 py-1.5 text-[12.5px] leading-[1.6] outline-none focus:border-ink-0/40" />
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[11px] leading-[1.6] text-ink-4">
                  {fbState === 'sent' ? '已记录，等待人工复核，不会自动改变数据。'
                    : fbState === 'error' ? '提交失败，请稍后重试。' : '你的反馈仅作为复核依据。'}
                </span>
                <button onClick={submitFeedback} disabled={fbState === 'sending'}
                        className="h-8 border border-ink-0/20 px-2.5 font-mono text-[10.5px] text-ink-2 hover:border-ink-0/45">
                  {fbState === 'sending' ? '提交中…' : '提交纠错'}
                </button>
              </div>
            </div>

            <p className="mt-5 border-t border-ink-0/10 pt-3 text-[12px] leading-[1.8] text-ink-4">
              证据关系由模型逐条判断，可能存在错误。相关不等于支持；
              点击原文链接可自行核实。
            </p>

            {linked.length > 0 && (
              <div className="mt-4 border-t border-ink-0/10 pt-3">
                <div className="flex items-center justify-between">
                  <p className="font-mono text-[11.5px] tracking-[0.06em] text-ink-4">它和哪些观点有关</p>
                  <button onClick={() => setTab('relations')}
                          className="font-mono text-[11.5px] text-accent hover:underline">
                    全部 {linked.length} 条 →
                  </button>
                </div>
                <div className="mt-2 space-y-2">
                  {linked.slice(0, 3).map(({ r, other }) => {
                    const c = KIND_COLOR[r.kind] ?? '#665f4f'
                    return (
                      <button key={r.id} onClick={() => other && onSelect?.(other)}
                              className="group flex w-full items-start gap-2 border border-ink-0/10 bg-paper-0/40 p-2.5 text-left transition-colors hover:border-ink-0/25 hover:bg-paper-0">
                        <span className="mt-[6px] h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: c }} />
                        <span className="min-w-0 flex-1">
                          <span className="font-mono text-[11px]" style={{ color: c }}>
                            {KIND_LABEL[r.kind] ?? r.kind}
                          </span>
                          <span className="mt-0.5 block line-clamp-2 text-[12.5px] leading-[1.6] text-ink-2">
                            {other?.claim || r.explanation}
                          </span>
                        </span>
                        <span className="text-[12px] text-ink-4 transition-transform group-hover:translate-x-0.5">→</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-ink-0/10 pt-3">
              <span className="text-[12px] text-ink-4">发现归类错误或来源失效？</span>
              <Link to="/me" className="font-mono text-[11.5px] tracking-[0.02em] text-accent hover:underline">
                提交反馈 →
              </Link>
            </div>
          </>
        )}

        {tab === 'relations' && (
          <>
            {linked.length === 0 ? (
              <div className="state">
                <p className="state-title text-[16px]">没有可靠的关系判断</p>
                <p className="state-body">
                  本次研究没有为这个观点生成关系。这可能意味着材料不足，
                  也可能意味着它与其他观点的分歧尚不明确。
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {linked.map(({ r, other }) => {
                  const c = KIND_COLOR[r.kind] ?? '#665f4f'
                  return (
                    <div key={r.id} className="border-t border-ink-0/10 pt-3.5 first:border-0 first:pt-0">
                      <div className="flex items-center gap-2">
                        <span className="h-[2px] w-5" style={{ background: c }} />
                        <span className="font-mono text-[12px] tracking-[0.04em]" style={{ color: c }}>
                          {KIND_LABEL[r.kind] ?? r.kind}
                        </span>
                      </div>
                      <p className="mt-2 text-[13px] leading-[1.85] text-ink-2">{r.explanation}</p>
                      {other && (
                        <button onClick={() => onSelect?.(other)}
                                className="group mt-2.5 flex w-full items-start gap-2.5 border border-ink-0/12 bg-paper-0/50 p-3 text-left transition-colors hover:border-ink-0/30 hover:bg-paper-0">
                          <span className="mt-[3px] font-mono text-[11px] text-ink-4">
                            V{String(other.idx + 1).padStart(2, '0')}
                          </span>
                          <span className="min-w-0 flex-1 text-[13px] leading-[1.6] text-ink-2 group-hover:text-ink-0">
                            {other.claim}
                          </span>
                          <span className="text-[12px] text-ink-4 transition-transform group-hover:translate-x-0.5">→</span>
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
            <p className="mt-4 border-t border-ink-0/10 pt-3 text-[12px] leading-[1.8] text-ink-4">
              关系类型表示两个观点在哪个维度上不同，不代表谁对谁错。
            </p>
          </>
        )}

        {tab === 'explore' && (
          <div className="-mx-5 -my-4">
            {footer || (
              <p className="px-5 py-4 text-[13px] text-ink-3">
                继续探索功能需要在一个真实的研究中使用。
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
