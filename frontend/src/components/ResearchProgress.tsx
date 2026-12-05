import { useEffect, useMemo, useRef, useState } from 'react'
import type { ResearchDetail, ResearchStatus } from '../lib/api'
import {
  KIND_COLOR, RELATION_COLOR, STANCE_COLOR, STANCE_LABEL,
} from '../lib/constants'

/** 六个阶段。数字与内容都来自后端已落库数据，never 预填。 */
const STAGES = [
  { n: '01', key: 'question', title: '问题进入', desc: '真实问题落在星图中心，关键词围绕它浮现' },
  { n: '02', key: 'split', title: '问题裂变', desc: '拆解后的子问题向外展开成轨道节点' },
  { n: '03', key: 'sources', title: '资料汇聚', desc: '知乎与全网来源沿轨道汇入研究空间' },
  { n: '04', key: 'viewpoints', title: '观点形成', desc: '不同立场从材料中聚合为观点星群' },
  { n: '05', key: 'evidence', title: '证据连接', desc: '支持、反驳、部分支持等证据关系逐条建立' },
  { n: '06', key: 'network', title: '分歧网络', desc: '观点之间的关系展开为完整知识星图' },
]

const SLOTS = [
  { x: 16, y: 31 }, { x: 38, y: 15 }, { x: 62, y: 15 },
  { x: 84, y: 31 }, { x: 28, y: 76 }, { x: 72, y: 76 },
]
const MOBILE_SLOTS = [{ x: 25, y: 24 }, { x: 75, y: 24 }, { x: 25, y: 76 }, { x: 75, y: 76 }]

function useNarrow() {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640)
  useEffect(() => {
    const on = () => setNarrow(window.innerWidth < 640)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return narrow
}

/**
 * 动态知识宇宙：真实研究状态驱动六阶段演化。
 * 已完成阶段由 detail/st 中的真实计数推导，动画只播放已经发生的事情。
 */
export function ResearchProgress({
  st, detail, replay = false, onFinish,
}: {
  st: ResearchStatus
  detail?: ResearchDetail | null
  replay?: boolean
  onFinish?: () => void
}) {
  const narrow = useNarrow()
  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const [sec, setSec] = useState(0)
  const [cursor, setCursor] = useState(0)
  const [progress, setProgress] = useState(0)
  const [playing, setPlaying] = useState(!reduced)
  const [follow, setFollow] = useState(true)
  const finishedRef = useRef(false)

  const subs = detail?.subquestions ?? []
  const sources = detail?.sources ?? []
  const vps = detail?.viewpoints ?? []
  const relations = detail?.relations ?? []
  const evidence = vps.flatMap((v) => v.evidence)
  const keywords = useMemo(
    () => Array.from(new Set(subs.flatMap((s) => s.keywords).filter(Boolean))).slice(0, 6),
    [subs],
  )

  const achieved = useMemo(() => {
    let i = 0
    if (subs.length || st.subquestion_count > 0) i = 1
    if (sources.length || st.source_count > 0) i = 2
    if (vps.length || st.viewpoint_count > 0) i = 3
    if (evidence.length) i = 4
    if (relations.length) i = 5
    return i
  }, [subs.length, sources.length, vps.length, evidence.length, relations.length,
      st.subquestion_count, st.source_count, st.viewpoint_count])

  useEffect(() => {
    const t = window.setInterval(() => setSec((s) => s + 1), 1000)
    return () => window.clearInterval(t)
  }, [])

  // 新真实数据落库后，从上一个阶段继续向前演化，不跳到最终结果。
  useEffect(() => {
    if (follow && achieved > cursor) { setPlaying(true); setProgress(0) }
  }, [achieved, follow, cursor])

  useEffect(() => {
    if (!playing || reduced || cursor >= achieved) return
    const t = window.setInterval(() => setProgress((p) => Math.min(100, p + 2.5)), 60)
    return () => window.clearInterval(t)
  }, [playing, reduced, cursor, achieved])

  useEffect(() => {
    if (progress < 100) return
    setCursor((c) => Math.min(achieved, c + 1))
    setProgress(0)
  }, [progress, achieved])

  useEffect(() => {
    if (playing && cursor >= achieved && progress === 0) setPlaying(false)
  }, [playing, cursor, achieved, progress])

  const metrics = [
    `${subs.length || st.subquestion_count} 个子问题`,
    `${sources.length || st.source_count} 条真实材料`,
    `${vps.length || st.viewpoint_count} 个观点`,
    `${evidence.length} 条证据`,
    `${relations.length} 条关系`,
    '真实地图',
  ]
  const slots = narrow ? MOBILE_SLOTS : SLOTS
  const visibleVps = vps.slice(0, slots.length)
  const mm = String(Math.floor(sec / 60)).padStart(2, '0')
  const ss = String(sec % 60).padStart(2, '0')
  const active = STAGES[cursor]

  function manual(i: number) {
    setFollow(false); setPlaying(false); setCursor(i); setProgress(0)
  }
  function replayUniverse() {
    setCursor(0); setProgress(0); setPlaying(true); setFollow(false)
  }

  useEffect(() => {
    if (!replay || !onFinish || finishedRef.current) return
    if (cursor < achieved || playing) return
    finishedRef.current = true
    const t = window.setTimeout(onFinish, 1600)
    return () => window.clearTimeout(t)
  }, [replay, onFinish, cursor, achieved, playing])

  const opacity = (idx: number) => cursor >= idx ? (cursor === idx ? 1 : 0.38) : 0

  return (
    <div className="mx-auto flex min-h-[calc(100vh-64px)] w-full max-w-[1280px] flex-col px-4 py-6 sm:px-8 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink-0/20 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5">
              <span className="pulse-dot absolute inset-0 rounded-full bg-accent" />
              <span className="h-2.5 w-2.5 rounded-full bg-accent" />
            </span>
            <span className="font-mono text-[11px] tracking-[0.16em] text-accent">KNOWLEDGE UNIVERSE / 动态知识宇宙</span>
            {replay && (
              <span className="border border-ochre/40 px-2 py-0.5 font-mono text-[9.5px] text-ochre">
                真实研究回放 · 非实时检索
              </span>
            )}
          </div>
          <h1 className="display mt-2.5 text-[28px] text-ink-0 sm:text-[36px]">正在把问题展开成一张图</h1>
          <p className="mt-2 max-w-[680px] text-[13px] leading-[1.8] text-ink-3">
            {st.stage_note || '阶段与数字全部来自后端真实状态；动画只播放已经发生的事。'}
          </p>
        </div>
        <div className="text-right">
          <p className="font-mono text-[10.5px] tracking-[0.1em] text-ink-4">本页已等待</p>
          <p className="mt-1 font-mono text-[26px] tabular-nums text-ink-1">{mm}:{ss}</p>
        </div>
      </div>

      <div className="mt-5 overflow-hidden border border-ink-0/15 bg-paper-1">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-0/12 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10.5px] tracking-[0.12em] text-accent">STAGE {active.n} / 06</span>
            <span className="font-display text-[15px] font-bold text-ink-0">{active.title}</span>
            <span className="font-mono text-[10px] text-moss">{metrics[cursor]}</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setPlaying((p) => !p)}
                    className="h-8 border border-ink-0/20 px-2.5 font-mono text-[10px] text-ink-2 hover:border-ink-0/45">
              {playing ? 'Ⅱ 暂停' : '▶ 继续'}
            </button>
            <button onClick={replayUniverse}
                    className="h-8 border border-ink-0/20 px-2.5 font-mono text-[10px] text-ink-2 hover:border-ink-0/45">
              ↺ 重播
            </button>
          </div>
        </div>

        <div className="relative h-[460px] overflow-hidden sm:h-[560px]">
          <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 48%, rgba(188,65,40,0.075), transparent 46%)' }} />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
            <circle cx="50" cy="48" r="29" fill="none" stroke="rgba(25,23,18,0.10)" strokeWidth="0.15" />
            <circle cx="50" cy="48" r="40" fill="none" stroke="rgba(25,23,18,0.07)" strokeWidth="0.13" strokeDasharray="0.4 2" />
            {cursor >= 1 && slots.map((s, i) => (
              <line key={`q-${i}`} x1="50" y1="48" x2={s.x} y2={s.y} stroke="rgba(188,65,40,0.28)"
                    strokeWidth="0.18" pathLength={100} strokeDasharray="100"
                    className="animate-draw-path" style={{ ['--len' as string]: '100', animationDelay: `${i * 80}ms` }} />
            ))}
            {cursor >= 4 && visibleVps.slice(0, 4).map((v, i) => v.evidence.slice(0, 2).map((e, j) => (
              <line key={`e-${v.id}-${e.id}`} x1={slots[i].x} y1={slots[i].y}
                    x2={[8, 92, 12, 88][i]} y2={[14 + j * 6, 82 - j * 6, 84, 18][i]}
                    stroke={RELATION_COLOR[e.relation] ?? '#665f4f'} strokeWidth="0.3"
                    opacity="0.9" pathLength={100} strokeDasharray="100"
                    className="animate-draw-path" style={{ ['--len' as string]: '100', animationDelay: `${(i * 2 + j) * 90}ms` }} />
            )))}
            {cursor >= 5 && relations.slice(0, 10).map((r) => {
              const a = visibleVps.findIndex((v) => v.id === r.from_vp)
              const b = visibleVps.findIndex((v) => v.id === r.to_vp)
              if (a < 0 || b < 0) return null
              return (
                <line key={`r-${r.id}`} x1={slots[a].x} y1={slots[a].y} x2={slots[b].x} y2={slots[b].y}
                      stroke={KIND_COLOR[r.kind] ?? '#665f4f'} strokeWidth="0.34" opacity="0.85"
                      pathLength={100} strokeDasharray="100" className="animate-draw-path"
                      style={{ ['--len' as string]: '100' }} />
              )
            })}
          </svg>

          {/* 阶段转场光束 */}
          <span key={cursor} className="animate-scan pointer-events-none absolute inset-y-0 left-1/2 w-px bg-accent/25" />

          {/* 中心问题：镜头随阶段推进而轻微放大 */}
          <div className="absolute left-1/2 top-[48%] -translate-x-1/2 -translate-y-1/2 text-center transition-transform duration-700"
               style={{ transform: `translate(-50%,-50%) scale(${0.94 + cursor * 0.012})` }}>
            <div className="relative mx-auto flex h-24 w-24 items-center justify-center rounded-full border border-ink-0/20 bg-paper-0 sm:h-28 sm:w-28">
              {cursor >= 5 && <span className="absolute inset-0 rounded-full border border-accent/25 animate-ring-pulse" />}
              <span className="font-mono text-[9px] tracking-[0.12em] text-accent">QUESTION</span>
              <span className="absolute bottom-5 font-display text-[26px] font-bold text-ink-1">?</span>
            </div>
            <p className="mx-auto mt-3 max-w-[300px] font-display text-[15px] font-bold leading-[1.55] text-ink-0">
              {detail?.research.question ?? st.stage_note ?? '问题已进入研究空间'}
            </p>
          </div>

          {/* 01 关键词 */}
          <div className="absolute inset-0 transition-opacity duration-700" style={{ opacity: opacity(0) }}>
            {keywords.map((k, i) => {
              const a = (-90 + i * 60) * Math.PI / 180
              return (
                <span key={k} className="animate-grow-node absolute border border-accent/30 bg-paper-0 px-2 py-1 font-mono text-[10px] text-accent"
                      style={{ left: `${50 + Math.cos(a) * 32}%`, top: `${48 + Math.sin(a) * 28}%`,
                               transform: 'translate(-50%,-50%)', animationDelay: `${i * 90}ms` }}>
                  {k}
                </span>
              )
            })}
          </div>

          {/* 02 子问题 */}
          <div className="absolute inset-0 transition-opacity duration-700" style={{ opacity: opacity(1) }}>
            {subs.slice(0, slots.length).map((s, i) => (
              <div key={s.id} className="animate-grow-node absolute w-[150px] border border-accent/35 bg-paper-0 p-2.5 shadow-sm sm:w-[180px]"
                   style={{ left: `${slots[i].x}%`, top: `${slots[i].y}%`, transform: 'translate(-50%,-50%)',
                            animationDelay: `${i * 90}ms` }}>
                <p className="font-mono text-[9px] text-accent">SUBQ {String(i + 1).padStart(2, '0')}</p>
                <p className="mt-1 line-clamp-3 text-[11px] leading-[1.55] text-ink-2">{s.text}</p>
              </div>
            ))}
          </div>

          {/* 03 来源流 + 粒子 */}
          <div className="absolute inset-0 transition-opacity duration-700" style={{ opacity: opacity(2) }}>
            <div className="absolute inset-x-4 bottom-3 flex flex-wrap items-end gap-1.5 sm:inset-x-7">
              {sources.slice(0, 9).map((s, i) => (
                <span key={`${s.url}-${i}`} className="animate-grow-node max-w-[170px] truncate border border-ink-0/12 bg-paper-1/95 px-2 py-1 font-mono text-[10px] text-ink-3"
                      style={{ animationDelay: `${i * 55}ms` }}>
                  {s.platform === 'zhihu' ? '知乎' : '全网'} · {(s.title || '无标题').slice(0, 18)}
                </span>
              ))}
              <span className="ml-auto font-mono text-[10.5px] text-moss">共 {sources.length || st.source_count} 条</span>
            </div>
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
              const sx = 12 + (i % 4) * 25
              const sy = 16 + Math.floor(i / 4) * 62
              return (
                <span key={`p-${i}`} className="animate-converge absolute h-1 w-1 rounded-full bg-accent"
                      style={{ left: `${sx}%`, top: `${sy}%`,
                               ['--tx' as string]: `${(50 - sx) * 4}px`,
                               ['--ty' as string]: `${(48 - sy) * 4}px`,
                               animationDelay: `${i * 170}ms` }} />
              )
            })}
          </div>

          {/* 04/05/06 观点节点 */}
          <div className="absolute inset-0 transition-opacity duration-700" style={{ opacity: cursor >= 3 ? 1 : 0 }}>
            {visibleVps.map((v, i) => {
              const c = STANCE_COLOR[v.stance] ?? '#665f4f'
              return (
                <div key={v.id} className="animate-grow-node absolute w-[132px] border bg-paper-0 p-2 shadow-sm sm:w-[170px] sm:p-2.5"
                     style={{ left: `${slots[i].x}%`, top: `${slots[i].y}%`, transform: 'translate(-50%,-50%)',
                              borderColor: `${c}66`, animationDelay: `${i * 80}ms` }}>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[9px]" style={{ color: c }}>V{String(v.idx + 1).padStart(2, '0')}</span>
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />
                  </div>
                  <p className="mt-1 line-clamp-3 text-[10.5px] leading-[1.5] text-ink-2">{v.claim}</p>
                  <p className="mt-1 font-mono text-[9px] text-ink-4">{STANCE_LABEL[v.stance] ?? v.stance} · {v.evidence.length} 证据</p>
                </div>
              )
            })}
          </div>
        </div>

        <div className="h-[2px] bg-ink-0/10"><div className="h-full bg-accent transition-[width] duration-75" style={{ width: `${progress}%` }} /></div>

        <div className="grid grid-cols-3 border-t border-ink-0/12 sm:grid-cols-6">
          {STAGES.map((s, i) => (
            <button key={s.key} onClick={() => manual(i)}
                    title={s.desc}
                    className={`group relative min-h-[56px] border-r border-ink-0/10 px-2 py-2 text-left last:border-r-0 ${
                      i === cursor ? 'bg-paper-0' : 'bg-paper-1/60 hover:bg-paper-0'}`}>
              <span className={`font-mono text-[9.5px] ${i <= cursor ? 'text-accent' : 'text-ink-4'}`}>{s.n}</span>
              <span className={`mt-0.5 block text-[11px] leading-tight ${i <= cursor ? 'font-medium text-ink-0' : 'text-ink-3'}`}>{s.title}</span>
              {i === cursor && <span className="absolute inset-x-2 bottom-0 h-[2px] bg-accent" style={{ width: `${progress}%` }} />}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-3 text-[11px] leading-[1.7] text-ink-4">
        自动播放只在已完成的真实阶段之间推进；暂停后阶段不会自行前进。研究完成时会自动回到可交互观点地图。
      </p>
    </div>
  )
}
