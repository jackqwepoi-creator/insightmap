import { useEffect, useState } from 'react'
import type { ResearchDetail } from '../lib/api'

export type JourneyEvent = {
  at: number
  type: 'open' | 'viewpoint' | 'evidence' | 'arena' | 'whatif' | 'radar' | 'decision' | 'lens' | 'report'
  label: string
  targetId?: number
}

const key = (rid: string) => `insightmap:journey:${rid}`

export function recordJourney(rid: string, type: JourneyEvent['type'], label: string, targetId?: number) {
  try {
    const list: JourneyEvent[] = JSON.parse(localStorage.getItem(key(rid)) || '[]')
    list.push({ at: Date.now(), type, label, targetId })
    localStorage.setItem(key(rid), JSON.stringify(list.slice(-80)))
  } catch { /* 本地记录失败不影响主流程 */ }
}

const ICON: Record<JourneyEvent['type'], string> = {
  open: '◆', viewpoint: '○', evidence: '▤', arena: '⇄', whatif: '◇',
  radar: '◎', decision: '⌁', lens: '◈', report: '≡',
}

/** 探索路径回溯：只显示本机真实发生过的操作，不补造历史。 */
export function JourneyReplay({
  rid, detail, onClose, onOpenViewpoint, onOpenEvidence, onTool,
}: {
  rid: string
  detail: ResearchDetail
  onClose: () => void
  onOpenViewpoint: (id: number) => void
  onOpenEvidence: (id: number) => void
  onTool: (type: JourneyEvent['type']) => void
}) {
  const [events, setEvents] = useState<JourneyEvent[]>([])
  useEffect(() => {
    try { setEvents(JSON.parse(localStorage.getItem(key(rid)) || '[]')) } catch { setEvents([]) }
  }, [rid])

  function clear() {
    localStorage.removeItem(key(rid))
    setEvents([])
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink-0/45 sm:items-center sm:p-5"
         onClick={onClose}>
      <div className="flex max-h-[90dvh] w-full max-w-[720px] flex-col overflow-hidden border border-ink-0/30 bg-paper-0 shadow-panel"
           onClick={(e) => e.stopPropagation()}>
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-0/20 bg-paper-1 px-4 py-3.5">
          <div>
            <p className="font-mono text-[11px] tracking-[0.14em] text-indigo">JOURNEY REPLAY / 探索路径</p>
            <h2 className="mt-1 font-display text-[22px] font-bold text-ink-0">你在这张图里走过的路</h2>
            <p className="mt-1 text-[12px] leading-[1.7] text-ink-3">
              只记录本机上真实发生的操作；没有记录时不会用示例行为补齐。
            </p>
          </div>
          <button onClick={onClose} aria-label="关闭探索路径"
                  className="flex h-9 w-9 shrink-0 items-center justify-center border border-ink-0/20 text-[18px] text-ink-2 hover:border-ink-0">
            ×
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {events.length === 0 ? (
            <div className="state">
              <p className="state-title text-[16px]">还没有探索记录</p>
              <p className="state-body">打开观点、证据或使用对决/盲区后，这里会出现真实路径。</p>
            </div>
          ) : (
            <ol className="relative border-l border-ink-0/15 pl-4">
              {events.slice().reverse().map((e, i) => (
                <li key={`${e.at}-${i}`} className="relative pb-4 last:pb-0">
                  <span className="absolute -left-[26px] flex h-5 w-5 items-center justify-center border border-ink-0/20 bg-paper-1 font-mono text-[10px] text-accent">
                    {ICON[e.type]}
                  </span>
                  <button onClick={() => {
                    if (e.type === 'viewpoint' && e.targetId) onOpenViewpoint(e.targetId)
                    else if (e.type === 'evidence' && e.targetId) onOpenEvidence(e.targetId)
                    else onTool(e.type)
                  }} className="block w-full border border-ink-0/12 bg-paper-1 p-3 text-left hover:border-accent/40">
                    <span className="font-mono text-[10px] text-ink-4">
                      {new Date(e.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </span>
                    <span className="mt-1 block text-[13px] leading-[1.6] text-ink-1">{e.label}</span>
                    <span className="mt-1 block font-mono text-[10px] text-accent">重新进入 →</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>

        <footer className="flex items-center justify-between gap-3 border-t border-ink-0/15 bg-paper-1 px-4 py-2.5">
          <span className="font-mono text-[10px] text-ink-4">研究 {detail.research.id.slice(0, 8)} · 本机记录</span>
          {events.length > 0 && (
            <button onClick={clear} className="font-mono text-[10.5px] text-ochre hover:underline">清空本机记录</button>
          )}
        </footer>
      </div>
    </div>
  )
}
