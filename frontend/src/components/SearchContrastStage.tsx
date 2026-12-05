import { useEffect, useRef, useState } from 'react'
import type { ResearchDetail } from '../lib/api'
import {
  RELATION_COLOR, RELATION_LABEL, STANCE_COLOR, STANCE_LABEL,
} from '../lib/constants'

const REL_ORDER = ['direct_support', 'partial_support', 'refute', 'irrelevant', 'unknown']
const SLOTS = [{ x: 24, y: 28 }, { x: 76, y: 28 }, { x: 24, y: 76 }, { x: 76, y: 76 }]

function useReveal() {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setVisible(true) }, { threshold: 0.08, rootMargin: '0px 0px -8% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return { ref, visible }
}

/** 普通搜索收束为一个答案；知见地图生长为一张可核验的观点网络。 */
export function SearchContrastStage({ detail }: { detail: ResearchDetail | null }) {
  const { ref, visible } = useReveal()
  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const [progress, setProgress] = useState(reduced ? 100 : 0)
  const [playing, setPlaying] = useState(!reduced)

  const vps = detail?.viewpoints.slice(0, 4) ?? []
  const evidence = detail?.viewpoints.flatMap((v) => v.evidence) ?? []
  const relationCounts: Record<string, number> = {}
  for (const e of evidence) relationCounts[e.relation] = (relationCounts[e.relation] ?? 0) + 1

  useEffect(() => {
    if (!visible || !playing || reduced) return
    const t = window.setInterval(() => setProgress((p) => Math.min(100, p + 0.8)), 60)
    return () => window.clearInterval(t)
  }, [visible, playing, reduced])

  useEffect(() => {
    if (progress < 100 || !playing || reduced) return
    const t = window.setTimeout(() => setProgress(0), 2600)
    return () => window.clearTimeout(t)
  }, [progress, playing, reduced])

  const p = progress / 100
  const rightIn = Math.max(0, Math.min(1, (p - 0.15) / 0.55))
  const final = progress >= 82

  return (
    <div ref={ref} data-testid="search-contrast" className="mt-9 border border-ink-0/15 bg-paper-1">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-0/12 px-4 py-3 sm:px-5">
        <div>
          <p className="font-mono text-[10.5px] tracking-[0.14em] text-accent">SAME QUESTION / TWO PATHS</p>
          <p className="mt-1 text-[13px] text-ink-2">同一条真实问题，两种知识路径。</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setPlaying((x) => !x)}
                  className="h-8 border border-ink-0/20 px-2.5 font-mono text-[10.5px] text-ink-2 hover:border-ink-0/45">
            {playing ? 'Ⅱ 暂停' : '▶ 播放'}
          </button>
          <button onClick={() => { setProgress(0); setPlaying(true) }}
                  className="h-8 border border-ink-0/20 px-2.5 font-mono text-[10.5px] text-ink-2 hover:border-ink-0/45">
            ↺ 重播
          </button>
        </div>
      </div>

      <div className="grid gap-px bg-ink-0/12 lg:grid-cols-2">
        {/* 左：普通搜索，收束 */}
        <div className="relative h-[390px] overflow-hidden bg-paper-0 sm:h-[440px]">
          <div className="absolute inset-x-4 top-4 flex items-center justify-between">
            <span className="font-mono text-[10.5px] tracking-[0.1em] text-ink-4">ORDINARY AI SEARCH</span>
            <span className="font-mono text-[10px] text-ink-4">收束为 1</span>
          </div>
          <div className="absolute left-1/2 top-[22%] w-[240px] -translate-x-1/2 text-center">
            <p className="font-display text-[16px] font-bold leading-[1.6] text-ink-1">{detail?.research.question ?? '你的问题'}</p>
          </div>

          {[0, 1, 2].map((i) => {
            const dx = [ -90, 0, 90 ][i] * (1 - p)
            const dy = [ 40, -30, 40 ][i] * (1 - p)
            return (
              <div key={i} className="absolute left-1/2 top-[55%] w-[180px] -translate-x-1/2 -translate-y-1/2 border border-ink-0/12 bg-paper-1/70 px-3 py-2 text-center"
                   style={{ transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${1 - p * 0.12})`, opacity: p < 0.82 ? 0.42 : 0 }}>
                <p className="font-mono text-[9px] text-ink-4">ANSWER DRAFT</p>
                <p className="mt-1 text-[10.5px] leading-[1.6] text-ink-3">综合各方说法，给出一个结论</p>
              </div>
            )
          })}

          <div className="absolute left-1/2 top-[57%] w-[260px] -translate-x-1/2 -translate-y-1/2 border border-ink-0/25 bg-paper-1 p-4 text-center shadow-sm transition-all duration-700"
               style={{ opacity: final ? 1 : 0, transform: `translate(-50%, -50%) scale(${final ? 1 : 0.92})` }}>
            <span className="font-mono text-[9.5px] tracking-[0.12em] text-ink-4">ONE ANSWER</span>
            <p className="mt-2 font-display text-[20px] font-bold text-ink-0">一个综合答案</p>
            <p className="mt-2 text-[11.5px] leading-[1.7] text-ink-3">把分歧收束成一句话；过程不可见。</p>
            <div className="mx-auto mt-3 h-px w-20 bg-accent" />
          </div>

          <div className="absolute inset-x-5 bottom-5">
            <div className="h-[2px] bg-ink-0/10"><div className="h-full bg-accent transition-[width] duration-100" style={{ width: `${progress}%` }} /></div>
            <div className="mt-2 flex justify-between font-mono text-[9.5px] text-ink-4"><span>问题</span><span>一个答案</span></div>
          </div>
        </div>

        {/* 右：知见地图，生长 */}
        <div className="relative h-[390px] overflow-hidden bg-paper-0 sm:h-[440px]">
          <div className="absolute inset-x-4 top-4 flex items-center justify-between">
            <span className="font-mono text-[10.5px] tracking-[0.1em] text-accent">INSIGHTMAP</span>
            <span className="font-mono text-[10px] text-ink-4">展开为一张图</span>
          </div>

          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
            <circle cx="50" cy="49" r="34" fill="none" stroke="rgba(25,23,18,0.10)" strokeWidth="0.16" />
            {vps.map((v, i) => (
              <line key={`l-${v.id}`} x1="50" y1="49" x2={SLOTS[i].x} y2={SLOTS[i].y}
                    stroke="rgba(25,23,18,0.22)" strokeWidth="0.2" opacity={rightIn} />
            ))}
            {vps.map((v, i) => v.evidence.slice(0, 2).map((e, j) => (
              <line key={`e-${v.id}-${e.id}`} x1={SLOTS[i].x} y1={SLOTS[i].y}
                    x2={[8, 92, 12, 88][i]} y2={[14 + j * 5, 80 - j * 5, 84, 20][i]}
                    stroke={RELATION_COLOR[e.relation] ?? '#665f4f'} strokeWidth="0.32"
                    opacity={final ? 0.8 : 0} strokeDasharray="0.8 1.1" />
            )))}
            {detail?.relations.slice(0, 6).map((r) => {
              const a = vps.findIndex((v) => v.id === r.from_vp)
              const b = vps.findIndex((v) => v.id === r.to_vp)
              if (a < 0 || b < 0) return null
              return <line key={`r-${r.id}`} x1={SLOTS[a].x} y1={SLOTS[a].y} x2={SLOTS[b].x} y2={SLOTS[b].y}
                           stroke="#a2402c" strokeWidth="0.28" opacity={final ? 0.55 : 0} strokeDasharray="1 1.2" />
            })}
          </svg>

          <div className="absolute left-1/2 top-[48%] w-[210px] -translate-x-1/2 -translate-y-1/2 text-center">
            <p className="line-clamp-2 font-display text-[13px] font-bold leading-[1.55] text-ink-1">{detail?.research.question}</p>
            <p className="mt-1 font-mono text-[9px] text-ink-4">{detail?.sources.length ?? 0} 材料 · {detail?.viewpoints.length ?? 0} 观点</p>
          </div>

          {vps.map((v, i) => {
            const color = STANCE_COLOR[v.stance] ?? '#665f4f'
            return (
              <div key={v.id} className="absolute w-[140px] border bg-paper-1 p-2 transition-all duration-700 sm:w-[168px]"
                   style={{
                     left: `${SLOTS[i].x}%`, top: `${SLOTS[i].y}%`,
                     borderColor: `${color}66`,
                     opacity: rightIn, transform: `translate(-50%,-50%) scale(${0.8 + rightIn * 0.2})`,
                   }}>
                <p className="font-mono text-[8.5px]" style={{ color }}>V{String(v.idx + 1).padStart(2, '0')} · {STANCE_LABEL[v.stance]}</p>
                <p className="mt-1 line-clamp-2 text-[10px] leading-[1.5] text-ink-2">{v.claim}</p>
              </div>
            )
          })}

          <div className="absolute inset-x-4 bottom-4">
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {REL_ORDER.map((k) => (
                <span key={k} className="flex items-center gap-1 font-mono text-[8.5px] text-ink-4">
                  <span className="h-[2px] w-3" style={{ background: RELATION_COLOR[k] }} />
                  {RELATION_LABEL[k]} {relationCounts[k] ?? 0}
                </span>
              ))}
            </div>
            <div className="mt-2 h-[2px] bg-ink-0/10"><div className="h-full bg-moss transition-[width] duration-100" style={{ width: `${progress}%` }} /></div>
          </div>
        </div>
      </div>

      <div className="border-t border-ink-0/12 px-4 py-2.5 text-[10.5px] leading-[1.7] text-ink-4 sm:px-5">
        左侧是“把问题收束成一个答案”的示意；右侧节点、材料数、证据关系来自真实研究 {detail?.research.id.slice(0, 8) ?? '样例'}。
      </div>
    </div>
  )
}
