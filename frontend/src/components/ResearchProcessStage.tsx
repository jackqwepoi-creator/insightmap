import { useEffect, useMemo, useRef, useState } from 'react'
import type { ResearchDetail } from '../lib/api'
import {
  KIND_COLOR, RELATION_COLOR, STANCE_COLOR, STANCE_LABEL,
} from '../lib/constants'

const STEPS = [
  { n: '01', t: '理解问题', d: '识别关键概念、时间范围与隐含前提' },
  { n: '02', t: '拆解追问', d: '把一个模糊问题拆成可研究的子问题' },
  { n: '03', t: '真实检索', d: '调用知乎站内与全网搜索，保留原始来源' },
  { n: '04', t: '归纳观点', d: '从材料中提取主张，合并重复表述' },
  { n: '05', t: '核对证据', d: '逐条判断材料与观点的真实关系' },
  { n: '06', t: '分析分歧', d: '识别争议来自事实、前提、人群还是目标' },
]

const SLOTS = [
  { x: 17, y: 31 }, { x: 38, y: 14 }, { x: 62, y: 14 },
  { x: 83, y: 31 }, { x: 28, y: 76 }, { x: 72, y: 76 },
]
const MOBILE_SLOTS = [{ x: 26, y: 25 }, { x: 74, y: 25 }, { x: 26, y: 76 }, { x: 74, y: 76 }]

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

function useNarrow() {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640)
  useEffect(() => {
    const on = () => setNarrow(window.innerWidth < 640)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return narrow
}

/** 首页「一次研究如何发生」：六阶段真实数据驱动的可播放场景。 */
export function ResearchProcessStage({ detail }: { detail: ResearchDetail | null }) {
  const { ref, visible } = useReveal()
  const narrow = useNarrow()
  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const [stage, setStage] = useState(0)
  const [progress, setProgress] = useState(0)
  const [playing, setPlaying] = useState(!reduced)
  const [hover, setHover] = useState<number | null>(null)

  const subs = detail?.subquestions ?? []
  const sources = detail?.sources ?? []
  const vps = detail?.viewpoints ?? []
  const relations = detail?.relations ?? []
  const evidence = vps.flatMap((v) => v.evidence)
  const keywords = useMemo(
    () => Array.from(new Set(subs.flatMap((s) => s.keywords).filter(Boolean))).slice(0, 6),
    [subs],
  )
  const slots = narrow ? MOBILE_SLOTS : SLOTS
  const visibleVps = vps.slice(0, slots.length)
  useEffect(() => {
    if (!visible || !playing || reduced || !detail) return
    const t = window.setInterval(() => setProgress((p) => Math.min(100, p + 2)), 60)
    return () => window.clearInterval(t)
  }, [visible, playing, reduced, detail])

  useEffect(() => {
    if (progress < 100) return
    setStage((s) => (s + 1) % 6)
    setProgress(0)
  }, [progress])

  const selectStage = (i: number) => {
    setStage(i); setProgress(0); setPlaying(false)
  }

  const metrics = [
    `${subs.length} 个子问题`,
    `${subs.length} 个子问题`,
    `${sources.length} 条真实材料`,
    `${vps.length} 个观点`,
    `${evidence.length} 条证据`,
    `${relations.length} 条关系`,
  ]
  const shownStage = hover ?? stage
  const active = STEPS[shownStage]

  if (!detail) {
    return (
      <div ref={ref} className="mt-9 border border-ink-0/15 bg-paper-1 px-5 py-14 text-center">
        <p className="font-mono text-[11px] tracking-[0.14em] text-ink-4">LOADING REAL SAMPLE</p>
        <p className="mt-2 text-[14px] text-ink-3">正在载入一条真实研究样例，不使用占位数字。</p>
      </div>
    )
  }

  return (
    <div ref={ref} data-testid="research-process" className="mt-9 overflow-hidden border border-ink-0/15 bg-paper-1">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-0/12 px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <p className="font-mono text-[10.5px] tracking-[0.14em] text-accent">LIVE RESEARCH / 真实研究回放</p>
          <p className="mt-1 line-clamp-1 text-[13px] text-ink-2">{detail.research.question}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden font-mono text-[10.5px] text-ink-4 sm:inline">自动播放 · 数据来自真实接口</span>
          <button onClick={() => setPlaying((p) => !p)}
                  className="flex h-8 min-h-0 items-center gap-1.5 border border-ink-0/20 px-2.5 font-mono text-[10.5px] text-ink-2 hover:border-ink-0/45">
            {playing ? 'Ⅱ 暂停' : '▶ 播放'}
          </button>
          <button onClick={() => { setStage(0); setProgress(0); setPlaying(true) }}
                  className="flex h-8 min-h-0 items-center border border-ink-0/20 px-2.5 font-mono text-[10.5px] text-ink-2 hover:border-ink-0/45">
            ↺ 重播
          </button>
        </div>
      </div>

      <div className="relative h-[430px] overflow-hidden sm:h-[500px]">
        <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 48%, rgba(188,65,40,0.055), transparent 42%)' }} />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
          <circle cx="50" cy="50" r="35" fill="none" stroke="rgba(25,23,18,0.10)" strokeWidth="0.16" />
          <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(25,23,18,0.06)" strokeWidth="0.14" strokeDasharray="0.3 2.2" />
          {stage >= 1 && slots.map((s, i) => (
            <line key={`s${i}`} x1="50" y1="50" x2={s.x} y2={s.y}
                  stroke="rgba(25,23,18,0.16)" strokeWidth="0.18" strokeDasharray="0.4 1.8" />
          ))}
          {stage >= 3 && visibleVps.slice(0, 4).map((v, i) => {
            const s = slots[i]
            return (
              <line key={`ev-${v.id}`} x1={[8, 20, 80, 92][i] ?? 8} y1={[18, 84, 18, 84][i] ?? 18}
                    x2={s.x} y2={s.y} stroke={STANCE_COLOR[v.stance] ?? '#665f4f'}
                    strokeWidth="0.28" opacity="0.55" strokeDasharray="0.8 1.4" />
            )
          })}
          {stage >= 4 && visibleVps.slice(0, 4).map((v, i) => {
            const s = slots[i]
            return v.evidence.slice(0, 2).map((e, j) => (
              <line key={`e-${v.id}-${e.id}`} x1={s.x} y1={s.y}
                    x2={[10, 90, 14, 86][i] ?? 10} y2={[12 + j * 5, 78 - j * 5, 82, 16][i] ?? 12}
                    stroke={RELATION_COLOR[e.relation] ?? '#665f4f'} strokeWidth="0.28"
                    opacity="0.7" strokeDasharray="0.7 1.2" />
            ))
          })}
          {stage >= 5 && relations.slice(0, 8).map((r) => {
            const a = visibleVps.findIndex((v) => v.id === r.from_vp)
            const b = visibleVps.findIndex((v) => v.id === r.to_vp)
            if (a < 0 || b < 0) return null
            return (
              <line key={`r-${r.id}`} x1={slots[a].x} y1={slots[a].y} x2={slots[b].x} y2={slots[b].y}
                    stroke={KIND_COLOR[r.kind] ?? '#665f4f'} strokeWidth="0.32"
                    opacity="0.72" strokeDasharray="1.1 1.1" />
            )
          })}
        </svg>

        {/* 中心问题 */}
        <div className="absolute left-1/2 top-1/2 w-[240px] -translate-x-1/2 -translate-y-1/2 text-center sm:w-[300px]">
          <div className="relative mx-auto flex h-24 w-24 items-center justify-center rounded-full border border-ink-0/20 bg-paper-1 sm:h-28 sm:w-28">
            <span className="absolute inset-0 rounded-full border border-accent/20 animate-ring-pulse" />
            <span className="font-mono text-[9px] tracking-[0.12em] text-accent">QUESTION</span>
            <span className="absolute bottom-5 font-display text-[26px] font-bold text-ink-1 sm:text-[30px]">?</span>
          </div>
          <p className="mx-auto mt-3 line-clamp-2 max-w-[280px] font-display text-[15px] font-bold leading-[1.55] text-ink-0">
            {detail.research.question}
          </p>
          <p className="mt-1 font-mono text-[10px] text-ink-4">{active.n} / 06 · {active.t}</p>
        </div>

        {/* 阶段一：关键词 */}
        {stage === 0 && (
          <div className="absolute inset-0">
            {keywords.slice(0, narrow ? 4 : 6).map((k, i) => {
              const angle = (narrow ? 45 + i * 90 : -90 + i * 60) * Math.PI / 180
              return (
                <span key={k} className="animate-grow-node absolute border border-accent/30 bg-paper-0 px-2 py-1 font-mono text-[10.5px] text-accent"
                      style={{
                        left: `${50 + Math.cos(angle) * 34}%`, top: `${48 + Math.sin(angle) * 29}%`,
                        transform: 'translate(-50%,-50%)', animationDelay: `${i * 110}ms`,
                      }}>
                  {k}
                </span>
              )
            })}
          </div>
        )}

        {/* 阶段二：子问题节点 */}
        {stage === 1 && (
          <div className="absolute inset-0">
            {subs.slice(0, slots.length).map((s, i) => (
              <div key={s.id} className="animate-grow-node absolute w-[150px] border border-ink-0/20 bg-paper-0 p-2.5 shadow-sm sm:w-[178px]"
                   style={{ left: `${slots[i].x}%`, top: `${slots[i].y}%`, transform: 'translate(-50%,-50%)', animationDelay: `${i * 90}ms` }}>
                <p className="font-mono text-[9px] text-accent">SUBQ {String(i + 1).padStart(2, '0')}</p>
                <p className="mt-1 line-clamp-3 text-[11px] leading-[1.55] text-ink-2">{s.text}</p>
              </div>
            ))}
          </div>
        )}

        {/* 阶段三：真实来源 */}
        {stage === 2 && (
          <div className="absolute inset-x-4 bottom-4 flex flex-wrap items-end gap-1.5 sm:inset-x-8">
            {sources.slice(0, 9).map((s, i) => (
              <span key={`${s.url}-${i}`} className="animate-grow-node max-w-[180px] truncate border border-ink-0/12 bg-paper-1/95 px-2 py-1.5 font-mono text-[10px] text-ink-3"
                    style={{ animationDelay: `${i * 55}ms` }}>
                {s.platform === 'zhihu' ? '知乎' : '全网'} · {(s.title || '无标题').slice(0, 18)}
              </span>
            ))}
            <span className="ml-auto font-mono text-[11px] text-moss">共 {sources.length} 条真实材料</span>
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <span key={`dot-${i}`} className="animate-converge absolute h-1 w-1 rounded-full bg-accent"
                    style={{
                      left: `${10 + (i % 4) * 26}%`, top: `${18 + Math.floor(i / 4) * 62}%`,
                      ['--tx' as string]: `${(50 - (10 + (i % 4) * 26)) * 4}px`,
                      ['--ty' as string]: `${(50 - (18 + Math.floor(i / 4) * 62)) * 4}px`,
                      animationDelay: `${i * 180}ms`,
                    }} />
            ))}
          </div>
        )}

        {/* 阶段四/五/六：观点节点 */}
        {stage >= 3 && (
          <div className="absolute inset-0">
            {visibleVps.map((v, i) => {
              const color = STANCE_COLOR[v.stance] ?? '#665f4f'
              return (
                <div key={v.id} className="animate-grow-node absolute w-[148px] border bg-paper-0 p-2.5 shadow-sm sm:w-[172px]"
                     style={{
                       left: `${slots[i].x}%`, top: `${slots[i].y}%`, transform: 'translate(-50%,-50%)',
                       borderColor: `${color}66`, animationDelay: `${i * 80}ms`,
                       boxShadow: stage >= 4 ? `0 0 0 1px ${color}18` : undefined,
                     }}>
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[9px]" style={{ color }}>V{String(v.idx + 1).padStart(2, '0')}</span>
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
                  </div>
                  <p className="mt-1 line-clamp-3 text-[10.5px] leading-[1.5] text-ink-2">{v.claim}</p>
                  <p className="mt-1 font-mono text-[9px] text-ink-4">{STANCE_LABEL[v.stance] ?? v.stance} · {v.evidence.length} 证据</p>
                </div>
              )
            })}
          </div>
        )}

        {/* 当前阶段说明 + 指标 */}
        <div className="absolute inset-x-4 top-3 flex items-start justify-between gap-3 sm:inset-x-6 sm:top-4">
          <div>
            <p className="font-mono text-[10px] tracking-[0.12em] text-ink-4">STAGE {active.n} / 06</p>
            <p className="mt-1 font-display text-[18px] font-bold text-ink-0">{active.t}</p>
            <p className="mt-1 max-w-[250px] text-[11.5px] leading-[1.65] text-ink-3">{active.d}</p>
          </div>
          <span className="border border-ink-0/12 bg-paper-1/90 px-2 py-1 font-mono text-[10px] text-moss">{metrics[stage]}</span>
        </div>

        <div className="absolute inset-x-0 top-0 h-[2px] bg-ink-0/10">
          <div className="h-full bg-accent transition-[width] duration-75" style={{ width: `${progress}%` }} />
        </div>
      </div>

      {/* 阶段控制 */}
      <div className="grid grid-cols-3 border-t border-ink-0/12 sm:grid-cols-6">
        {STEPS.map((s, i) => (
          <button key={s.n}
                  onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
                  onClick={() => selectStage(i)}
                  className={`group relative min-h-[58px] border-r border-ink-0/10 px-2 py-2 text-left last:border-r-0 ${
                    i === stage ? 'bg-paper-0' : 'bg-paper-1/60 hover:bg-paper-0'}`}>
            <span className={`font-mono text-[9.5px] ${i === stage ? 'text-accent' : 'text-ink-4'}`}>{s.n}</span>
            <span className={`mt-0.5 block text-[11px] leading-tight ${i === stage ? 'font-medium text-ink-0' : 'text-ink-3'}`}>{s.t}</span>
            {i === stage && <span className="absolute inset-x-2 bottom-0 h-[2px] bg-accent" style={{ width: `${progress}%` }} />}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-0/12 px-4 py-2.5 text-[10.5px] leading-[1.6] text-ink-4">
        <span>悬停/点击阶段查看说明；数字来自真实研究 {detail.research.id.slice(0, 8)}。</span>
        <a href={`/r/${detail.research.id}`} className="font-mono text-[10.5px] text-accent hover:underline">打开真实研究 ↗</a>
      </div>
    </div>
  )
}
