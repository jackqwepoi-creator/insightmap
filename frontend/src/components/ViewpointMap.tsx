import { useMemo, useCallback, useEffect, memo, useRef, useState } from 'react'
import ReactFlow, {
  Background, BackgroundVariant, Handle, Position, EdgeLabelRenderer,
  useNodesState, useEdgesState,
  type Node, type Edge, type NodeMouseHandler, type NodeProps, type EdgeProps,
  type ReactFlowInstance,
} from 'reactflow'
import 'reactflow/dist/style.css'
import type { ViewpointItem, RelationItem, EvidenceItem } from '../lib/api'
import {
  KIND_LABEL, KIND_COLOR, KIND_DASH,
  STANCE_COLOR, STANCE_LABEL, EV_STATUS_COLOR, EV_STATUS_LABEL,
  RELATION_COLOR, RELATION_LABEL,
} from '../lib/constants'

/* ============================================================
   观点地图：一张以「核心问题」为中心的图版。

   三层结构：
   1. 中心：本次研究的问题（hub）；
   2. 第一层：四类立场区域中的观点（viewpoint）；
   3. 第二层：选中观点后展开的证据簇（evidence）——真实材料，
      点击可跳到卷宗中对应的证据条目。

   关系线不是装饰：线型、标记、粗细共同编码八类关系；
   关系名称只在选中时出现，避免满屏标签。
   ============================================================ */

const NODE_W = 248
const NODE_H = 138
const HUB_SIZE = 178
const HUB_R = 84
const H_GAP = 270
const V_GAP = 152
const SIDE_X = 420      // 左右两类立场的中心距
const TOP_Y = 282       // 上下两类立场的中心距
const JITTER = 10

const CLUSTER_W = 262
const CLUSTER_H = 178
const CLUSTER_ROWS = 3

type VPData = {
  vp: ViewpointItem
  selected: boolean
  related: boolean
  dimmed: boolean
}

type ClusterData = {
  items: EvidenceItem[]
  total: number
  color: string
  onEvidence?: (e: EvidenceItem) => void
}

type HubData = { count: number; question?: string }

type RelData = {
  kind: string
  active: boolean
  hub?: boolean
  dimmed?: boolean
  satellite?: boolean
}

const STANCE_ORDER = ['support', 'supplement', 'oppose', 'conditional'] as const
type StanceKey = typeof STANCE_ORDER[number]

const REGION_LABEL: Record<StanceKey, string> = {
  support: '支持',
  oppose: '反对',
  conditional: '有条件',
  supplement: '补充',
}

/* ── 观点节点 ─────────────────────────────────────────────── */

const ViewpointNode = memo(({ data }: NodeProps<VPData>) => {
  const { vp, selected, related, dimmed } = data
  const stance = STANCE_COLOR[vp.stance] ?? '#665f4f'
  const evColor = EV_STATUS_COLOR[vp.evidence_status] ?? '#665f4f'
  const ticks = Math.min(5, vp.evidence.length)

  return (
    <div
      className="group relative"
      style={{
        width: NODE_W,
        minHeight: NODE_H,
        opacity: dimmed ? 0.26 : 1,
        transition: 'opacity 260ms cubic-bezier(.22,.61,.36,1)',
        zIndex: selected ? 2 : 1,
      }}
    >
      <Handle type="source" position={Position.Top}
              style={{ left: '50%', top: '50%', transform: 'translate(-50%,-50%)', opacity: 0 }} />
      <Handle type="target" position={Position.Top}
              style={{ left: '50%', top: '50%', transform: 'translate(-50%,-50%)', opacity: 0 }} />

      <div
        role="button"
        tabIndex={0}
        aria-label={`观点 V${String(vp.idx + 1).padStart(2, '0')}：${vp.claim}`}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            ;(e.currentTarget as HTMLElement).click()
          }
        }}
        className={`vp-card relative flex flex-col overflow-hidden border bg-paper-1 px-4 pb-3 pt-3.5 text-left
                    ${selected ? 'is-selected' : ''}`}
        style={{
          minHeight: NODE_H,
          borderColor: selected ? '#16140f'
            : related ? stance + '99'
            : 'rgba(25,23,18,0.22)',
          borderWidth: selected ? 1.5 : 1,
          borderRadius: 3,
          background: selected ? '#fffdf7' : undefined,
          boxShadow: selected
            ? undefined
            : '0 1px 0 rgba(255,255,255,0.85) inset, 0 10px 24px -24px rgba(25,23,18,0.55)',
        }}
      >
        {/* 立场色条：颜色 + 顶端刻度，不只依赖颜色 */}
        <span aria-hidden className="absolute inset-y-0 left-0 w-[3px]"
              style={{ background: stance, opacity: dimmed ? 0.5 : 0.95 }} />
        <span aria-hidden className="absolute left-0 top-0 h-[10px] w-[3px]"
              style={{ background: selected ? '#bc4128' : '#fbf8f1', opacity: 0.9 }} />

        <div className="flex items-center justify-between gap-2 pl-1">
          <span className="font-mono text-[11.5px] tracking-[0.14em]" style={{ color: stance }}>
            V{String(vp.idx + 1).padStart(2, '0')}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[13px] leading-none text-ink-3">
            <span className="h-[7px] w-[7px] rounded-full" style={{ background: stance }} />
            {STANCE_LABEL[vp.stance] ?? vp.stance}
          </span>
        </div>

        <p
          className="mt-2 pl-1 text-[14px] font-medium leading-[1.55] text-ink-0"
          style={{
            display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical',
            overflow: 'hidden', wordBreak: 'break-word',
          }}
          title={vp.claim}
        >
          {vp.claim}
        </p>

        <div className="mt-auto flex items-end justify-between gap-2 pl-1 pt-2.5">
          <span className="inline-flex items-center gap-[3px]"
                title={`当前材料 ${vp.evidence.length} 条`}>
            {Array.from({ length: 5 }).map((_, i) => (
              <span key={i} className="h-[11px] w-[3px] rounded-[1px]"
                    style={{
                      background: i < ticks ? stance : 'rgba(25,23,18,0.13)',
                      opacity: i < ticks ? 0.85 : 1,
                    }} />
            ))}
            <span className="ml-1.5 font-mono text-[12px] text-ink-4">
              {vp.evidence.length} 条材料
            </span>
          </span>

          <span className="font-mono text-[11px] tracking-[0.02em]"
                style={{ color: vp.evidence_status === 'supported' ? '#665f4f' : evColor }}>
            {EV_STATUS_LABEL[vp.evidence_status] ?? ''}
          </span>
        </div>

        {/* 悬停提示：明确这是可点击的 */}
        <span aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center
                         bg-gradient-to-t from-ink-0/[0.06] to-transparent pb-0.5 pt-4
                         text-[11px] tracking-[0.1em] text-ink-3 opacity-0 transition-opacity duration-200
                         group-hover:opacity-100">
          点击展开证据
        </span>
      </div>

      {selected && (
        <span aria-hidden
              className="pointer-events-none absolute -left-2 -top-2 h-2 w-2 rounded-full bg-accent" />
      )}
    </div>
  )
})
ViewpointNode.displayName = 'ViewpointNode'

/* ── 证据簇：选中观点后的第三层 ───────────────────────────── */

const EvidenceNode = memo(({ data }: NodeProps<ClusterData>) => (
  <div
    className="panel-in overflow-hidden border border-ink-0/30 bg-paper-1 shadow-panel"
    style={{ width: CLUSTER_W, borderRadius: 3 }}
  >
    <Handle type="target" position={Position.Top}
            style={{ left: '50%', top: '50%', transform: 'translate(-50%,-50%)', opacity: 0 }} />

    <div className="flex items-center justify-between border-b border-ink-0/12 px-3 py-2">
      <span className="font-mono text-[11px] tracking-[0.12em] text-ink-3">证据材料</span>
      <span className="font-mono text-[12px] text-ink-4">
        共 {data.total} 条 · 展示 {data.items.length}
      </span>
    </div>

    {data.items.map((e) => {
      const c = RELATION_COLOR[e.relation] ?? '#665f4f'
      const title = e.source?.title || e.quote || '（未提供标题）'
      return (
        <button
          key={e.id}
          type="button"
          onClick={(ev) => { ev.stopPropagation(); data.onEvidence?.(e) }}
          title={`${RELATION_LABEL[e.relation] ?? e.relation} · ${title}`}
          className="vp-satellite nodrag nopan flex w-full items-start gap-2 border-b border-ink-0/10 px-3 py-2 text-left last:border-0"
          onMouseDown={(ev) => ev.stopPropagation()}
        >
          <span className="mt-[6px] h-[6px] w-[6px] shrink-0 rounded-full" style={{ background: c }} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px]" style={{ color: c }}>
                {RELATION_LABEL[e.relation] ?? e.relation}
              </span>
              <span className="font-mono text-[12px] text-ink-4">
                {e.source?.platform === 'zhihu' ? '知乎' : '全网'}
              </span>
            </span>
            <span className="mt-0.5 block truncate text-[12.5px] leading-[1.5] text-ink-1">
              {title}
            </span>
          </span>
        </button>
      )
    })}

    {data.total > data.items.length && (
      <div className="border-t border-ink-0/10 px-3 py-1.5 font-mono text-[12px] text-ink-4">
        还有 {data.total - data.items.length} 条，在右侧卷宗中查看
      </div>
    )}
  </div>
))
EvidenceNode.displayName = 'EvidenceNode'

/* ── 核心问题节点 ─────────────────────────────────────────── */

const HubNode = memo(({ data }: NodeProps<HubData>) => (
  <div className="relative flex items-center justify-center" style={{ width: HUB_SIZE, height: HUB_SIZE }}>
    <Handle type="source" position={Position.Top}
            style={{ left: '50%', top: '50%', transform: 'translate(-50%,-50%)', opacity: 0 }} />
    <Handle type="target" position={Position.Top}
            style={{ left: '50%', top: '50%', transform: 'translate(-50%,-50%)', opacity: 0 }} />

    <span aria-hidden className="absolute inset-[2px] rounded-full border border-ink-0/15" />
    <span aria-hidden className="absolute inset-0 rounded-full border border-dashed border-ink-0/20" />
    <span aria-hidden className="absolute inset-[-10px] rounded-full border border-accent/15" />

    <div className="relative flex h-[136px] w-[136px] flex-col items-center justify-center rounded-full bg-ink-0 text-paper-0"
         style={{ boxShadow: '0 22px 44px -28px rgba(25,23,18,0.9)' }}>
      <span className="font-mono text-[11px] tracking-[0.18em] text-paper-0/60">THE QUESTION</span>
      <span className="mt-1 font-display text-[18px] font-bold tracking-wide">核心问题</span>
      <span className="mt-1 font-mono text-[11px] text-paper-0/70">{data.count} 个观点</span>
    </div>

    <span aria-hidden className="absolute left-[14px] top-[22px] h-1.5 w-1.5 rounded-full bg-paper-0/50" />
    <span aria-hidden className="absolute bottom-[18px] right-[24px] h-1 w-1 rounded-full bg-paper-0/40" />
    <span aria-hidden className="absolute right-[6px] top-[30px] h-2 w-2 rounded-full bg-accent" />
    <span aria-hidden
          className="absolute right-[4px] top-[28px] h-2 w-2 rounded-full bg-accent/50 halo-ring"
          style={{ animationDelay: '0.6s' }} />

    {/* 在中心下方固定当前研究问题，让「中心」不只是一个圆 */}
    {data.question && (
      <div className="pointer-events-none absolute left-1/2 top-[calc(100%+6px)] w-[300px] -translate-x-1/2">
        <div className="border border-ink-0/15 bg-paper-1/95 px-3 py-2 text-center"
             style={{ boxShadow: '0 10px 24px -22px rgba(25,23,18,0.6)' }}>
          <span className="mb-1 block font-mono text-[11px] tracking-[0.12em] text-accent">当前研究</span>
          <span className="line-clamp-2 block font-display text-[14px] font-semibold leading-[1.55] text-ink-0">
            {data.question}
          </span>
        </div>
      </div>
    )}
  </div>
))
HubNode.displayName = 'HubNode'

/* ── 背景场：轨道与刻度 ───────────────────────────────────── */

const FieldNode = memo(() => (
  <div className="pointer-events-none select-none" style={{ width: 1000, height: 1000 }}>
    <svg viewBox="0 0 1000 1000" className="h-full w-full" fill="none" aria-hidden>
      <g className="spin-slow" style={{ transformOrigin: '500px 500px', animationDuration: '360s' }}>
        <circle cx="500" cy="500" r="452" stroke="rgba(25,23,18,0.12)" strokeWidth="0.8" strokeDasharray="1 7" />
        {Array.from({ length: 72 }).map((_, i) => {
          const a = (i * 5 * Math.PI) / 180
          const r1 = 452
          const r2 = i % 9 === 0 ? 436 : 445
          return (
            <line key={i}
                  x1={500 + Math.cos(a) * r1} y1={500 + Math.sin(a) * r1}
                  x2={500 + Math.cos(a) * r2} y2={500 + Math.sin(a) * r2}
                  stroke="rgba(25,23,18,0.15)" strokeWidth={i % 9 === 0 ? 1 : 0.7} />
          )
        })}
      </g>
      <circle cx="500" cy="500" r="344" stroke="rgba(25,23,18,0.15)" strokeWidth="0.7" />
      <circle cx="500" cy="500" r="238" stroke="rgba(25,23,18,0.18)" strokeWidth="0.8" strokeDasharray="1 6" />
      <circle cx="500" cy="500" r="150" stroke="rgba(188,65,40,0.16)" strokeWidth="0.8" strokeDasharray="3 7" />

      {/* 四个立场象限的边界弧：让「阵营」先于文字被看见 */}
      {[
        ['#3f6349', -42, 42],
        ['#a2402c', 138, 222],
        ['#8a6114', -132, -48],
        ['#4b5478', 48, 132],
      ].map(([color, a0, a1]) => {
        const r = 342
        const rad = (d: number) => (d * Math.PI) / 180
        const x0 = 500 + Math.cos(rad(a0 as number)) * r
        const y0 = 500 + Math.sin(rad(a0 as number)) * r
        const x1 = 500 + Math.cos(rad(a1 as number)) * r
        const y1 = 500 + Math.sin(rad(a1 as number)) * r
        return (
          <path key={String(color)}
                d={`M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`}
                stroke={String(color)} strokeWidth="2.4" opacity="0.2" strokeDasharray="1 9" />
        )
      })}
      <path d="M500 36v50M500 914v50M36 500h50M914 500h50"
            stroke="rgba(25,23,18,0.2)" strokeWidth="0.9" />
      <circle cx="500" cy="500" r="4" fill="rgba(188,65,40,0.3)" />
      <text x="500" y="28" textAnchor="middle" fontFamily="monospace" fontSize="10"
            fill="rgba(25,23,18,0.35)" letterSpacing="2">N</text>
      <text x="972" y="504" textAnchor="middle" fontFamily="monospace" fontSize="9"
            fill="rgba(25,23,18,0.3)" letterSpacing="1.5">E</text>
    </svg>
  </div>
))
FieldNode.displayName = 'FieldNode'

const RegionNode = memo(({ data }: NodeProps<{ label: string; en: string; count: number; color: string }>) => (
  <div className="pointer-events-none select-none" style={{ width: 240 }}>
    <div className="flex items-center gap-2">
      <span className="h-px w-6" style={{ background: data.color, opacity: 0.85 }} />
      <span className="font-mono text-[11px] tracking-[0.16em]" style={{ color: data.color }}>
        {data.en}
      </span>
    </div>
    <div className="mt-1 flex items-baseline gap-2">
      <span className="font-display text-[24px] font-bold tracking-[0.06em]"
            style={{ color: data.color }}>
        {data.label}
      </span>
      <span className="font-mono text-[12px] text-ink-3">{data.count}</span>
    </div>
  </div>
))
RegionNode.displayName = 'RegionNode'

/* ── 关系线 ───────────────────────────────────────────────── */

/** 将线段端点从节点中心裁剪到卡片边缘，避免线压住正文。 */
function trim(x1: number, y1: number, x2: number, y2: number, halfW: number, halfH: number) {
  const dx = x2 - x1
  const dy = y2 - y1
  if (dx === 0 && dy === 0) return [x1, y1]
  const sx = dx === 0 ? Infinity : halfW / Math.abs(dx)
  const sy = dy === 0 ? Infinity : halfH / Math.abs(dy)
  const t = Math.min(sx, sy)
  return [x1 + dx * t, y1 + dy * t]
}

function RelationEdge({
  sourceX, sourceY, targetX, targetY, data,
}: EdgeProps<RelData>) {
  const kind = data?.kind ?? 'premise'
  const color = KIND_COLOR[kind] ?? '#665f4f'
  const active = data?.active ?? false
  const isHub = data?.hub ?? false
  const dimmed = data?.dimmed ?? false
  const satellite = data?.satellite ?? false

  if (satellite) {
    return (
      <path
        d={`M ${sourceX} ${sourceY} L ${targetX} ${targetY}`}
        fill="none" stroke="rgba(25,23,18,0.28)" strokeWidth={1.2} strokeDasharray="2 4"
      />
    )
  }

  if (isHub) {
    const [sx, sy] = trim(sourceX, sourceY, targetX, targetY, HUB_R, HUB_R)
    const [tx, ty] = trim(targetX, targetY, sourceX, sourceY, NODE_W / 2 - 4, NODE_H / 2 - 4)
    return (
      <path
        d={`M ${sx} ${sy} L ${tx} ${ty}`}
        fill="none"
        stroke={active ? '#a2402c' : '#b9af9a'}
        strokeWidth={active ? 1.8 : 1.3}
        strokeDasharray="3 6"
        opacity={dimmed ? 0.15 : active ? 1 : 0.55}
        className={active ? 'flow-dash' : undefined}
      />
    )
  }

  const [sx, sy] = trim(sourceX, sourceY, targetX, targetY, NODE_W / 2 - 4, NODE_H / 2 - 4)
  const [tx, ty] = trim(targetX, targetY, sourceX, sourceY, NODE_W / 2 - 4, NODE_H / 2 - 4)
  const dx = tx - sx
  const dy = ty - sy
  const mx = (sx + tx) / 2 - dy * 0.1
  const my = (sy + ty) / 2 + dx * 0.1
  const lx = (sx + 2 * mx + tx) / 4
  const ly = (sy + 2 * my + ty) / 4
  const dash = KIND_DASH[kind]

  return (
    <g opacity={dimmed ? 0.1 : active ? 1 : 0.88}>
      {/* 透明加宽描边：不改变视觉，只扩大关系线的可点击区域 */}
      <path d={`M ${sx} ${sy} Q ${mx} ${my} ${tx} ${ty}`} fill="none"
            stroke="transparent" strokeWidth={22} />
      {/* 纸色描边，让关系线跨过网格时仍然清晰 */}
      <path d={`M ${sx} ${sy} Q ${mx} ${my} ${tx} ${ty}`} fill="none" stroke="#f4f0e6"
            strokeWidth={active ? 7 : 5} opacity="0.95" />
      <path d={`M ${sx} ${sy} Q ${mx} ${my} ${tx} ${ty}`} fill="none" stroke={color}
            strokeWidth={active ? 2.8 : 1.9} strokeDasharray={dash} strokeLinecap="round" />

      {/* 形状标记：矛盾为 ×，互补为 ○，条件类为 ◇ —— 不只靠颜色 */}
      <g stroke={color} fill="none" strokeWidth={active ? 2.2 : 1.6}>
        {kind === 'contradiction' || kind === 'fact' ? (
          <>
            <path d={`M ${lx - 4} ${ly - 4} L ${lx + 4} ${ly + 4}`} />
            <path d={`M ${lx + 4} ${ly - 4} L ${lx - 4} ${ly + 4}`} />
          </>
        ) : kind === 'complementary' ? (
          <circle cx={lx} cy={ly} r={3.4} fill="#fbf8f1" />
        ) : active ? (
          <path d={`M ${lx} ${ly - 3.2} L ${lx + 3.2} ${ly} L ${lx} ${ly + 3.2} L ${lx - 3.2} ${ly} Z`}
                fill="#fbf8f1" />
        ) : null}
      </g>

      {active && (
        <EdgeLabelRenderer>
          <div
            className="edge-label"
            style={{
              color,
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${lx}px, ${ly - 18}px)`,
              pointerEvents: 'none',
            }}
          >
            {KIND_LABEL[kind] ?? kind}
          </div>
        </EdgeLabelRenderer>
      )}
    </g>
  )
}

/* ── 布局 ─────────────────────────────────────────────────── */

function buildLayout(viewpoints: ViewpointItem[], question?: string): { nodes: Node[]; hubEdges: Edge[] } {
  const groups: Record<string, ViewpointItem[]> = {
    support: [], oppose: [], conditional: [], supplement: [],
  }
  for (const v of viewpoints) {
    (groups[v.stance] ?? groups.supplement).push(v)
  }

  const nodes: Node[] = []
  const hubEdges: Edge[] = []

  const pos = new Map<number, { x: number; y: number }>()
  for (const key of STANCE_ORDER) {
    const list = groups[key] ?? []
    const horizontal = key === 'conditional' || key === 'supplement'
    const n = list.length
    // 单一阵营超过 4 个观点时折成两列 / 两行，避免无限拉长导致字号被压缩
    const perLine = n > 4 ? Math.ceil(n / 2) : n
    const total = horizontal
      ? (perLine - 1) * H_GAP + NODE_W
      : (perLine - 1) * V_GAP + NODE_H
    const start = -total / 2

    list.forEach((v, i) => {
      const jitter = (i % 2 === 0 ? 1 : -1) * JITTER
      const second = i >= perLine
      const k = i % perLine
      let x: number
      let y: number
      if (horizontal) {
        x = start + k * H_GAP
        y = (key === 'conditional' ? -TOP_Y : TOP_Y) - NODE_H / 2 + jitter
        if (second) y += key === 'conditional' ? -(NODE_H + 16) : NODE_H + 16
      } else {
        x = (key === 'support' ? SIDE_X : -SIDE_X) - NODE_W / 2 + jitter
        if (second) x += key === 'support' ? NODE_W + 18 : -(NODE_W + 18)
        y = start + k * V_GAP
      }
      pos.set(v.id, { x, y })
    })
  }

  nodes.push({
    id: 'field',
    type: 'field',
    position: { x: -500, y: -500 },
    data: {},
    draggable: false,
    selectable: false,
    zIndex: 0,
  })

  for (const key of STANCE_ORDER) {
    const list = groups[key] ?? []
    if (!list.length) continue
    const ys = list.map((v) => pos.get(v.id)?.y ?? 0)
    const top = Math.min(...ys)
    const bottom = Math.max(...ys) + NODE_H
    let x = -120
    let y = top - 84
    if (key === 'support') x = SIDE_X - 120
    if (key === 'oppose') x = -SIDE_X - 120
    if (key === 'supplement') y = bottom + 30

    nodes.push({
      id: `region-${key}`,
      type: 'region',
      position: { x, y },
      data: { label: REGION_LABEL[key], en: key.toUpperCase(), count: list.length, color: STANCE_COLOR[key] },
      draggable: false,
      selectable: false,
      zIndex: 1,
    })
  }

  nodes.push({
    id: 'hub',
    type: 'hub',
    position: { x: -HUB_SIZE / 2, y: -HUB_SIZE / 2 },
    data: { count: viewpoints.length, question },
    draggable: false,
    selectable: false,
    zIndex: 2,
  })

  for (const key of STANCE_ORDER) {
    const list = groups[key] ?? []
    for (const v of list) {
      const p = pos.get(v.id)
      if (!p) continue
      nodes.push({
        id: String(v.id),
        type: 'viewpoint',
        position: p,
        data: { vp: v, selected: false, related: false, dimmed: false },
        zIndex: 3,
      })

      hubEdges.push({
        id: `hub-${v.id}`,
        source: 'hub',
        target: String(v.id),
        type: 'relation',
        data: { kind: 'hub', active: false, hub: true },
        zIndex: 0,
      })
    }
  }

  return { nodes, hubEdges }
}

/** 证据簇放在不遮挡其他节点的一侧，优先外侧。 */
function placeCluster(
  nodePos: { x: number; y: number },
  obstacles: { x: number; y: number; w: number; h: number }[],
) {
  const candidates = [
    { x: nodePos.x + NODE_W + 18, y: nodePos.y + NODE_H / 2 - CLUSTER_H / 2 },
    { x: nodePos.x - CLUSTER_W - 18, y: nodePos.y + NODE_H / 2 - CLUSTER_H / 2 },
    { x: nodePos.x + NODE_W / 2 - CLUSTER_W / 2, y: nodePos.y - CLUSTER_H - 18 },
    { x: nodePos.x + NODE_W / 2 - CLUSTER_W / 2, y: nodePos.y + NODE_H + 18 },
  ]

  let best = candidates[0]
  let bestScore = Infinity
  for (const c of candidates) {
    let score = 0
    for (const o of obstacles) {
      const ox = Math.max(0, Math.min(c.x + CLUSTER_W, o.x + o.w) - Math.max(c.x, o.x))
      const oy = Math.max(0, Math.min(c.y + CLUSTER_H, o.y + o.h) - Math.max(c.y, o.y))
      score += ox * oy
    }
    // 稍微偏好右侧 / 左侧，保持中心区域干净
    if (score < bestScore - 1) { bestScore = score; best = c }
  }
  return best
}

/* ── 主组件 ───────────────────────────────────────────────── */

export type MapViewCommand =
  | { type: 'fit'; nonce: number }
  | { type: 'stance'; stance: string; nonce: number }

export function ViewpointMap({
  viewpoints, relations, onSelect, selectedId, hiddenKinds, viewCommand, onEvidence, onRelation, question, hideCluster, lensIds,
}: {
  viewpoints: ViewpointItem[]
  relations: RelationItem[]
  onSelect: (v: ViewpointItem | null) => void
  selectedId: number | null
  hiddenKinds?: Set<string>
  viewCommand?: MapViewCommand | null
  onEvidence?: (e: EvidenceItem) => void
  onRelation?: (r: RelationItem) => void
  lensIds?: Set<number> | null
  question?: string
  hideCluster?: boolean
}) {
  const base = useMemo(() => buildLayout(viewpoints, question), [viewpoints, question])
  const [inst, setInst] = useState<ReactFlowInstance | null>(null)
  const [zoom, setZoom] = useState(1)
  const wrapRef = useRef<HTMLDivElement>(null)
  const [isNarrow, setIsNarrow] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 1024,
  )

  useEffect(() => {
    const onResize = () => setIsNarrow(window.innerWidth < 1024)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const nodeTypes = useMemo(() => ({
    viewpoint: ViewpointNode, hub: HubNode, region: RegionNode,
    field: FieldNode, evidence: EvidenceNode,
  }), [])
  const edgeTypes = useMemo(() => ({ relation: RelationEdge }), [])

  const baseEdges = useMemo<Edge[]>(() => {
    // 全局视图不画所有中心连线；只有选中观点时才显示它与中心及相关邻域。
    // 真实关系仍在 relations 中，只是按层级渐进展示。
    const related = new Set<string>()
    if (selectedId != null) {
      related.add(String(selectedId))
      for (const r of relations) {
        if (hiddenKinds?.has(r.kind)) continue
        if (r.from_vp === selectedId) related.add(String(r.to_vp))
        if (r.to_vp === selectedId) related.add(String(r.from_vp))
      }
    }
    const list: Edge[] = selectedId == null ? [] : base.hubEdges.filter(
      (e) => related.has(String(e.target)),
    )
    for (const r of relations) {
      if (hiddenKinds?.has(r.kind)) continue
      list.push({
        id: String(r.id),
        source: String(r.from_vp),
        target: String(r.to_vp),
        type: 'relation',
        data: { kind: r.kind, active: false },
        zIndex: 1,
      })
    }
    return list
  }, [base.hubEdges, relations, hiddenKinds, selectedId])

  const [nodes, setNodes, onNodesChange] = useNodesState(base.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(baseEdges)

  useEffect(() => { setNodes(base.nodes) }, [base.nodes, setNodes])
  useEffect(() => { setEdges(baseEdges) }, [baseEdges, setEdges])

  const relatedIds = useMemo(() => {
    if (selectedId == null) return new Set<number>()
    const s = new Set<number>()
    for (const r of relations) {
      if (hiddenKinds?.has(r.kind)) continue
      if (r.from_vp === selectedId) s.add(r.to_vp)
      if (r.to_vp === selectedId) s.add(r.from_vp)
    }
    return s
  }, [relations, selectedId, hiddenKinds])

  const selectedVp = useMemo(
    () => viewpoints.find((v) => v.id === selectedId) ?? null,
    [viewpoints, selectedId],
  )

  /** 选中观点的证据簇：最多三条，真实材料 */
  const cluster = useMemo(() => {
    if (!selectedVp || isNarrow || hideCluster) return null
    const items = selectedVp.evidence.slice(0, CLUSTER_ROWS)
    if (!items.length) return null
    const node = nodes.find((n) => n.id === String(selectedVp.id))
    if (!node) return null

    const obstacles = nodes
      .filter((n) => n.type === 'viewpoint' && n.id !== String(selectedVp.id))
      .map((n) => ({ x: n.position.x, y: n.position.y, w: NODE_W, h: NODE_H }))
    obstacles.push({ x: -HUB_SIZE / 2, y: -HUB_SIZE / 2, w: HUB_SIZE, h: HUB_SIZE })
    for (const n of nodes.filter((n) => n.type === 'region')) {
      obstacles.push({ x: n.position.x, y: n.position.y, w: 240, h: 66 })
    }

    return {
      pos: placeCluster(node.position, obstacles),
      items,
      total: selectedVp.evidence.length,
      color: STANCE_COLOR[selectedVp.stance] ?? '#665f4f',
    }
  }, [selectedVp, nodes, isNarrow, hideCluster])

  const styledNodes = useMemo(() => {
    const list = nodes.map((n) => {
      if (n.type !== 'viewpoint') return n
      const id = Number(n.id)
      const isSel = selectedId === id
      const isRel = relatedIds.has(id)
      const lensOff = !!lensIds && !lensIds.has(id)
      return {
        ...n,
        zIndex: isSel ? 20 : isRel ? 10 : 3,
        data: {
          ...(n.data as VPData),
          selected: isSel,
          related: isRel,
          dimmed: selectedId != null ? !isSel && !isRel : lensOff,
        },
      }
    })

    if (cluster) {
      list.push({
        id: 'evidence-cluster',
        type: 'evidence',
        position: cluster.pos,
        data: { items: cluster.items, total: cluster.total, color: cluster.color, onEvidence },
        draggable: false,
        selectable: false,
        zIndex: 30,
        // 动态加入的节点在 React Flow 完成测量前会被统一设为 hidden；
        // 证据簇是浮层而非布局节点，显式覆盖，避免不可点击。
        style: { visibility: 'visible' },
      })
    }
    return list
  }, [nodes, selectedId, relatedIds, cluster, onEvidence, lensIds])

  const styledEdges = useMemo(() => {
    const MAJOR = new Set(['contradiction', 'fact', 'premise'])
    const list = edges.map((e) => {
      if (!e.data) return e
      const d = e.data as RelData
      const isHub = d.hub
      const touches = selectedId != null && (e.source === String(selectedId) || e.target === String(selectedId))
      const quietGlobally = selectedId == null && !isHub && !MAJOR.has(d.kind ?? '')
      return {
        ...e,
        data: {
          ...d,
          active: isHub ? touches : touches,
          dimmed: selectedId != null ? !touches : quietGlobally,
        },
        zIndex: touches ? 8 : isHub ? 0 : quietGlobally ? 0 : 1,
      }
    })

    if (cluster && selectedVp) {
      list.push({
        id: 'evidence-link',
        source: String(selectedVp.id),
        target: 'evidence-cluster',
        type: 'relation',
        data: { kind: 'satellite', active: false, satellite: true },
        zIndex: 25,
      })
    }
    return list
  }, [edges, selectedId, cluster, selectedVp])

  /** 桌面上证据卷宗从右侧展开：只在节点会被遮挡时，把「选中 + 相关 + 中心」收进可视区 */
  useEffect(() => {
    if (!inst || selectedId == null) return
    if (typeof window === 'undefined' || window.innerWidth < 1024) return
    const wrap = wrapRef.current
    const node = base.nodes.find((n) => n.id === String(selectedId))
    if (!wrap || !node) return

    const vp = inst.getViewport()
    const screenX = vp.x + (node.position.x + NODE_W / 2) * vp.zoom
    const visibleW = wrap.clientWidth - 468
    if (screenX <= visibleW - 130) return

    const ids = new Set<string>([String(selectedId), 'hub'])
    relatedIds.forEach((id) => ids.add(String(id)))
    const group = base.nodes.filter((n) => ids.has(n.id))
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (const n of group) {
      const w = n.type === 'viewpoint' ? NODE_W : HUB_SIZE
      const h = n.type === 'viewpoint' ? NODE_H : HUB_SIZE
      minX = Math.min(minX, n.position.x)
      maxX = Math.max(maxX, n.position.x + w)
      minY = Math.min(minY, n.position.y)
      maxY = Math.max(maxY, n.position.y + h)
    }
    if (!Number.isFinite(minX)) return

    const bw = Math.max(1, maxX - minX)
    const bh = Math.max(1, maxY - minY)
    const nextZoom = Math.min(vp.zoom, (visibleW - 120) / bw, (wrap.clientHeight - 120) / bh)
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    inst.setViewport(
      { x: visibleW / 2 - cx * nextZoom, y: wrap.clientHeight / 2 - cy * nextZoom, zoom: nextZoom },
      { duration: 600 },
    )
  }, [selectedId, inst, base.nodes, relatedIds])

  /** 收起卷宗后证据簇出现：轻移画布，确保它不被地图边缘裁掉 */
  const lastClusterFor = useRef<number | null>(null)
  useEffect(() => {
    if (!inst || !cluster || !wrapRef.current) {
      if (!cluster) lastClusterFor.current = null
      return
    }
    const key = selectedVp?.id ?? null
    if (key == null || lastClusterFor.current === key) return
    lastClusterFor.current = key

    const wrap = wrapRef.current
    const vp = inst.getViewport()
    const right = vp.x + (cluster.pos.x + CLUSTER_W) * vp.zoom
    const left = vp.x + cluster.pos.x * vp.zoom
    const bottom = vp.y + (cluster.pos.y + CLUSTER_H) * vp.zoom
    const top = vp.y + cluster.pos.y * vp.zoom
    const pad = 14
    let dx = 0
    let dy = 0
    if (right > wrap.clientWidth - pad) dx = wrap.clientWidth - pad - right
    else if (left < pad) dx = pad - left
    if (bottom > wrap.clientHeight - pad) dy = wrap.clientHeight - pad - bottom
    else if (top < pad) dy = pad - top
    if (dx || dy) {
      inst.setViewport({ x: vp.x + dx, y: vp.y + dy, zoom: vp.zoom }, { duration: 420 })
    }
  }, [cluster, inst, selectedVp])

  const fitContent = useCallback((instance: ReactFlowInstance, duration = 600) => {
    const wrap = wrapRef.current
    if (!wrap) return
    const list = base.nodes.filter((n) => n.type === 'viewpoint' || n.type === 'hub' || n.type === 'region')
    if (!list.length) return
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (const n of list) {
      const w = n.type === 'viewpoint' ? NODE_W : n.type === 'region' ? 240 : HUB_SIZE
      const h = n.type === 'viewpoint' ? NODE_H : n.type === 'region' ? 66 : HUB_SIZE
      minX = Math.min(minX, n.position.x)
      maxX = Math.max(maxX, n.position.x + w)
      minY = Math.min(minY, n.position.y)
      maxY = Math.max(maxY, n.position.y + h)
    }
    if (!Number.isFinite(minX)) return
    const pad = 56
    const zoom = Math.min(
      1.02,
      (wrap.clientWidth - pad * 2) / Math.max(1, maxX - minX),
      (wrap.clientHeight - pad * 2) / Math.max(1, maxY - minY),
    )
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    instance.setViewport(
      { x: wrap.clientWidth / 2 - cx * zoom, y: wrap.clientHeight / 2 - cy * zoom, zoom },
      { duration },
    )
  }, [base.nodes])

  /** 小屏 / 工具条：按立场聚焦到某一簇，或回到全图 */
  useEffect(() => {
    if (!inst || !viewCommand) return
    if (viewCommand.type === 'fit') {
      fitContent(inst, 550)
      return
    }
    const list = base.nodes.filter(
      (n) => n.type === 'viewpoint' && (n.data as VPData).vp.stance === viewCommand.stance)
    const wrap = wrapRef.current
    if (!list.length || !wrap) return
    const xs = list.map((n) => n.position.x + NODE_W / 2)
    const ys = list.map((n) => n.position.y + NODE_H / 2)
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2
    const targetZoom = 0.82
    inst.setViewport(
      { x: wrap.clientWidth / 2 - cx * targetZoom, y: wrap.clientHeight / 2 - cy * targetZoom, zoom: targetZoom },
      { duration: 550 },
    )
  }, [viewCommand, inst, base.nodes, fitContent])

  const handleClick: NodeMouseHandler = useCallback((_, node) => {
    if (node.type === 'hub' || node.type === 'evidence') return
    const vp = (node.data as VPData)?.vp
    if (!vp) return
    onSelect(vp)
    // 镜头平滑聚焦到被选观点，卷宗打开后仍保留空间位置感
    if (inst) {
      inst.setCenter(node.position.x + NODE_W / 2, node.position.y + NODE_H / 2, {
        zoom: Math.max(0.86, Math.min(1.08, inst.getZoom())),
        duration: 650,
      })
    }
  }, [onSelect, inst])

  const resetView = useCallback(() => {
    if (inst) fitContent(inst, 600)
  }, [inst, fitContent])

  const centerHub = useCallback(() => {
    if (!inst || !wrapRef.current) return
    inst.setCenter(0, 0, { zoom: Math.max(0.72, inst.getZoom()), duration: 600 })
  }, [inst])

  if (viewpoints.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-paper-0 px-6 text-center">
        <p className="font-display text-[18px] font-bold text-ink-1">这张图还没有观点</p>
        <p className="max-w-[360px] text-[13.5px] leading-[1.8] text-ink-3">
          当前材料不足以归纳出可靠观点。系统不会用模型猜测填满画布。
        </p>
      </div>
    )
  }

  return (
    <div ref={wrapRef} className="map-stage relative h-full w-full overflow-hidden">
      <ReactFlow
        nodes={styledNodes}
        edges={styledEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={handleClick}
        onEdgeClick={(_, edge) => {
          const rel = relations.find((r) => String(r.id) === edge.id)
          if (rel) onRelation?.(rel)
        }}
        onPaneClick={() => onSelect(null)}
        onMoveEnd={(_, vp) => setZoom(vp.zoom)}
        onInit={(instance) => {
          setInst(instance)
          requestAnimationFrame(() => {
            const wrap = wrapRef.current
            if (!wrap) return
            if (isNarrow) {
              instance.setViewport({
                x: wrap.clientWidth / 2,
                y: wrap.clientHeight / 2,
                zoom: 0.74,
              })
            } else {
              fitContent(instance, 0)
            }
          })
        }}
        fitView={false}
        minZoom={0.28}
        maxZoom={1.8}
        nodesDraggable
        nodesConnectable={false}
        elementsSelectable
        proOptions={{ hideAttribution: true }}
        className="bg-transparent"
      >
        <Background variant={BackgroundVariant.Dots} color="rgba(25,23,18,0.11)" gap={30} size={1} />
      </ReactFlow>

      {/* 画布四角：制图注记 */}
      <div className="pointer-events-none absolute left-4 top-3 hidden font-mono text-[11px] tracking-[0.14em] text-ink-4 sm:block">
        PLATE 01 / THE ATLAS OF VIEWPOINTS
      </div>
      <div className="pointer-events-none absolute right-4 top-3 hidden items-center gap-2 font-mono text-[11px] tracking-[0.1em] text-ink-4 sm:flex">
        <span className="h-1.5 w-1.5 rounded-full bg-accent" />
        {viewpoints.length} 个观点 · {relations.length} 条关系
      </div>

      {/* 小屏边缘渐隐：提示画布可以拖动 */}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-5 bg-gradient-to-r from-paper-0 to-transparent xl:hidden" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-5 bg-gradient-to-l from-paper-0 to-transparent xl:hidden" />

      {/* 比例尺与操作提示 */}
      <div className="pointer-events-none absolute bottom-4 left-4 hidden items-center gap-3 sm:flex">
        <span className="flex items-center gap-2">
          <span className="h-2 w-px bg-ink-3" />
          <span className="h-px w-14 bg-ink-3" />
          <span className="h-2 w-px bg-ink-3" />
        </span>
        <span className="font-mono text-[11px] tracking-[0.08em] text-ink-4">示意比例</span>
        <span className="hidden font-mono text-[12px] text-ink-4 xl:inline">
          · 拖动空白平移 · 滚轮缩放
        </span>
      </div>

      {/* 缩放与定位工具条 */}
      <div className={`absolute bottom-[68px] right-3 hidden flex-col items-end gap-2 transition-[right] duration-300 sm:flex xl:bottom-4 ${
        selectedId != null ? 'xl:right-[488px]' : 'xl:right-4'}`}>
        <span className="hidden border border-ink-0/15 bg-paper-1 px-2 py-1 font-mono text-[11px] text-ink-3 sm:block">
          {Math.round(zoom * 100)}%
        </span>
        <div className="map-toolbar">
          <button onClick={() => inst?.zoomIn({ duration: 220 })} title="放大" aria-label="放大"
                  className="icon-btn">+</button>
          <button onClick={() => inst?.zoomOut({ duration: 220 })} title="缩小" aria-label="缩小"
                  className="icon-btn">−</button>
          <button onClick={resetView} title="回到全图" aria-label="回到全图"
                  className="icon-btn text-[14px]">⤢</button>
          <button onClick={centerHub} title="回到核心问题" aria-label="回到核心问题"
                  className="icon-btn text-[13px]">◎</button>
        </div>
      </div>
    </div>
  )
}

/* ── 图例 ─────────────────────────────────────────────────── */

export function MapLegend({
  relations, hidden, onToggle,
}: {
  relations: RelationItem[]
  hidden?: Set<string>
  onToggle?: (kind: string) => void
}) {
  const counts = relations.reduce<Record<string, number>>((m, r) => {
    m[r.kind] = (m[r.kind] ?? 0) + 1
    return m
  }, {})
  const kinds = Object.keys(counts)

  if (kinds.length === 0) {
    return (
      <p className="text-[13px] leading-[1.8] text-ink-3">
        本次研究未生成观点之间的关系。这不代表观点之间没有分歧，
        而是当前材料不足以做出可靠判断。
      </p>
    )
  }

  return (
    <div className="space-y-0.5">
      {kinds.map((k) => {
        const off = hidden?.has(k)
        return (
          <button key={k} onClick={() => onToggle?.(k)}
                  aria-pressed={!off}
                  className={`group flex w-full items-center gap-2.5 py-1.5 text-left transition-opacity ${
                    off ? 'opacity-40' : 'opacity-100'}`}>
            <svg width="28" height="10" className="shrink-0" aria-hidden>
              <line x1="0" y1="5" x2="28" y2="5"
                    stroke={KIND_COLOR[k] ?? '#665f4f'}
                    strokeWidth="1.7" strokeDasharray={KIND_DASH[k]} />
              {k === 'contradiction' || k === 'fact' ? (
                <path d="M11 2L17 8M17 2L11 8" stroke={KIND_COLOR[k]} strokeWidth="1.6" fill="none" />
              ) : k === 'complementary' ? (
                <circle cx="14" cy="5" r="2.6" fill="#fbf8f1" stroke={KIND_COLOR[k]} strokeWidth="1.4" />
              ) : (
                <path d="M14 2.2L16.8 5L14 7.8L11.2 5Z" fill="#fbf8f1" stroke={KIND_COLOR[k]} strokeWidth="1.2" />
              )}
            </svg>
            <span className={`flex-1 text-[13px] ${off ? 'text-ink-4 line-through' : 'text-ink-2'}`}>
              {KIND_LABEL[k] ?? k}
            </span>
            <span className="font-mono text-[11.5px] text-ink-4">{counts[k]}</span>
          </button>
        )
      })}
      <p className="pt-2 font-mono text-[11px] leading-relaxed tracking-[0.02em] text-ink-4">
        点击可隐藏 / 显示该类关系
      </p>
    </div>
  )
}

export function StanceLegend({ viewpoints }: { viewpoints: ViewpointItem[] }) {
  const counts = viewpoints.reduce<Record<string, number>>((m, v) => {
    m[v.stance] = (m[v.stance] ?? 0) + 1
    return m
  }, {})
  return (
    <div className="space-y-1.5">
      {STANCE_ORDER.map((s) => (
        <div key={s} className="flex items-center gap-2.5">
          <span className="h-[9px] w-[9px] rounded-full" style={{ background: STANCE_COLOR[s] }} />
          <span className="flex-1 text-[13px] text-ink-2">{STANCE_LABEL[s]}</span>
          <span className="font-mono text-[11.5px] text-ink-4">{counts[s] ?? 0}</span>
        </div>
      ))}
    </div>
  )
}

export function EvidenceLegend() {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2.5">
        <span className="h-[9px] w-[9px] rounded-full" style={{ background: EV_STATUS_COLOR.supported }} />
        <span className="text-[13px] text-ink-2">有材料支持</span>
      </div>
      <div className="flex items-center gap-2.5">
        <span className="h-[9px] w-[9px] rounded-full border-2"
              style={{ borderColor: EV_STATUS_COLOR.refuted, background: 'transparent' }} />
        <span className="text-[13px] text-ink-2">有材料反驳</span>
      </div>
      <div className="flex items-center gap-2.5">
        <span className="h-[8px] w-[8px] rotate-45" style={{ background: EV_STATUS_COLOR.disputed }} />
        <span className="text-[13px] text-ink-2">存在争议</span>
      </div>
      <div className="flex items-center gap-2.5">
        <span className="h-[2px] w-[9px]" style={{ background: EV_STATUS_COLOR.insufficient }} />
        <span className="text-[13px] text-ink-2">证据不足</span>
      </div>
    </div>
  )
}
