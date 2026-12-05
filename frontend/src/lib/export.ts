import type { RelationItem, ResearchDetail } from './api'
import { KIND_COLOR, RELATION_LABEL, STANCE_COLOR, STANCE_LABEL } from './constants'

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c] || c))
}

function wrap(text: string, max: number) {
  const out: string[] = []
  for (let i = 0; i < text.length; i += max) out.push(text.slice(i, i + max))
  return out.slice(0, 3)
}

function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

/** 用真实观点与关系绘制可下载的地图 PNG。 */
export function exportMapPng(detail: ResearchDetail, relations: RelationItem[]) {
  const vps = detail.viewpoints
  const groups: Record<string, typeof vps> = { support: [], oppose: [], conditional: [], supplement: [] }
  for (const v of vps) (groups[v.stance] ?? groups.supplement).push(v)
  const pos = new Map<number, { x: number; y: number }>()
  const cols: [string, number][] = [['support', 120], ['supplement', 480], ['conditional', 840], ['oppose', 1200]]
  for (const [k, cx] of cols) {
    groups[k].forEach((v, i) => pos.set(v.id, { x: cx, y: 170 + i * 120 }))
  }
  const W = 1520
  const H = Math.max(900, 220 + Math.max(...Object.values(groups).map((g) => g.length), 0) * 120)
  const lines = relations.map((r) => {
    const a = pos.get(r.from_vp), b = pos.get(r.to_vp)
    if (!a || !b) return ''
    return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${KIND_COLOR[r.kind] || '#665f4f'}" stroke-width="1.6" opacity="0.7" />`
  }).join('')
  const nodes = vps.map((v) => {
    const p = pos.get(v.id)
    if (!p) return ''
    const c = STANCE_COLOR[v.stance] ?? '#665f4f'
    const text = wrap(v.claim, 15).map((t, i) => `<text x="${p.x - 104}" y="${p.y - 22 + i * 19}" font-size="15" fill="#191710">${esc(t)}</text>`).join('')
    return `<g><rect x="${p.x - 112}" y="${p.y - 52}" width="224" height="104" fill="#fffdf7" stroke="${c}" stroke-opacity="0.45"/><rect x="${p.x - 112}" y="${p.y - 52}" width="4" height="104" fill="${c}"/><text x="${p.x - 100}" y="${p.y - 36}" font-size="12" fill="${c}" font-family="monospace">V${String(v.idx + 1).padStart(2, '0')} · ${esc(STANCE_LABEL[v.stance] || v.stance)}</text>${text}<text x="${p.x - 100}" y="${p.y + 43}" font-size="12" fill="#6b665b" font-family="monospace">${v.evidence.length} 条证据</text></g>`
  }).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#f4f0e6"/><text x="40" y="56" font-size="30" font-weight="bold" fill="#191710">InsightMap · ${esc(detail.research.question.slice(0, 28))}</text><text x="40" y="88" font-size="15" fill="#6b665b" font-family="monospace">${vps.length} 观点 · ${vps.reduce((n, v) => n + v.evidence.length, 0)} 证据 · ${relations.length} 关系 · 真实研究 ${detail.research.id.slice(0, 8)}</text>${lines}${nodes}</svg>`
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  const img = new Image()
  img.onload = () => {
    const canvas = document.createElement('canvas')
    canvas.width = W; canvas.height = H
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#f4f0e6'; ctx.fillRect(0, 0, W, H)
    ctx.drawImage(img, 0, 0)
    canvas.toBlob((blob) => { if (blob) download(blob, `insightmap-${detail.research.id.slice(0, 8)}.png`) }, 'image/png')
    URL.revokeObjectURL(url)
  }
  img.src = url
}

/** 用真实报告内容导出 Markdown，不补写未生成内容。 */
export function exportReportMd(detail: ResearchDetail) {
  const r = detail.report
  if (!r) { alert('本次研究没有可导出的报告。'); return }
  const lines = [
    `# InsightMap 研究报告 · ${detail.research.question}`, '',
    `研究 ID：${detail.research.id}　时间：${String(detail.research.created_at).slice(0, 19)}`,
    `当前数据库：真实材料 ${detail.sources.length} 条 / 观点 ${detail.viewpoints.length} 个 / 关系 ${detail.relations.length} 条（报告生成时统计见 _meta）`, '',
    ...(r.status && !r.summary ? [
      '## 报告生成状态',
      `状态：${r.status}`,
      `原因：${r.reason || '模型未返回完整报告结构'}`,
      ...(r.required ? [`要求：${r.required}`] : []),
      '',
    ] : []),
    '## 摘要', r.summary || r.overview || '（本次没有生成可导出的摘要）', '',
    '## 主要发现',
    ...(r.main_findings || []).map((f, i) => `${i + 1}. ${f.point}\n   依据：${f.basis}\n   置信：${f.confidence}`), '',
    '## 争议分析', r.disagreement_analysis || '（无争议分析）', '',
    '## 条件化判断',
    ...(r.conditional_judgements || []).map((c, i) => `### ${i + 1}. ${c.condition}\n建议：${c.suggestion}\n提醒：${c.caveat}`), '',
    '## 证据不足',
    ...(r.insufficient_evidence || []).map((x) => `- ${x}`), '',
    '## 模型说明', r.model_analysis_note || '（无额外说明）', '',
    '> 报告由真实材料归纳，可能存在错误；请点击原文自行核实。',
  ]
  download(new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' }),
    `insightmap-report-${detail.research.id.slice(0, 8)}.md`)
}

export function relationSummary(relations: RelationItem[]) {
  const m: Record<string, number> = {}
  for (const r of relations) m[r.kind] = (m[r.kind] ?? 0) + 1
  return Object.entries(m).map(([k, n]) => `${RELATION_LABEL[k] ?? k} ${n}`).join(' · ')
}
