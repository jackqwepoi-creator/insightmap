import { useEffect, useMemo, useState } from 'react'
import type { RelationItem, SourceItem, ViewpointItem } from '../lib/api'
import {
  KIND_COLOR, KIND_HINT, KIND_LABEL, STANCE_COLOR, STANCE_LABEL,
  EV_STATUS_COLOR, EV_STATUS_LABEL,
} from '../lib/constants'

/** 观点对决：并置两个真实观点，展示各自证据与成立条件，不判胜负。 */
export function IdeaArena({
  viewpoints, relations, sources, initialA, initialB, onClose, onSelect,
}: {
  viewpoints: ViewpointItem[]
  relations: RelationItem[]
  sources: SourceItem[]
  initialA?: number | null
  initialB?: number | null
  onClose: () => void
  onSelect: (v: ViewpointItem) => void
}) {
  const first = viewpoints[0]?.id ?? null
  const [aId, setAId] = useState<number | null>(initialA ?? first)
  const [bId, setBId] = useState<number | null>(initialB ?? viewpoints[1]?.id ?? first)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [onClose])

  const a = viewpoints.find((v) => v.id === aId) ?? null
  const b = viewpoints.find((v) => v.id === bId) ?? null
  const relation = useMemo(() => relations.find((r) =>
    (r.from_vp === aId && r.to_vp === bId) || (r.from_vp === bId && r.to_vp === aId)), [relations, aId, bId])

  const basisSources = useMemo(() => {
    try {
      const ids = JSON.parse(relation?.basis || '{}')?.shared_source_ids
      if (!Array.isArray(ids)) return []
      return ids.map((id: number) => sources.find((s) => s.id === id)).filter(Boolean) as SourceItem[]
    } catch { return [] }
  }, [relation, sources])

  const support = (v: ViewpointItem | null) =>
    v?.evidence.filter((e) => e.relation === 'direct_support' || e.relation === 'partial_support') ?? []
  const against = (v: ViewpointItem | null) => v?.evidence.filter((e) => e.relation === 'refute') ?? []

  if (!a || !b) return null

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink-0/45 sm:items-center sm:p-5"
         onClick={onClose}>
      <div className="flex max-h-[94dvh] w-full max-w-[1080px] flex-col overflow-hidden border border-ink-0/30 bg-paper-0 shadow-panel"
           onClick={(e) => e.stopPropagation()}>
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-0/20 bg-paper-1 px-4 py-3.5 sm:px-6">
          <div>
            <p className="font-mono text-[11px] tracking-[0.16em] text-accent">IDEA ARENA / 观点对决</p>
            <h2 className="mt-1 font-display text-[24px] font-bold text-ink-0 sm:text-[30px]">
              不判胜负，只看各自成立的条件
            </h2>
            <p className="mt-1 text-[12.5px] leading-[1.7] text-ink-3">
              两侧都是真实观点；证据强弱、成立前提与分歧点分开呈现。
            </p>
          </div>
          <button onClick={onClose} aria-label="关闭观点对决"
                  className="flex h-10 w-10 shrink-0 items-center justify-center border border-ink-0/20 text-[20px] text-ink-2 hover:border-ink-0 hover:bg-paper-2">
            ×
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="grid gap-px bg-ink-0/12 lg:grid-cols-[1fr_250px_1fr]">
            <Side vp={a} side="A" support={support(a)} against={against(a)} onSelect={onSelect} onSwitch={() => setAId(bId)} />
            <section className="bg-paper-1 p-4">
              <p className="font-mono text-[10.5px] tracking-[0.12em] text-ink-4">CONTESTED / 争议轴</p>
              {relation ? (
                <>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: KIND_COLOR[relation.kind] ?? '#665f4f' }} />
                    <span className="font-display text-[16px] font-bold" style={{ color: KIND_COLOR[relation.kind] }}>
                      {KIND_LABEL[relation.kind] ?? relation.kind}
                    </span>
                  </div>
                  <p className="mt-1 text-[11.5px] leading-[1.7] text-ink-3">
                    {KIND_HINT[relation.kind] ?? '模型识别的观点关系'}
                  </p>
                  <p className="mt-3 border-l-2 border-accent/50 pl-2.5 text-[12px] leading-[1.8] text-ink-2">
                    {relation.explanation}
                  </p>
                  <div className="mt-3 border-t border-ink-0/12 pt-2.5">
                    <p className="font-mono text-[10.5px] text-ink-4">
                      {basisSources.length ? `共同材料 ${basisSources.length} 条` : '无共同材料'}
                    </p>
                    {basisSources.length > 0 ? (
                      <div className="mt-1.5 space-y-1">
                        {basisSources.slice(0, 3).map((s) => (
                          <a key={s.id} href={s.url} target="_blank" rel="noreferrer"
                             className="block truncate text-[11px] text-ink-3 underline decoration-ink-0/20 underline-offset-2 hover:text-accent">
                            {s.title || s.url}
                          </a>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1.5 text-[11px] leading-[1.65] text-ochre">
                        仅基于双方主张的模型分析，不代表已有共同证据。
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <p className="mt-3 text-[12px] leading-[1.8] text-ink-3">
                  这两条观点之间没有已识别的直接关系。可以把它们并置，观察各自成立的条件与证据。
                </p>
              )}

              <div className="mt-4 border-t border-ink-0/12 pt-3">
                <p className="font-mono text-[10.5px] tracking-[0.12em] text-ink-4">SWITCH / 换一侧</p>
                <div className="mt-2 space-y-1.5">
                  <select value={String(aId ?? '')} onChange={(e) => setAId(Number(e.target.value))}
                          className="field h-9 min-h-0 w-full py-1 text-[11.5px]">
                    {viewpoints.map((v) => <option key={v.id} value={v.id}>A · V{String(v.idx + 1).padStart(2, '0')} {v.claim.slice(0, 26)}</option>)}
                  </select>
                  <select value={String(bId ?? '')} onChange={(e) => setBId(Number(e.target.value))}
                          className="field h-9 min-h-0 w-full py-1 text-[11.5px]">
                    {viewpoints.map((v) => <option key={v.id} value={v.id}>B · V{String(v.idx + 1).padStart(2, '0')} {v.claim.slice(0, 26)}</option>)}
                  </select>
                </div>
              </div>
            </section>
            <Side vp={b} side="B" support={support(b)} against={against(b)} onSelect={onSelect} onSwitch={() => setBId(aId)} />
          </div>
        </div>

        <div className="border-t border-ink-0/15 bg-paper-1 px-4 py-3 sm:px-6">
          <p className="font-mono text-[10px] tracking-[0.12em] text-ink-4">CONDITIONAL READOUT / 条件化对照</p>
          <p className="mt-1.5 text-[12px] leading-[1.8] text-ink-2">
            A 侧当前有 {support(a).length} 条支持材料、{against(a).length} 条反驳材料；B 侧有 {support(b).length} 条支持、{against(b).length} 条反驳。
            {relation ? ` 两者的分歧被识别为「${KIND_LABEL[relation.kind] ?? relation.kind}」。` : ' 两者之间没有已识别的直接关系。'}
            A 成立的前提是：{a.conditions || a.scope || '材料未明确说明'}；B 成立的前提是：{b.conditions || b.scope || '材料未明确说明'}。
            这不是胜负判定——它只说明在现有材料下，两种说法各自依赖什么条件。
          </p>
        </div>

        <footer className="border-t border-ink-0/15 bg-paper-1 px-4 py-2.5 text-[11px] leading-[1.7] text-ink-4 sm:px-6">
          这里是“条件化对照”，不是投票或胜负判定。证据数量不等于证据质量，点击原文自行核实。
        </footer>
      </div>
    </div>
  )
}

function Side({
  vp, side, support, against, onSelect, onSwitch,
}: {
  vp: ViewpointItem
  side: 'A' | 'B'
  support: ViewpointItem['evidence']
  against: ViewpointItem['evidence']
  onSelect: (v: ViewpointItem) => void
  onSwitch: () => void
}) {
  const color = STANCE_COLOR[vp.stance] ?? '#665f4f'
  return (
    <section className="bg-paper-0 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10.5px] tracking-[0.12em] text-ink-4">{side} / 观点 {String(vp.idx + 1).padStart(2, '0')}</span>
        <span className="flex items-center gap-1.5 font-mono text-[10.5px]" style={{ color }}>
          <span className="h-2 w-2 rounded-full" style={{ background: color }} />
          {STANCE_LABEL[vp.stance] ?? vp.stance}
        </span>
      </div>
      <h3 className="mt-2 font-display text-[18px] font-bold leading-[1.55] text-ink-0 sm:text-[20px]">
        {vp.claim}
      </h3>
      <p className="mt-2 text-[11.5px] leading-[1.7] text-ink-3">
        {vp.scope ? `适用：${vp.scope}` : '适用范围未说明'}
        {vp.conditions ? ` · 前提：${vp.conditions}` : ''}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="chip" style={{ background: `${EV_STATUS_COLOR[vp.evidence_status]}18`, color: EV_STATUS_COLOR[vp.evidence_status] }}>
          {EV_STATUS_LABEL[vp.evidence_status] ?? vp.evidence_status}
        </span>
        <span className="font-mono text-[10.5px] text-ink-4">支持 {support.length} · 反驳 {against.length} · 共 {vp.evidence.length} 条</span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
        <EvidenceList title="支持材料" items={support} tone="moss" />
        <EvidenceList title="反驳材料" items={against} tone="accent" />
      </div>

      <div className="mt-4 flex gap-2">
        <button onClick={() => onSelect(vp)}
                className="btn btn-ink h-9 min-h-0 px-3 text-[11.5px]">在地图中查看</button>
        <button onClick={onSwitch}
                className="btn h-9 min-h-0 border border-ink-0/20 px-3 text-[11.5px] text-ink-2 hover:border-ink-0/40">
          换到另一侧
        </button>
      </div>
    </section>
  )
}

function EvidenceList({ title, items, tone }: { title: string; items: ViewpointItem['evidence']; tone: 'moss' | 'accent' }) {
  return (
    <div>
      <p className="font-mono text-[10.5px] tracking-[0.1em]" style={{ color: tone === 'moss' ? '#3f6349' : '#a2402c' }}>
        {title} / {items.length}
      </p>
      {items.length === 0 ? (
        <p className="mt-1 text-[11px] leading-[1.65] text-ink-4">当前没有{title.slice(0, 2)}材料。</p>
      ) : (
        <div className="mt-1.5 space-y-1.5">
          {items.slice(0, 3).map((e) => (
            <div key={e.id} className="animate-rise border-l-2 pl-2" style={{ borderColor: tone === 'moss' ? 'rgba(63,99,73,0.35)' : 'rgba(162,64,44,0.35)', animationDelay: `${Math.min(280, Number(String(e.id).slice(-2)) * 12)}ms` }}>
              <p className="line-clamp-2 text-[11.5px] leading-[1.65] text-ink-2">{e.quote || e.note || '（无引文）'}</p>
              {e.source && (
                <a href={e.source.url} target="_blank" rel="noreferrer"
                   className="mt-1 block truncate font-mono text-[10px] text-ink-4 hover:text-accent">
                  {e.source.title || e.source.url} ↗
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
