/**
 * 品牌标识：知见地图 InsightMap
 *
 * 概念 —— 一张正在被测量的图版。
 * 外框是图纸，斜线是一条探索路径，三个节点是同一问题上的不同观点，
 * 朱砂点代表正在被追问的那一个。没有星环、没有光效，
 * 只有制图师的标记语言。
 */
export function Logo({
  size = 36,
  tone = 'ink',
  animated = false,
}: {
  size?: number
  tone?: 'ink' | 'paper'
  animated?: boolean
}) {
  const base = tone === 'paper' ? '#f4f0e6' : '#2b2820'
  const faint = tone === 'paper' ? 'rgba(244,240,230,0.5)' : 'rgba(25,23,18,0.42)'

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden
      className={animated ? 'transition-transform duration-700 ease-soft group-hover:-rotate-3' : undefined}
    >
      {/* 图纸边框与四角刻度 */}
      <rect x="1" y="1" width="38" height="38" stroke={faint} strokeWidth="0.8" />
      <path d="M1 7V1h6M33 1h6v6M39 33v6h-6M7 39H1v-6"
            stroke={base} strokeWidth="1.1" opacity="0.7" />

      {/* 坐标十字 */}
      <path d="M20 3v4M20 33v4M3 20h4M33 20h4" stroke={faint} strokeWidth="0.9" />

      {/* 探索路径 */}
      <path d="M9.5 30.5 L18 22 L22 18 L30.5 9.5"
            stroke={base} strokeWidth="1.15" strokeLinecap="round" opacity="0.85" />
      <path d="M9.5 30.5 L30.5 9.5" stroke={faint} strokeWidth="0.7" strokeDasharray="2 3" />

      {/* 三个观点节点 */}
      <circle cx="9.5" cy="30.5" r="2.4" fill={base} />
      <circle cx="30.5" cy="9.5" r="2.4" fill={base} />
      <circle cx="20" cy="20" r="4.2" fill="#bc4128" />
      <circle cx="20" cy="20" r="7" stroke="#bc4128" strokeWidth="0.8" opacity="0.5" />

      {/* 标记点 */}
      <circle cx="20" cy="20" r="1.2" fill="#fbf8f1" />
    </svg>
  )
}

export function Brand({
  compact = false,
  tone = 'ink',
}: {
  compact?: boolean
  tone?: 'ink' | 'paper'
}) {
  const primary = tone === 'paper' ? 'text-paper-0' : 'text-ink-0'
  const secondary = tone === 'paper' ? 'text-paper-0/55' : 'text-ink-3'
  const divider = tone === 'paper' ? 'bg-paper-0/25' : 'bg-ink-0/20'

  return (
    <div className="group flex shrink-0 items-center gap-2.5">
      <Logo animated tone={tone} size={compact ? 32 : 40} />
      <div className="shrink-0 leading-none">
        <div className={`whitespace-nowrap font-display text-[19px] font-bold tracking-tight ${primary}`}>
          知见地图
        </div>
        {!compact && (
          <div className="mt-1.5 hidden items-center gap-2 sm:flex">
            <span className={`whitespace-nowrap font-mono text-[11px] tracking-[0.16em] ${secondary}`}>
              INSIGHTMAP
            </span>
            <span className={`h-2 w-px ${divider}`} />
            <span className={`whitespace-nowrap font-mono text-[11px] tracking-[0.1em] ${secondary}`}>
              知识研究台
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
