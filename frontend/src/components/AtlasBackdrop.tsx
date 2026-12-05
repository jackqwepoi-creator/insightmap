/**
 * 首页背景：一张极淡的制图纸。
 * 只用静态 SVG（无 Canvas、无逐帧绘制），首屏不付出额外渲染成本。
 * 所有图形均为装饰，不承载任何数据含义。
 */
export function AtlasBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <radialGradient id="atlas-fade" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#bc4128" stopOpacity="0.055" />
            <stop offset="100%" stopColor="#bc4128" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="1440" height="900" fill="url(#atlas-fade)" />

        {/* 右侧：一组制图环与坐标刻度 */}
        <g opacity="0.5" stroke="#191712" strokeWidth="0.7">
          <circle cx="1150" cy="390" r="298" strokeDasharray="1 5" opacity="0.45" />
          <circle cx="1150" cy="390" r="238" opacity="0.12" />
          <circle cx="1150" cy="390" r="172" strokeDasharray="3 6" opacity="0.2" />
          <path d="M1150 62v26M1150 692v26M822 390h26M1452 390h26" opacity="0.4" />
          <path d="M1150 92v596M852 390h596" opacity="0.06" />
        </g>

        {/* 环上的刻度 */}
        <g opacity="0.4">
          {Array.from({ length: 36 }).map((_, i) => {
            const a = (i * Math.PI * 2) / 36
            const r1 = 292
            const r2 = i % 3 === 0 ? 280 : 286
            const x1 = 1150 + Math.cos(a) * r1
            const y1 = 390 + Math.sin(a) * r1
            const x2 = 1150 + Math.cos(a) * r2
            const y2 = 390 + Math.sin(a) * r2
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#191712" strokeWidth="0.7" />
          })}
        </g>

        {/* 左下：等高线式的细曲线，暗示知识的层层深入 */}
        <g stroke="#191712" strokeWidth="0.7" opacity="0.11">
          <path d="M-40 690C120 620 210 700 330 640s180-40 300-96" />
          <path d="M-40 720C130 650 218 730 340 670s190-42 310-98" />
          <path d="M-40 750C140 682 226 760 350 700s200-44 322-100" />
          <path d="M-40 780C150 714 234 790 360 730s210-46 334-102" />
        </g>
      </svg>
    </div>
  )
}
