/**
 * 首页右侧的「图版」：让观点地图在首屏从形容词变成看得见的东西。
 *
 * 说明：这是用于说明产品形态的**示意数据**（图版右上角明确标注），
 * 不是一次真实研究的结果。真实地图完全由接口数据驱动。
 *
 * 三层结构在这张图里都要看得见：
 * 中心问题 → 观点节点 → 证据碎片；连线用形状区分互补、条件与矛盾。
 */
const NODES = [
  { id: 'a', x: 94,  y: 112, r: 10, stance: 'supplement',  idx: '01', text: '先做岗位调研', note: '再决定',        side: 'right' },
  { id: 'b', x: 450, y: 130, r: 13, stance: 'support',     idx: '02', text: '学历是硬门槛', note: '部分岗位',      side: 'left' },
  { id: 'c', x: 90,  y: 318, r: 11, stance: 'oppose',      idx: '03', text: '项目经验更值钱', note: '开发 / 设计', side: 'right' },
  { id: 'd', x: 444, y: 356, r: 10, stance: 'conditional', idx: '04', text: '看经济条件',   note: '与长期目标',    side: 'left' },
  { id: 'e', x: 262, y: 466, r: 9,  stance: 'conditional', idx: '05', text: '三年后的机会成本', note: '时间维度',  side: 'right' },
]

const EDGES = [
  { from: 'a', to: 'b', kind: 'population' },
  { from: 'b', to: 'd', kind: 'goal' },
  { from: 'c', to: 'a', kind: 'complementary' },
  { from: 'c', to: 'd', kind: 'premise' },
  { from: 'd', to: 'e', kind: 'time' },
]

const EVIDENCE = [
  { x: 334, y: 170, to: 'b', label: '原文片段', platform: '知乎', kind: 'support' },
  { x: 334, y: 197, to: 'b', label: '反例材料', platform: '全网', kind: 'refute' },
  { x: 300, y: 404, to: 'd', label: '适用条件', platform: '知乎', kind: 'partial' },
]

const STANCE: Record<string, { c: string; label: string }> = {
  support:     { c: '#3f6349', label: '支持' },
  oppose:      { c: '#a2402c', label: '反对' },
  conditional: { c: '#8a6114', label: '有条件' },
  supplement:  { c: '#4b5478', label: '补充视角' },
}
const KIND: Record<string, { c: string; dash?: string }> = {
  population:    { c: '#3f6349', dash: '6 4' },
  goal:          { c: '#4b5478', dash: '6 4' },
  complementary: { c: '#5c7a5e', dash: '2 5' },
  premise:       { c: '#8a6114', dash: '6 4' },
  time:          { c: '#3e6b7a', dash: '6 4' },
}
const EV: Record<string, string> = {
  support: '#3f6349', refute: '#a2402c', partial: '#5c7a5e',
}

const HUB = { x: 280, y: 272 }
const PLATE = { x: 16, y: 16, w: 528, h: 528 }

export function MapPreview() {
  const byId = Object.fromEntries(NODES.map((n) => [n.id, n]))

  return (
    <figure className="m-0">
      <svg
        viewBox="0 0 560 560"
        className="h-auto w-full"
        role="img"
        aria-label="观点地图形态示意：五个立场不同的观点围绕同一个问题，以不同关系相连，选中观点后展开证据材料"
      >
        <defs>
          <clipPath id="plate-clip">
            <rect x={PLATE.x} y={PLATE.y} width={PLATE.w} height={PLATE.h} />
          </clipPath>
          <radialGradient id="plate-glow" cx="50%" cy="46%" r="52%">
            <stop offset="0%" stopColor="#fffdf7" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#f4f0e6" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* 图纸底纹 */}
        <rect x={PLATE.x} y={PLATE.y} width={PLATE.w} height={PLATE.h}
              fill="#fbf8f1" stroke="rgba(25,23,18,0.2)" strokeWidth="1" />
        <rect x={PLATE.x} y={PLATE.y} width={PLATE.w} height={PLATE.h} fill="url(#plate-glow)" />
        <g clipPath="url(#plate-clip)" opacity="0.55">
          {Array.from({ length: 16 }).map((_, i) => (
            <line key={`v${i}`} x1={32 + i * 32} y1={PLATE.y} x2={32 + i * 32} y2={PLATE.y + PLATE.h}
                  stroke="rgba(25,23,18,0.05)" strokeWidth="0.6" />
          ))}
          {Array.from({ length: 19 }).map((_, i) => (
            <line key={`h${i}`} x1={PLATE.x} y1={32 + i * 32} x2={PLATE.x + PLATE.w} y2={32 + i * 32}
                  stroke="rgba(25,23,18,0.05)" strokeWidth="0.6" />
          ))}
        </g>

        {/* 图版页眉 */}
        <g fontFamily="monospace" fontSize="9.5" letterSpacing="1.1" fill="#6b6453">
          <text x="34" y="40">FIG. 01 — 观点的地形</text>
          <text x="526" y="40" textAnchor="end" fill="#a2402c">示意 / SCHEMATIC</text>
        </g>
        <line x1="34" y1="50" x2="526" y2="50" stroke="rgba(25,23,18,0.18)" strokeWidth="0.8" />

        {/* 围绕问题的轨道 */}
        <g stroke="#16140f" fill="none" opacity="0.16">
          <circle cx={HUB.x} cy={HUB.y} r="70" strokeDasharray="1 5" strokeWidth="0.8" />
          <circle cx={HUB.x} cy={HUB.y} r="126" strokeWidth="0.6" />
          <circle cx={HUB.x} cy={HUB.y} r="182" strokeDasharray="3 7" strokeWidth="0.8" />
          <circle cx={HUB.x} cy={HUB.y} r="230" strokeWidth="0.5" opacity="0.7" />
        </g>
        <g stroke="#16140f" opacity="0.2" strokeWidth="0.7">
          {Array.from({ length: 36 }).map((_, i) => {
            const a = (i * 10 * Math.PI) / 180
            const r1 = 230
            const r2 = i % 9 === 0 ? 222 : 226
            return (
              <line key={i}
                    x1={HUB.x + Math.cos(a) * r1} y1={HUB.y + Math.sin(a) * r1}
                    x2={HUB.x + Math.cos(a) * r2} y2={HUB.y + Math.sin(a) * r2} />
            )
          })}
        </g>

        {/* 中心 → 各观点的细线（缓慢流动） */}
        <g stroke="#b9af9a" strokeWidth="0.9" strokeDasharray="2 5" opacity="0.9">
          {NODES.map((n) => (
            <line key={n.id} x1={HUB.x} y1={HUB.y} x2={n.x} y2={n.y} className="flow-dash" />
          ))}
        </g>

        {/* 观点之间的关系线 */}
        {EDGES.map((e) => {
          const a = byId[e.from], b = byId[e.to]
          const mx = (a.x + b.x) / 2
          const my = (a.y + b.y) / 2
          const dx = b.x - a.x
          const dy = b.y - a.y
          const cx = mx - dy * 0.14
          const cy = my + dx * 0.14
          const k = KIND[e.kind]

          return (
            <g key={`${e.from}-${e.to}`}>
              <path
                d={`M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`}
                fill="none"
                stroke={k.c}
                strokeWidth="1.5"
                strokeDasharray={k.dash}
                opacity="0.9"
              />
              <g stroke={k.c} fill="#fbf8f1" strokeWidth="1.3">
                {e.kind === 'complementary'
                  ? <circle cx={cx} cy={cy} r="3.2" />
                  : <path d={`M ${cx} ${cy - 3} L ${cx + 3} ${cy} L ${cx} ${cy + 3} L ${cx - 3} ${cy} Z`} />}
              </g>
            </g>
          )
        })}

        {/* 证据层：选中观点后才会出现的第三层 */}
        <g>
          <text x="334" y="160" fontFamily="monospace" fontSize="9.5" fill="#a2402c" letterSpacing="1">
            证据 / EVIDENCE
          </text>
          {EVIDENCE.map((ev, i) => {
            const target = byId[ev.to]
            const c = EV[ev.kind]
            return (
              <g key={i}>
                <line x1={target.x} y1={target.y + target.r + 4} x2={ev.x + 10} y2={ev.y + 10}
                      stroke={c} strokeWidth="0.8" strokeDasharray="2 3" opacity="0.65" />
                <rect x={ev.x} y={ev.y} width="108" height="22" rx="1"
                      fill="#fffdf7" stroke="rgba(25,23,18,0.28)" strokeWidth="0.8" />
                <rect x={ev.x} y={ev.y} width="2.4" height="22" fill={c} />
                <circle cx={ev.x + 11} cy={ev.y + 11} r="2.4" fill={c} />
                <text x={ev.x + 18} y={ev.y + 14.5} fontSize="10" fill="#2b2820">{ev.label}</text>
                <text x={ev.x + 102} y={ev.y + 14.5} textAnchor="end" fontSize="8.5"
                      fontFamily="monospace" fill="#6b6453">{ev.platform}</text>
              </g>
            )
          })}
        </g>

        {/* 中心问题 */}
        <g>
          <circle cx={HUB.x} cy={HUB.y} r="44" fill="none" stroke="#16140f" strokeWidth="0.7" opacity="0.18" />
          <circle cx={HUB.x} cy={HUB.y} r="37" fill="#16140f" />
          <text x={HUB.x} y={HUB.y - 4} textAnchor="middle" fontSize="14" fontFamily="serif"
                fill="#f4f0e6" fontWeight="bold">核心问题</text>
          <text x={HUB.x} y={HUB.y + 11} textAnchor="middle" fontSize="7.5" fontFamily="monospace"
                fill="#f4f0e6" opacity="0.62" letterSpacing="1.2">THE QUESTION</text>
          <circle cx={HUB.x + 37} cy={HUB.y - 37} r="5" fill="#bc4128" />
          <circle cx={HUB.x + 37} cy={HUB.y - 37} r="9" fill="none" stroke="#bc4128" strokeWidth="0.8" opacity="0.45" />
          <circle cx={HUB.x + 37} cy={HUB.y - 37} r="5" fill="none" stroke="#bc4128" strokeWidth="0.8"
                  className="halo-ring" style={{ transformOrigin: `${HUB.x + 37}px ${HUB.y - 37}px` }} />
        </g>

        {/* 观点节点与标签 */}
        {NODES.map((n, i) => {
          const s = STANCE[n.stance]
          const tagW = 132
          const tagH = 46
          const tagX = n.side === 'right' ? n.x + 32 : n.x - 32 - tagW
          const tagY = n.y - tagH / 2
          const anchorX = n.side === 'right' ? tagX : tagX + tagW

          return (
            <g key={n.id}
               style={{ animation: `rise .6s cubic-bezier(.22,.61,.36,1) ${0.2 + i * 0.08}s both` }}>
              <line x1={n.x} y1={n.y} x2={anchorX} y2={n.y} stroke={s.c} strokeWidth="0.8" opacity="0.55" />
              <rect x={tagX} y={tagY} width={tagW} height={tagH} rx="1"
                    fill="#fbf8f1" stroke="rgba(25,23,18,0.26)" strokeWidth="0.8" />
              <rect x={tagX} y={tagY} width="2.6" height={tagH} fill={s.c} />
              <text x={tagX + 10} y={tagY + 13} fontSize="9" fontFamily="monospace"
                    fill={s.c} letterSpacing="0.8">{s.label}</text>
              <text x={tagX + 10} y={tagY + 27} fontSize="12" fill="#2b2820" fontWeight="600">
                {n.text}
              </text>
              <text x={tagX + 10} y={tagY + 38} fontSize="9.5" fill="#6b6453">
                {n.note}
              </text>

              <g style={{ animation: `breathe ${6 + i * 0.4}s ease-in-out infinite`, transformOrigin: `${n.x}px ${n.y}px` }}>
                <circle cx={n.x} cy={n.y} r={n.r + 8} fill={s.c} opacity="0.1" />
                <circle cx={n.x} cy={n.y} r={n.r} fill="#fbf8f1" stroke={s.c} strokeWidth="1.7" />
                <circle cx={n.x} cy={n.y} r={n.r - 3.6} fill={s.c} opacity="0.92" />
              </g>
              <text x={n.x} y={n.y + n.r + 15} textAnchor="middle" fontSize="8.5"
                    fontFamily="monospace" fill={s.c} letterSpacing="0.5">V{n.idx}</text>
            </g>
          )
        })}

        {/* 扫描线：极慢，作为「正在被阅读的图版」的暗示 */}
        <g clipPath="url(#plate-clip)" opacity="0.5">
          <line x1={PLATE.x} y1="0" x2={PLATE.x + PLATE.w} y2="0" stroke="#bc4128" strokeWidth="0.7" opacity="0.22"
                className="animate-scan" style={{ animationDuration: '14s' }} />
        </g>

        {/* 页脚刻度与注记 */}
        <g fontFamily="monospace" fill="#6b6453">
          <line x1="34" y1="512" x2="526" y2="512" stroke="rgba(25,23,18,0.14)" strokeWidth="0.7" />
          <text x="34" y="526" fontSize="9" letterSpacing="0.6">节点大小 = 材料数量 · 标记 = 关系类型</text>
          <text x="526" y="526" fontSize="9" letterSpacing="0.6" textAnchor="end">NOT TO SCALE</text>
        </g>
      </svg>

      {/* 图例：说明颜色编码 */}
      <figcaption className="mt-4 border-t border-ink-0/15 pt-3">
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {Object.values(STANCE).map((s) => (
            <span key={s.label} className="inline-flex items-center gap-1.5 text-[12px] text-ink-2">
              <span className="h-[7px] w-[7px] rounded-full" style={{ background: s.c }} />
              {s.label}
            </span>
          ))}
        </div>
        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-2">
          {[
            { dash: '6 4', c: '#3f6349', label: '视角差异' },
            { dash: '2 5', c: '#5c7a5e', label: '观点互补' },
            { dash: undefined, c: '#a2402c', label: '真正矛盾' },
          ].map((l) => (
            <span key={l.label} className="inline-flex items-center gap-1.5 text-[12px] text-ink-2">
              <svg width="22" height="8" aria-hidden className="shrink-0">
                <line x1="0" y1="4" x2="22" y2="4" stroke={l.c}
                      strokeWidth="1.5" strokeDasharray={l.dash} />
              </svg>
              {l.label}
            </span>
          ))}
        </div>
      </figcaption>
    </figure>
  )
}
