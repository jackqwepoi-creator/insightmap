import { useState } from 'react'
import { reverseApi, type ReverseResult } from '../lib/api'

/**
 * 反向探索：让用户主动质疑自己相信的观点。
 *
 * 定位 —— 与普通探索互补：普通探索围绕「系统归纳出的观点」深入，
 * 反向探索围绕「用户自己的主张」找盲区。
 * 这是产品最有价值的自我纠错机制，帮助避免确认偏差。
 */
export function ReverseExplorer({ rid, onUpdated }: { rid: string; onUpdated?: () => void }) {
  const [claim, setClaim] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ReverseResult | null>(null)
  const [err, setErr] = useState<string | null>(null)

  async function run() {
    const text = claim.trim()
    if (text.length < 4) { setErr('请写下你相信的看法，至少 4 个字。'); return }
    setBusy(true); setErr(null); setResult(null)
    try {
      const r = await reverseApi.run(rid, text)
      setResult(r)
      if ((r.new_viewpoint_count ?? 0) > 0) onUpdated?.()
    } catch (e: any) {
      setErr(String(e.message || e))
    } finally { setBusy(false) }
  }

  return (
    <section className="border-t border-ink-0/15 bg-paper-0/40 px-5 pb-5 pt-4">
      <div className="flex items-start gap-3">
        <span className="mt-[3px] h-2.5 w-[3px] shrink-0 bg-accent" />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h4 className="font-display text-[17px] font-bold text-ink-0">
              找出你相信的观点忽略了什么
            </h4>
            <span className="font-mono text-[11px] tracking-[0.1em] text-accent">REVERSE</span>
          </div>
          <p className="mt-1 text-[12.5px] leading-[1.8] text-ink-3">
            写下你已经相信的看法，系统会主动寻找反例、反方材料、未检验的假设与认知偏差 ——
            而不是继续帮你确认它。
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          value={claim}
          onChange={(e) => setClaim(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') run() }}
          placeholder="例如：先就业再读在职研究生，比直接考研更划算"
          className="field h-9 min-h-0 flex-1 py-2 text-[12.5px]"
        />
        <button onClick={run} disabled={busy}
                className="btn btn-ink h-9 min-h-0 shrink-0 px-3.5 text-[12.5px]">
          {busy ? '检索中…' : '帮我找盲区'}
        </button>
      </div>

      {err && (
        <div className="mt-3 border-l-2 border-ochre bg-ochre-soft/40 px-3 py-2 text-[12.5px] leading-relaxed text-ochre">
          {err}
        </div>
      )}

      {result && !result.analysis && (
        <div className="mt-3 border border-ink-0/15 bg-paper-1 px-3 py-2 text-[12.5px] leading-relaxed text-ink-3">
          {result.note || '本次没有生成可用的分析。'}
        </div>
      )}

      {result?.analysis && (
        <div className="mt-4 space-y-4">
          {result.new_source_count > 0 && (
            <p className="font-mono text-[11px] text-ink-4">
              新增材料 {result.new_source_count} 条
              {typeof result.evidence_added === 'number' && result.evidence_added > 0
                ? `，其中 ${result.evidence_added} 条已作为反对证据并入观点地图` : ''}
              {typeof result.new_viewpoint_count === 'number' && result.new_viewpoint_count > 0
                ? `；${result.new_viewpoint_count} 条反例已作为新观点加入地图` : ''}
            </p>
          )}

          <p className="border-l-2 border-ink-0/25 pl-3 font-display text-[14.5px] leading-[1.9] text-ink-1">
            {result.analysis}
          </p>

          {result.balanced_note && (
            <div className="border border-moss/30 bg-moss-soft/30 p-3">
              <div className="font-mono text-[11px] tracking-[0.08em] text-moss">
                但你的观点仍然成立的情况
              </div>
              <p className="mt-1.5 text-[12.5px] leading-[1.8] text-ink-2">{result.balanced_note}</p>
            </div>
          )}

          {!!result.counter.length && (
            <div>
              <h5 className="font-mono text-[11px] tracking-[0.1em] text-accent">检索到的反方材料</h5>
              <div className="mt-2 space-y-2.5">
                {result.counter.map((c, i) => (
                  <div key={i} className="border-t border-ink-0/10 pt-2.5 first:border-0 first:pt-0">
                    <p className="text-[12.5px] leading-relaxed text-ink-2">{c.point}</p>
                    {c.quote && (
                      <blockquote className="quote-mark mt-1.5 py-0.5 pl-2.5 text-[12px] leading-[1.8] text-ink-3">
                        {c.quote}
                      </blockquote>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {!!result.premises.length && (
            <div>
              <h5 className="font-mono text-[11px] tracking-[0.1em] text-ink-4">
                依赖但没有检验的假设
              </h5>
              <ul className="mt-1.5 space-y-1">
                {result.premises.map((p, i) => (
                  <li key={i} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-3">
                    <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-ink-4" />{p}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!!result.biases.length && (
            <div>
              <h5 className="font-mono text-[11px] tracking-[0.1em] text-ochre">可能存在的认知偏差</h5>
              <div className="mt-1.5 space-y-1.5">
                {result.biases.map((b, i) => (
                  <div key={i} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-3">
                    <span className="chip mt-0.5 shrink-0 bg-ochre-soft text-ochre">{b.type}</span>
                    <span>{b.explanation}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!!result.blindspots.length && (
            <div>
              <h5 className="font-mono text-[11px] tracking-[0.1em] text-indigo">被忽略的角度</h5>
              <ul className="mt-1.5 space-y-1">
                {result.blindspots.map((b, i) => (
                  <li key={i} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-3">
                    <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-indigo" />{b}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="border-t border-ink-0/10 pt-2.5 text-[11.5px] leading-[1.8] text-ink-4">
            反向探索默认立场是「你的观点可能有盲区」，这正是为了对抗只找支持证据的倾向。
            如果反方材料确实站不住脚，请以原文为准，不要为了质疑而质疑。
          </p>
        </div>
      )}
    </section>
  )
}
