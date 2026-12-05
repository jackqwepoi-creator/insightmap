import { useEffect, useState } from 'react'
import { exploreApi, type ExploreAction, type ExploreResult } from '../lib/api'
import { RELATION_LABEL, RELATION_COLOR, STANCE_LABEL, STANCE_COLOR } from '../lib/constants'

/** 继续探索：围绕单个观点追问，结果增量追加，不会重置原研究。 */
export function ExplorePanel({
  rid, viewpointId, onUpdated,
}: {
  rid: string
  viewpointId: number
  onUpdated: () => void
}) {
  const [actions, setActions] = useState<ExploreAction[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [result, setResult] = useState<ExploreResult | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    exploreApi.actions().then((r) => setActions(r.actions)).catch(() => {})
  }, [])

  // 切换观点时清空上一次的探索结果，避免张冠李戴
  useEffect(() => { setResult(null); setErr(null) }, [viewpointId])

  async function run(action: string) {
    setBusy(action); setErr(null); setResult(null)
    try {
      const r = await exploreApi.run(rid, viewpointId, action)
      setResult(r)
      onUpdated()        // 通知父组件重新拉取数据，刷新证据与地图
    } catch (e: any) {
      setErr(String(e.message || e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="border-t border-ink-0/15 px-5 pb-5 pt-4">
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="font-display text-[17px] font-bold text-ink-0">继续探索这个观点</h4>
        <span className="font-mono text-[11px] tracking-[0.1em] text-ink-4">REAL SEARCH</span>
      </div>
      <p className="mt-1 text-[12.5px] leading-relaxed text-ink-3">
        结果会追加到当前研究，不会覆盖已有的观点与报告。
      </p>

      <div className="mt-3 grid grid-cols-2 gap-px border border-ink-0/12 bg-ink-0/12">
        {actions.map((a) => (
          <button
            key={a.key}
            onClick={() => run(a.key)}
            disabled={busy !== null}
            className="group flex items-center justify-between gap-2 bg-paper-1 min-h-[44px] px-3 py-2.5 text-left
                       text-[12.5px] leading-snug text-ink-2 transition-colors
                       hover:bg-paper-0 hover:text-ink-0 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>{busy === a.key ? '检索中…' : a.label}</span>
            <span className="text-[11.5px] text-ink-4 transition-transform group-hover:translate-x-0.5">→</span>
          </button>
        ))}
        {actions.length === 0 && (
          <p className="col-span-2 bg-paper-1 px-3 py-2 text-[12.5px] text-ink-4">正在读取可用的探索方向…</p>
        )}
      </div>

      {busy && (
        <div className="mt-3 border border-ink-0/12 bg-paper-0/50 p-3">
          <p className="font-mono text-[11.5px] tracking-[0.1em] text-accent">
            正在真实检索 · 通常需要半分钟到一分钟
          </p>
          <div className="mt-2 h-px w-full overflow-hidden bg-ink-0/10">
            <div className="h-full w-1/3 animate-[shimmer_1.6s_ease-in-out_infinite] bg-accent/60"
                 style={{ backgroundImage: 'linear-gradient(90deg, transparent, rgba(188,65,40,.7), transparent)', backgroundSize: '180% 100%' }} />
          </div>
        </div>
      )}

      {err && (
        <div className="mt-3 border-l-2 border-accent bg-accent-soft/50 px-3 py-2 text-[12.5px] leading-relaxed text-accent-deep">
          {err}
        </div>
      )}

      {result && (
        <div className="mt-4 space-y-3.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-ink-0/10 pb-2 font-mono text-[11px] text-ink-3">
            <span className="text-accent">{result.action_label}</span>
            <span>新材料 {result.new_source_count}</span>
            {typeof result.evidence_added === 'number' && <span>新增证据 {result.evidence_added}</span>}
          </div>

          {result.keywords?.length > 0 && (
            <p className="font-mono text-[11px] leading-relaxed text-ink-4">
              检索词：{result.keywords.join(' / ')}
            </p>
          )}

          {result.answer && (
            <p className="border-l-2 border-ink-0/20 pl-3 text-[13px] leading-[1.85] text-ink-2">
              {result.answer}
            </p>
          )}

          {result.findings.length > 0 && (
            <div className="space-y-2.5">
              {result.findings.map((f, i) => {
                const c = RELATION_COLOR[f.relation] ?? '#746e5e'
                return (
                  <div key={i} className="border-t border-ink-0/10 pt-2.5 first:border-0 first:pt-0">
                    <div className="flex items-start gap-2">
                      <span className="mt-[3px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: c }} />
                      <div className="min-w-0 flex-1">
                        <span className="font-mono text-[11px] tracking-[0.04em]" style={{ color: c }}>
                          {RELATION_LABEL[f.relation] ?? f.relation}
                        </span>
                        <p className="mt-0.5 text-[12.5px] leading-[1.65] text-ink-1">{f.point}</p>
                      </div>
                    </div>
                    {f.quote && (
                      <blockquote className="quote-mark mt-1.5 ml-3.5 py-0.5 pl-2.5 text-[12.5px] leading-[1.8] text-ink-3">
                        {f.quote}
                      </blockquote>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {result.new_viewpoints.length > 0 && (
            <div>
              <h5 className="font-mono text-[11px] tracking-[0.1em] text-ink-4">材料中出现的新主张</h5>
              <p className="mt-1 text-[12px] leading-relaxed text-ink-4">
                以下主张来自新检索到的材料，已并入观点地图；与已有观点重复的只补充来源。
              </p>
              <div className="mt-2 space-y-1.5">
                {result.new_viewpoints.map((v, i) => {
                  const c = STANCE_COLOR[v.stance ?? ''] ?? '#746e5e'
                  return (
                    <div key={i} className="flex items-start gap-2">
                      {v.stance && (
                        <span className="mt-[3px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: c }} />
                      )}
                      <p className="text-[12.5px] leading-relaxed text-ink-2">
                        {v.stance && (
                          <span className="mr-1 font-mono text-[11px]" style={{ color: c }}>
                            {STANCE_LABEL[v.stance] ?? v.stance}
                          </span>
                        )}
                        {v.claim}
                      </p>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {result.findings.length === 0 && (
            <div className="border border-dashed border-ochre/50 bg-ochre-soft/30 p-3 text-[12.5px] leading-relaxed text-ochre">
              本次没有得到能回应该方向的新发现。系统不会用模型推测补齐结果。
            </div>
          )}

          {result.note && (
            <p className="text-[12px] leading-relaxed text-ink-4">说明：{result.note}</p>
          )}

          {!!result.search_errors?.length && (
            <p className="font-mono text-[11px] text-ink-4">
              部分检索未成功：{result.search_errors.length} 次
            </p>
          )}
        </div>
      )}
    </section>
  )
}
