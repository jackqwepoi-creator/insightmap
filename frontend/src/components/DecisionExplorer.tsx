import { useState } from 'react'
import type { ResearchDetail, WhatIfResult } from '../lib/api'
import { whatIfApi } from '../lib/api'

const PRESETS = ['预算收紧', '就业市场变差', '个人目标改变', '年龄阶段变化', '时间跨度拉长']

/** 多条件决策辅助：并列两次基于已有材料的推演，不生成概率或胜负。 */
export function DecisionExplorer({
  detail, onClose, onContinue,
}: {
  detail: ResearchDetail
  onClose: () => void
  onContinue: (question: string) => void
}) {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [ra, setRa] = useState<WhatIfResult | null>(null)
  const [rb, setRb] = useState<WhatIfResult | null>(null)

  async function run() {
    if (a.trim().length < 2 || b.trim().length < 2) {
      setErr('请填写两个不同的条件，至少 2 个字。'); return
    }
    setBusy(true); setErr(null); setRa(null); setRb(null)
    try {
      const [x, y] = await Promise.all([
        whatIfApi.run(detail.research.id, a.trim()),
        whatIfApi.run(detail.research.id, b.trim()),
      ])
      setRa(x); setRb(y)
    } catch (e: any) {
      setErr(String(e.message || e))
    } finally { setBusy(false) }
  }

  const bothStill = ra && rb
    ? ra.still_applicable.filter((x) => rb.still_applicable.some((y) => y.viewpoint_id === x.viewpoint_id))
    : []
  const bothNeed = ra && rb
    ? ra.needs_research.filter((x) => rb.needs_research.some((y) => y === x))
    : []

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink-0/45 sm:items-center sm:p-5"
         onClick={onClose}>
      <div className="flex max-h-[94dvh] w-full max-w-[1080px] flex-col overflow-hidden border border-ink-0/30 bg-paper-0 shadow-panel"
           onClick={(e) => e.stopPropagation()}>
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-0/20 bg-paper-1 px-4 py-3.5 sm:px-6">
          <div>
            <p className="font-mono text-[11px] tracking-[0.14em] text-indigo">CONDITIONAL DECISION / 多条件决策辅助</p>
            <h2 className="mt-1 font-display text-[22px] font-bold text-ink-0 sm:text-[28px]">两个条件，分别会改变什么？</h2>
            <p className="mt-1 max-w-[720px] text-[12px] leading-[1.7] text-ink-3">
              并列两次基于已有材料的推演；不生成概率、分数或胜者，也不重新检索。
            </p>
          </div>
          <button onClick={onClose} aria-label="关闭条件决策"
                  className="flex h-10 w-10 shrink-0 items-center justify-center border border-ink-0/20 text-[20px] text-ink-2 hover:border-ink-0">
            ×
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          <div className="grid gap-3 sm:grid-cols-2">
            {[['条件 A', a, setA], ['条件 B', b, setB]].map(([label, value, setter]) => (
              <div key={label as string} className="border border-ink-0/15 bg-paper-1 p-3">
                <span className="font-mono text-[10.5px] tracking-[0.08em] text-ink-4">{label as string}</span>
                <input value={value as string} onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                       placeholder="例如：家庭经济压力明显增加"
                       className="field mt-2 h-10 min-h-0 w-full py-2 text-[13px]" />
                <div className="mt-2 flex flex-wrap gap-1">
                  {PRESETS.map((p) => (
                    <button key={p} onClick={() => (setter as (v: string) => void)(p)}
                            className="border border-ink-0/12 px-1.5 py-0.5 font-mono text-[9.5px] text-ink-3 hover:border-accent/40">
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <button onClick={run} disabled={busy}
                  className="btn btn-ink mt-3 h-10 w-full text-[12.5px]">
            {busy ? '正在推演两个条件…' : '并列推演'}
          </button>
          {err && <p className="mt-2 border-l-2 border-ochre pl-2 text-[12px] leading-[1.7] text-ochre">{err}</p>}

          {ra && rb && (
            <div className="mt-5 space-y-4 animate-fade">
              <p className="border-l-2 border-ochre/60 pl-2.5 text-[11.5px] leading-[1.7] text-ochre">
                两种条件下都成立的判断，不代表现实必然如此；仍需回到证据与原文。
              </p>

              <div className="grid gap-px bg-ink-0/12 lg:grid-cols-2">
                <Column title={`条件 A · ${ra.condition}`} result={ra} onContinue={onContinue} />
                <Column title={`条件 B · ${rb.condition}`} result={rb} onContinue={onContinue} />
              </div>

              <section className="border border-moss/30 bg-moss-soft/25 p-3">
                <p className="font-mono text-[10.5px] tracking-[0.08em] text-moss">
                  两种条件下都可能仍适用 / {bothStill.length}
                </p>
                <div className="mt-1.5 space-y-1">
                  {bothStill.map((x) => <p key={x.viewpoint_id} className="text-[12px] leading-[1.6] text-ink-2">· {x.claim}</p>)}
                  {bothStill.length === 0 && <p className="text-[12px] text-ink-4">没有可确认同时适用的观点。</p>}
                </div>
              </section>

              <section className="border border-ochre/30 bg-ochre-soft/25 p-3">
                <p className="font-mono text-[10.5px] tracking-[0.08em] text-ochre">
                  两种条件下都需要重新研究 / {bothNeed.length}
                </p>
                <div className="mt-1.5 space-y-1">
                  {bothNeed.map((x, i) => <p key={i} className="text-[12px] leading-[1.6] text-ink-2">· {x}</p>)}
                  {bothNeed.length === 0 && <p className="text-[12px] text-ink-4">没有完全重合的待重研问题。</p>}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Column({
  title, result, onContinue,
}: {
  title: string
  result: WhatIfResult
  onContinue: (q: string) => void
}) {
  return (
    <section className="bg-paper-1 p-4">
      <h3 className="font-display text-[16px] font-bold text-ink-0">{title}</h3>
      <p className="mt-2 text-[12px] leading-[1.8] text-ink-2">{result.condition_analysis}</p>
      <p className="mt-3 font-mono text-[10px] tracking-[0.08em] text-accent">
        受影响观点 / {result.impacted_viewpoints.length}
      </p>
      <div className="mt-1.5 space-y-2">
        {result.impacted_viewpoints.map((x) => (
          <div key={x.viewpoint_id} className="border-t border-ink-0/10 pt-2 first:border-0 first:pt-0">
            <p className="text-[12px] leading-[1.6] text-ink-1">{x.claim}</p>
            <p className="mt-0.5 font-mono text-[9.5px] text-ink-4">{x.direction ?? '改变边界'} · 置信 {x.confidence ?? 'low'}</p>
            <p className="mt-1 text-[11px] leading-[1.65] text-ink-3">{x.why}</p>
          </div>
        ))}
      </div>
      <button onClick={() => onContinue(`${result.question}（条件：${result.condition}）`)}
              className="mt-3 border border-accent/35 px-2 py-1 font-mono text-[10px] text-accent hover:bg-accent-soft/30">
        以此条件发起真实研究 →
      </button>
    </section>
  )
}
