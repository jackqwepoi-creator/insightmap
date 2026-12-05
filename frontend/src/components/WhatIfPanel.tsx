import { useState } from 'react'
import type { ResearchDetail, WhatIfResult } from '../lib/api'
import { whatIfApi } from '../lib/api'

const PRESETS = ['人群换成老年人', '摄入量/强度翻倍', '时间范围拉长到十年', '成本或预算收紧', '执行环境发生变化']

/** 假设挑战：只基于已有材料做条件推演，明确区分证据与模型推断。 */
export function WhatIfPanel({
  detail, onClose, onContinue, initialCondition,
}: {
  detail: ResearchDetail
  onClose: () => void
  onContinue: (question: string) => void
  initialCondition?: string
}) {
  const [condition, setCondition] = useState(initialCondition ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [result, setResult] = useState<WhatIfResult | null>(null)

  async function run() {
    const c = condition.trim()
    if (c.length < 2) { setErr('请写下一个具体条件，至少 2 个字。'); return }
    setBusy(true); setErr(null); setResult(null)
    try {
      setResult(await whatIfApi.run(detail.research.id, c))
    } catch (e: any) {
      setErr(String(e.message || e))
    } finally { setBusy(false) }
  }

  const findEvidence = (id: number) => {
    for (const v of detail.viewpoints) {
      const e = v.evidence.find((x) => x.id === id)
      if (e) return e
    }
    return undefined
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink-0/45 sm:items-center sm:p-5"
         onClick={onClose}>
      <div className="flex max-h-[94dvh] w-full max-w-[980px] flex-col overflow-hidden border border-ink-0/30 bg-paper-0 shadow-panel"
           onClick={(e) => e.stopPropagation()}>
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-0/20 bg-paper-1 px-4 py-3.5 sm:px-6">
          <div>
            <p className="font-mono text-[11px] tracking-[0.16em] text-accent">WHAT IF / 假设挑战</p>
            <h2 className="mt-1 font-display text-[24px] font-bold text-ink-0 sm:text-[30px]">
              如果改变一个条件呢？
            </h2>
            <p className="mt-1 max-w-[680px] text-[12.5px] leading-[1.7] text-ink-3">
              不重新检索；基于当前研究已有观点与证据，推演哪些判断会变、哪些仍然成立。
            </p>
          </div>
          <button onClick={onClose} aria-label="关闭假设挑战"
                  className="flex h-10 w-10 shrink-0 items-center justify-center border border-ink-0/20 text-[20px] text-ink-2 hover:border-ink-0 hover:bg-paper-2">
            ×
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          <div className="border border-ink-0/15 bg-paper-1 p-4">
            <p className="font-mono text-[10.5px] tracking-[0.1em] text-ink-4">当前研究</p>
            <p className="mt-1.5 font-display text-[16px] font-bold leading-[1.55] text-ink-0">{detail.research.question}</p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input value={condition} onChange={(e) => setCondition(e.target.value)}
                     onKeyDown={(e) => { if (e.key === 'Enter') run() }}
                     placeholder="例如：如果每天喝咖啡超过 4 杯"
                     className="field h-10 min-h-0 flex-1 py-2 text-[13px]" />
              <button onClick={run} disabled={busy}
                      className="btn btn-ink h-10 min-h-0 shrink-0 px-4 text-[12.5px]">
                {busy ? '推演中…' : '推演影响'}
              </button>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button key={p} onClick={() => setCondition(p)}
                        className="border border-ink-0/15 px-2 py-1 font-mono text-[10px] text-ink-3 hover:border-accent/50 hover:text-accent">
                  {p}
                </button>
              ))}
            </div>
            <p className="mt-2.5 border-l-2 border-ochre/60 pl-2.5 text-[11px] leading-[1.7] text-ochre">
              这是条件推演，不是新一轮检索；没有证据编号的判断属于模型推演。
            </p>
          </div>

          {err && (
            <div className="mt-3 border-l-2 border-ochre bg-ochre-soft/40 px-3 py-2 text-[12.5px] leading-relaxed text-ochre">
              {err}
            </div>
          )}

          {busy && (
            <div className="mt-5 border border-ink-0/15 bg-paper-1 px-4 py-8 text-center">
              <span className="pulse-dot inline-block h-2 w-2 rounded-full bg-accent" />
              <p className="mt-2 font-mono text-[11px] text-ink-4">正在用已有材料推演条件变化…</p>
            </div>
          )}

          {result && (
            <div className="mt-5 space-y-4 animate-fade">
              <div className="flex flex-wrap items-center gap-2">
                <span className="border border-accent/35 bg-accent-soft/30 px-2 py-1 font-mono text-[10px] text-accent">
                  模型推演 · 未重新检索
                </span>
                <span className="font-mono text-[10px] text-ink-4">
                  {result.method === 'rule_based_fallback' ? '规则推演（模型失败）' : '基于已有材料的模型推演'}
                </span>
                <span className="font-mono text-[10px] text-ink-4">证据 {result.source_count} 条</span>
              </div>

              {result.condition_analysis && (
                <p className="border-l-2 border-accent pl-3 font-display text-[14px] leading-[1.9] text-ink-1">
                  {result.condition_analysis}
                </p>
              )}

              <div className="grid gap-px bg-ink-0/12 lg:grid-cols-2">
                <section className="bg-paper-1 p-4">
                  <p className="font-mono text-[10.5px] tracking-[0.1em] text-accent">
                    可能受影响 / {result.impacted_viewpoints.length}
                  </p>
                  <div className="mt-2 space-y-2.5">
                    {result.impacted_viewpoints.map((x) => (
                      <div key={`i-${x.viewpoint_id}`} className="border-t border-ink-0/10 pt-2.5 first:border-0 first:pt-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[9.5px] text-accent">{x.direction ?? '改变边界'}</span>
                          <span className="font-mono text-[9.5px] text-ink-4">置信 {x.confidence ?? 'low'}</span>
                        </div>
                        <p className="mt-1 text-[12px] leading-[1.65] text-ink-1">{x.claim}</p>
                        <p className="mt-1 text-[11px] leading-[1.7] text-ink-3">{x.why}</p>
                        <EvidenceIds ids={x.evidence_ids} find={findEvidence} />
                      </div>
                    ))}
                    {result.impacted_viewpoints.length === 0 && <p className="text-[11.5px] text-ink-4">没有明显受影响的观点。</p>}
                  </div>
                </section>

                <section className="bg-paper-1 p-4">
                  <p className="font-mono text-[10.5px] tracking-[0.1em] text-moss">
                    仍然适用 / {result.still_applicable.length}
                  </p>
                  <div className="mt-2 space-y-2.5">
                    {result.still_applicable.map((x) => (
                      <div key={`s-${x.viewpoint_id}`} className="border-t border-ink-0/10 pt-2.5 first:border-0 first:pt-0">
                        <p className="text-[12px] leading-[1.65] text-ink-1">{x.claim}</p>
                        <p className="mt-1 text-[11px] leading-[1.7] text-ink-3">{x.why}</p>
                        <EvidenceIds ids={x.evidence_ids} find={findEvidence} />
                      </div>
                    ))}
                    {result.still_applicable.length === 0 && <p className="text-[11.5px] text-ink-4">没有可确认仍然适用的观点。</p>}
                  </div>
                </section>
              </div>

              <section className="border border-ochre/30 bg-ochre-soft/25 p-4">
                <p className="font-mono text-[10.5px] tracking-[0.1em] text-ochre">需要重新研究 / {result.needs_research.length}</p>
                <ul className="mt-2 space-y-1">
                  {result.needs_research.map((x, i) => (
                    <li key={i} className="flex gap-2 text-[12px] leading-[1.7] text-ink-2">
                      <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-ochre" />{x}
                    </li>
                  ))}
                </ul>
              </section>

              <p className="text-[11px] leading-[1.75] text-ink-4">{result.evidence_note}</p>

              <button onClick={() => onContinue(`${detail.research.question}（条件：${result.condition}）`)}
                      className="btn btn-ink h-10 w-full text-[12.5px]">
                以此条件发起新一轮真实研究 →
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function EvidenceIds({
  ids, find,
}: { ids: number[]; find: (id: number) => ReturnType<ResearchDetail['viewpoints'][number]['evidence']['find']> }) {
  const items = ids.map(find).filter(Boolean)
  if (!items.length) return <p className="mt-1 font-mono text-[9.5px] text-ochre">无直接证据 · 模型推演</p>
  return (
    <div className="mt-1 space-y-0.5">
      {items.slice(0, 3).map((e) => e && (
        <a key={e.id} href={e.source?.url} target="_blank" rel="noreferrer"
           className="block truncate font-mono text-[9.5px] text-moss hover:underline">
          E{e.id} · {e.source?.title || e.source?.url || '来源'} ↗
        </a>
      ))}
    </div>
  )
}
