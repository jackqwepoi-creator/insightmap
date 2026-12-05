import { useMemo, useState } from 'react'
import type { ResearchDetail } from '../lib/api'
import { STANCE_COLOR, STANCE_LABEL } from '../lib/constants'

const LENSES: Record<string, string[]> = {
  economy: ['成本', '价格', '经济', '收入', '预算', '就业', '薪资', '市场', '投资'],
  society: ['社会', '家庭', '公共', '社区', '政策', '学校', '职场', '人群'],
  personal: ['个人', '自己', '体验', '偏好', '健康', '睡眠', '效率', '成长', '职业'],
  technology: ['技术', '模型', '数据', '算法', '工具', '平台', '研究', '实验'],
  risk: ['风险', '危险', '负面', '限制', '禁忌', '反驳', '问题', '不足'],
  longterm: ['长期', '数年', '持续', '习惯', '多年', '未来'],
  shortterm: ['短期', '即时', '当天', '24小时', '短期影响', '当下'],
}

const LABELS: Record<string, string> = {
  economy: '经济', society: '社会', personal: '个人', technology: '技术',
  risk: '风险', longterm: '长期', shortterm: '短期',
}

/** 多视角探索：基于真实观点的文本匹配进行高亮，明确不是模型重新分析。 */
export function ViewLens({
  detail, active, onClose, onApply, onClear,
}: {
  detail: ResearchDetail
  active: Set<number> | null
  onClose: () => void
  onApply: (ids: Set<number>, label: string) => void
  onClear: () => void
}) {
  const [key, setKey] = useState('risk')

  const matched = useMemo(() => {
    const words = LENSES[key] ?? []
    return detail.viewpoints.filter((v) => {
      const text = `${v.claim} ${v.scope || ''} ${v.conditions || ''}`
      return words.some((w) => text.includes(w))
    })
  }, [key, detail])

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink-0/45 sm:items-center sm:p-5"
         onClick={onClose}>
      <div className="flex max-h-[88dvh] w-full max-w-[760px] flex-col overflow-hidden border border-ink-0/30 bg-paper-0 shadow-panel"
           onClick={(e) => e.stopPropagation()}>
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-0/20 bg-paper-1 px-4 py-3.5">
          <div>
            <p className="font-mono text-[11px] tracking-[0.14em] text-indigo">VIEW LENS / 多视角探索</p>
            <h2 className="mt-1 font-display text-[22px] font-bold text-ink-0">换一个视角看同一张图</h2>
            <p className="mt-1 text-[12px] leading-[1.7] text-ink-3">
              基于已有观点文本的关键词匹配，不是模型重新分析；未匹配观点不会被删除，只会弱化。
            </p>
          </div>
          <button onClick={onClose} aria-label="关闭多视角"
                  className="flex h-9 w-9 shrink-0 items-center justify-center border border-ink-0/20 text-[18px] text-ink-2 hover:border-ink-0">
            ×
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <div className="flex flex-wrap gap-2">
            {Object.keys(LENSES).map((k) => (
              <button key={k} onClick={() => setKey(k)}
                      className={`border px-2.5 py-1.5 font-mono text-[11px] ${
                        key === k ? 'border-accent bg-accent-soft/30 text-accent' : 'border-ink-0/15 text-ink-3 hover:border-ink-0/40'}`}>
                {LABELS[k]}
              </button>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between border-b border-ink-0/12 pb-2">
            <span className="font-mono text-[10.5px] text-ink-4">MATCHED VIEWPOINTS</span>
            <span className="font-mono text-[11px] text-moss">{matched.length} / {detail.viewpoints.length}</span>
          </div>

          <div className="mt-2 space-y-2">
            {matched.map((v) => {
              const c = STANCE_COLOR[v.stance] ?? '#665f4f'
              return (
                <div key={v.id} className="border border-ink-0/12 bg-paper-1 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px]" style={{ color: c }}>
                      V{String(v.idx + 1).padStart(2, '0')} · {STANCE_LABEL[v.stance] ?? v.stance}
                    </span>
                    <span className="font-mono text-[10px] text-ink-4">{v.evidence.length} 条证据</span>
                  </div>
                  <p className="mt-1.5 text-[13px] leading-[1.7] text-ink-1">{v.claim}</p>
                </div>
              )
            })}
            {matched.length === 0 && (
              <p className="text-[12px] leading-[1.8] text-ink-4">这个视角下没有匹配到明确表述；不会用模型补造观点。</p>
            )}
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-0/15 bg-paper-1 px-4 py-2.5">
          <span className="font-mono text-[10px] text-ink-4">
            {active ? `当前高亮 ${active.size} 个观点` : '当前显示全部观点'}
          </span>
          <div className="flex gap-2">
            <button onClick={onClear} className="h-8 border border-ink-0/20 px-2.5 font-mono text-[10px] text-ink-3">清除视角</button>
            <button onClick={() => onApply(new Set(matched.map((v) => v.id)), LABELS[key])}
                    className="btn btn-ink h-8 min-h-0 px-3 text-[11px]">在地图中高亮</button>
          </div>
        </footer>
      </div>
    </div>
  )
}
