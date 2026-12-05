import { useMemo, useState } from 'react'
import type { ResearchDetail, ViewpointItem } from '../lib/api'
import { EV_STATUS_COLOR, EV_STATUS_LABEL, STANCE_COLOR } from '../lib/constants'

type Category = {
  key: string
  label: string
  color: string
  note: string
  vps: ViewpointItem[]
  gaps: string[]
}

/** 知识盲区雷达：只使用证据状态、关系与报告缺口，不新增判断。 */
export function BlindspotRadar({
  detail, onClose, onSelect, onChallenge,
}: {
  detail: ResearchDetail
  onClose: () => void
  onSelect: (v: ViewpointItem) => void
  onChallenge: (condition: string) => void
}) {
  const [sel, setSel] = useState('disputed')

  const cats = useMemo<Category[]>(() => {
    const vps = detail.viewpoints
    const contested = new Set<number>()
    for (const r of detail.relations) {
      if (r.kind === 'contradiction') { contested.add(r.from_vp); contested.add(r.to_vp) }
    }
    const gaps = detail.report?.insufficient_evidence ?? []
    const further = detail.report?.further_questions ?? []
    return [
      {
        key: 'supported', label: '已有证据', color: '#3f6349',
        note: '观点在现有材料中获得支持；不代表现实为真。',
        vps: vps.filter((v) => v.evidence_status === 'supported'), gaps: [],
      },
      {
        key: 'disputed', label: '明显争议', color: '#a2402c',
        note: '观点之间或材料之间存在对立、反驳或未解分歧。',
        vps: vps.filter((v) => v.evidence_status === 'disputed' || contested.has(v.id)), gaps: [],
      },
      {
        key: 'insufficient', label: '证据不足', color: '#8a6114',
        note: '现有材料不足以支撑判断，或观点没有证据。',
        vps: vps.filter((v) => v.evidence_status === 'insufficient' || v.evidence.length === 0), gaps,
      },
      {
        key: 'conditions', label: '条件未验证', color: '#4b5478',
        note: '观点没有明确成立条件，或仍有证据关系未被判定。',
        vps: vps.filter((v) => !v.conditions || v.evidence.some((e) => e.relation === 'unknown')), gaps: [],
      },
      {
        key: 'unanswered', label: '尚未回答', color: '#665f4f',
        note: '报告明确列出的未解问题与后续问题；没有则不臆造。',
        vps: [], gaps: further,
      },
    ]
  }, [detail])

  const current = cats.find((c) => c.key === sel) ?? cats[0]
  const totalGaps = cats.reduce((n, c) => n + c.gaps.length, 0)

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink-0/45 sm:items-center sm:p-5"
         onClick={onClose}>
      <div className="flex max-h-[94dvh] w-full max-w-[980px] flex-col overflow-hidden border border-ink-0/30 bg-paper-0 shadow-panel"
           onClick={(e) => e.stopPropagation()}>
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-0/20 bg-paper-1 px-4 py-3.5 sm:px-6">
          <div>
            <p className="font-mono text-[11px] tracking-[0.16em] text-indigo">BLINDSPOT RADAR / 知识盲区</p>
            <h2 className="mt-1 font-display text-[24px] font-bold text-ink-0 sm:text-[30px]">我们还不知道什么？</h2>
            <p className="mt-1 max-w-[700px] text-[12.5px] leading-[1.7] text-ink-3">
              分类来自真实证据状态、关系类型与报告缺口；点击区域查看具体问题，不把“没找到”包装成“不存在”。
            </p>
          </div>
          <button onClick={onClose} aria-label="关闭知识盲区"
                  className="flex h-10 w-10 shrink-0 items-center justify-center border border-ink-0/20 text-[20px] text-ink-2 hover:border-ink-0 hover:bg-paper-2">
            ×
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="grid gap-px bg-ink-0/12 lg:grid-cols-[360px_1fr]">
            <div className="bg-paper-0 p-4 sm:p-5">
              <div className="relative mx-auto h-[300px] w-[300px] sm:h-[330px] sm:w-[330px]">
                <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
                  {[18, 28, 38].map((r) => <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="rgba(25,23,18,0.12)" strokeWidth="0.3" />)}
                  {[0, 72, 144, 216, 288].map((a) => {
                    const rad = (a - 90) * Math.PI / 180
                    return <line key={a} x1="50" y1="50" x2={50 + Math.cos(rad) * 41} y2={50 + Math.sin(rad) * 41}
                                 stroke="rgba(25,23,18,0.10)" strokeWidth="0.3" />
                  })}
                </svg>
                {cats.map((c, i) => {
                  const a = (i * 72 - 90) * Math.PI / 180
                  const r = 34 + Math.min(6, c.vps.length + c.gaps.length) * 0.5
                  const x = 50 + Math.cos(a) * r
                  const y = 50 + Math.sin(a) * r
                  const active = c.key === sel
                  return (
                    <button key={c.key} onClick={() => setSel(c.key)}
                            className="absolute -translate-x-1/2 -translate-y-1/2 text-left"
                            style={{ left: `${x}%`, top: `${y}%` }}>
                      <span className={`flex items-center gap-1.5 border bg-paper-1 px-2 py-1 font-mono text-[9px] transition-all ${
                        active ? 'border-ink-0/60 shadow-sm' : 'border-ink-0/15 opacity-75 hover:opacity-100'}`}>
                        <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />
                        <span className="whitespace-nowrap" style={{ color: active ? c.color : '#665f4f' }}>{c.label}</span>
                        <span className="text-ink-4">{c.vps.length + c.gaps.length}</span>
                      </span>
                    </button>
                  )
                })}
                <div className="absolute left-1/2 top-1/2 w-[120px] -translate-x-1/2 -translate-y-1/2 text-center">
                  <p className="font-mono text-[9px] text-ink-4">KNOWN / UNKNOWN</p>
                  <p className="mt-1 font-display text-[28px] font-bold text-ink-0">{detail.viewpoints.length}</p>
                  <p className="font-mono text-[9px] text-ink-4">观点 · {totalGaps} 缺口</p>
                </div>
              </div>
              <p className="mt-1 text-center font-mono text-[9.5px] text-ink-4">点击雷达上的区域查看具体盲区</p>
            </div>

            <section className="bg-paper-1 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: current.color }} />
                <h3 className="font-display text-[19px] font-bold text-ink-0">{current.label}</h3>
                <span className="font-mono text-[10px] text-ink-4">{current.vps.length + current.gaps.length} 项</span>
              </div>
              <p className="mt-1.5 text-[12px] leading-[1.75] text-ink-3">{current.note}</p>

              <div className="mt-3 space-y-2.5">
                {current.vps.map((v) => (
                  <button key={v.id} onClick={() => { onSelect(v); onClose() }}
                          className="block w-full border border-ink-0/12 bg-paper-0 p-3 text-left transition-colors hover:border-accent/40">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[9.5px]" style={{ color: STANCE_COLOR[v.stance] }}>
                        V{String(v.idx + 1).padStart(2, '0')} · {v.evidence.length} 条证据
                      </span>
                      <span className="chip" style={{ background: `${EV_STATUS_COLOR[v.evidence_status]}18`, color: EV_STATUS_COLOR[v.evidence_status] }}>
                        {EV_STATUS_LABEL[v.evidence_status] ?? v.evidence_status}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[12px] leading-[1.7] text-ink-1">{v.claim}</p>
                    <span className="mt-1 block font-mono text-[10px] text-accent">在地图中查看 →</span>
                  </button>
                ))}
                {current.gaps.map((g, i) => (
                  <div key={`${g}-${i}`} className="border border-ink-0/12 bg-paper-0 p-3">
                    <p className="text-[12px] leading-[1.75] text-ink-2">{g}</p>
                    <button onClick={() => { onChallenge(g); onClose() }}
                            className="mt-2 border border-accent/30 px-2 py-1 font-mono text-[10px] text-accent hover:bg-accent-soft/30">
                      以此为条件推演 →
                    </button>
                  </div>
                ))}
                {current.vps.length === 0 && current.gaps.length === 0 && (
                  <p className="text-[12px] leading-[1.8] text-ink-4">这一类目前没有明确条目；不补造缺口。</p>
                )}
              </div>
            </section>
          </div>
        </div>
        <footer className="border-t border-ink-0/15 bg-paper-1 px-4 py-2.5 text-[10.5px] leading-[1.7] text-ink-4 sm:px-6">
          盲区分母不是“越多越好”；它只反映这次研究收集到的材料与已完成的判断。
        </footer>
      </div>
    </div>
  )
}
