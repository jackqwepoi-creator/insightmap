import { useEffect, useState } from 'react'
import type { ResearchDetail } from '../lib/api'

const STEPS = [
  {
    t: '欢迎来到知见地图',
    b: '这是一条围绕真实研究的 3 分钟路线。每一步都可以退出，也可以随时自己探索。',
  },
  {
    t: '先看一张观点地图',
    b: '中心是问题，四周是真实观点，连线是分歧。点击任意观点，右侧会展开它的证据卷宗。',
  },
  {
    t: '把两个观点放进对决',
    b: '观点对决不判胜负：左右并置双方主张、支持/反驳证据、成立条件与争议轴。',
  },
  {
    t: '改变一个条件',
    b: '假设挑战只基于已有材料做推演：哪些观点会变、哪些仍适用、哪些必须重新研究，全部如实标注。',
  },
  {
    t: '看看我们还不知道什么',
    b: '知识盲区雷达把“证据不足、明显争议、条件未验证”变成可点击的区域，而不是假装什么都知道。',
  },
  {
    t: '最后看条件化报告',
    b: '报告不给你一个绝对答案，而是说明不同人群与条件下该信什么、还缺什么。',
  },
]

/** 评委引导：围绕当前真实研究走完地图 → 对决 → 假设 → 盲区 → 报告。 */
export function JudgeTour({
  detail, onMap, onArena, onWhatIf, onRadar, onReport, onExit, onReplay, initialStep = 0,
}: {
  detail: ResearchDetail
  onMap: () => void
  onArena: () => void
  onWhatIf: () => void
  onRadar: () => void
  onReport: () => void
  onExit: () => void
  onReplay: () => void
  initialStep?: number
}) {
  const [step, setStep] = useState(initialStep)

  useEffect(() => {
    if (step === 1) onMap()
    if (step === 2) onArena()
    if (step === 3) onWhatIf()
    if (step === 4) onRadar()
    if (step === 5) onReport()
  }, [step]) // 回调由父级保证稳定

  const s = STEPS[step]
  const last = step === STEPS.length - 1

  return (
    <div className="fixed bottom-3 left-3 right-3 z-[90] border border-ink-0/30 bg-paper-1 p-3.5 shadow-panel sm:bottom-5 sm:left-5 sm:right-auto sm:w-[370px] sm:p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center bg-accent font-mono text-[11px] text-paper-0">
            {String(step + 1).padStart(2, '0')}
          </span>
          <span className="font-mono text-[10px] tracking-[0.12em] text-ink-4">
            JUDGE ROUTE / {step + 1} OF {STEPS.length}
          </span>
        </div>
        <button onClick={onExit} aria-label="退出评委引导"
                className="font-mono text-[10px] text-ink-4 hover:text-accent">退出</button>
      </div>

      <h3 className="mt-2.5 font-display text-[17px] font-bold text-ink-0">{s.t}</h3>
      <p className="mt-1.5 text-[12px] leading-[1.8] text-ink-3">{s.b}</p>

      {step === 1 && (
        <div className="mt-2 border-l-2 border-moss/50 pl-2">
          <p className="font-mono text-[10px] text-moss">
            {detail.viewpoints.length} 个观点 · {detail.sources.length} 条材料 · {detail.relations.length} 条关系
          </p>
          <p className="mt-0.5 font-mono text-[9.5px] text-ink-4">
            真实研究 {detail.research.id.slice(0, 8)} · {String(detail.research.created_at).slice(0, 10)} · 已完成状态
          </p>
          <button onClick={onReplay}
                  className="mt-2 border border-accent/40 px-2 py-1 font-mono text-[10px] text-accent hover:bg-accent-soft/30">
            ▶ 观看知识宇宙展开（真实数据回放）
          </button>
        </div>
      )}

      <div className="mt-3 flex items-center gap-2 border-t border-ink-0/12 pt-2.5">
        <button onClick={() => setStep((x) => Math.max(0, x - 1))} disabled={step === 0}
                className="h-8 border border-ink-0/15 px-2.5 font-mono text-[10.5px] text-ink-3 disabled:opacity-35">
          ← 上一步
        </button>
        <button onClick={() => { if (last) onExit(); else setStep((x) => x + 1) }}
                className="btn btn-ink h-8 min-h-0 flex-1 px-3 text-[11.5px]">
          {last ? '开始自由探索' : '下一步 →'}
        </button>
      </div>
    </div>
  )
}
