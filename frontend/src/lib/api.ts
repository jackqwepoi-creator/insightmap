/** 后端接口封装。失败一律抛出真实错误，不在前端伪造任何数据。 */

export interface Capabilities {
  zhihu_search: boolean
  zhihu_global_search: boolean
  hot_list?: boolean
  zhida?: boolean
  llm: boolean
  notes: string[]
}

export interface HotItem {
  title: string
  url: string
  summary: string | null
}

export interface SourceItem {
  id?: number
  platform: string
  title: string | null
  url: string
  author: string | null
  published_at: string | null
  snippet: string | null
  content_kind: string
  voteup: number | null
  comment_cnt: number | null
}

export interface EvidenceItem {
  id: number
  viewpoint_id: number
  source_id: number
  relation: string
  quote: string | null
  note: string | null
  source: SourceItem | null
}

export interface ViewpointItem {
  id: number
  idx: number
  claim: string
  stance: string
  scope: string | null
  conditions: string | null
  evidence_status: string
  origin: string
  merged_from: number | null
  evidence: EvidenceItem[]
}

export interface RelationItem {
  id: number
  from_vp: number
  to_vp: number
  kind: string
  explanation: string
  basis?: string | null
}

export interface SubQuestion {
  id: number
  idx: number
  text: string
  rationale: string | null
  keywords: string[]
}

export interface ReportData {
  status?: string
  reason?: string
  required?: string
  summary?: string
  overview?: string
  main_findings?: { point: string; basis: string; confidence: string }[]
  disagreement_analysis?: string
  conditional_judgements?: { condition: string; suggestion: string; caveat: string }[]
  insufficient_evidence?: string[]
  model_analysis_note?: string
  further_questions?: string[]
  _meta?: {
    source_count: number
    zhihu_count: number
    web_count: number
    viewpoint_count: number
    relation_count: number
    core_disagreement: string | null
    consensus: string[]
    generated_at: string
  }
}

export interface ResearchDetail {
  research: {
    id: string
    question: string
    status: string
    stage: string | null
    stage_note: string | null
    error: string | null
    source_count: number
    created_at: string
  }
  subquestions: SubQuestion[]
  sources: SourceItem[]
  viewpoints: ViewpointItem[]
  relations: RelationItem[]
  report: ReportData | null
}

export interface ResearchStatus {
  id: string
  status: string
  stage: string | null
  stage_note: string | null
  error: string | null
  source_count: number
  viewpoint_count: number
  subquestion_count: number
}

export interface ResearchListItem {
  id: string
  question: string
  status: string
  stage: string | null
  source_count: number
  created_at: string
}

/** 发布沙箱的分享码需要随每个 API 请求发送；首次进入后暂存在会话中，
 *  这样 SPA 内跳转（如进入研究空间）也不会丢失访问凭证。 */
function shareCode(): string | null {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('sharecode')
    if (fromUrl) {
      sessionStorage.setItem('insightmap_sharecode', fromUrl)
      return fromUrl
    }
    return sessionStorage.getItem('insightmap_sharecode')
  } catch {
    return null
  }
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const code = shareCode()
  const url = code ? `${path}${path.includes('?') ? '&' : '?'}sharecode=${encodeURIComponent(code)}` : path
  const res = await fetch(url, init)
  const text = await res.text()
  let body: any = null
  try { body = text ? JSON.parse(text) : null } catch { /* 保留原文 */ }
  if (!res.ok) {
    throw new Error(body?.detail || body?.error || `${res.status} ${text.slice(0, 160)}`)
  }
  return body as T
}

export const api = {
  meta: () => req<{ name: string; slogan: string; capabilities: Capabilities }>('/api/meta'),

  health: () => req<{ status: string; research_ready: boolean; capabilities: Capabilities }>('/api/health'),

  hot: (limit = 8) =>
    req<{ ok: boolean; items: HotItem[]; error?: string }>(`/api/hot?limit=${limit}`),

  history: (limit = 6) =>
    req<{ items: ResearchListItem[] }>(`/api/research?limit=${limit}`),

  createResearch: (question: string, force = false) =>
    req<{
      id: string; status: string; stage_note: string | null; error: string | null
      cached?: boolean; origin_question?: string; origin_created_at?: string
    }>(
      '/api/research',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, force }),
      },
    ),

  researchStatus: (id: string) => req<ResearchStatus>(`/api/research/${id}/status`),

  research: (id: string) => req<ResearchDetail>(`/api/research/${id}`),

  list_favorites: () => req<{ items: FavoriteItem[] }>('/api/favorites'),

  searchPreview: (q: string, scope: 'zhihu' | 'web' = 'zhihu', count = 5) =>
    req<{ ok: boolean; count: number; items: SourceItem[]; disclaimer: string }>(
      `/api/search/preview?q=${encodeURIComponent(q)}&scope=${scope}&count=${count}`,
    ),
}

export interface ExploreAction { key: string; label: string }

export interface ExploreFinding {
  point: string
  quote: string | null
  source_ids: number[]
  relation: string
}

export interface ExploreResult {
  ok: boolean
  action: string
  action_label: string
  keywords: string[]
  new_source_count: number
  evidence_added?: number
  answer: string | null
  findings: ExploreFinding[]
  new_viewpoints: { claim: string; stance?: string; source_ids?: number[] }[]
  note: string | null
  evidence_status?: string
  search_errors?: string[]
}

export const exploreApi = {
  actions: () => req<{ actions: ExploreAction[] }>('/api/explore/actions'),

  run: (rid: string, viewpointId: number, action: string) =>
    req<ExploreResult>(`/api/research/${rid}/explore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ viewpoint_id: viewpointId, action }),
    }),

  cacheStats: () =>
    req<{ cached_questions: number; total_hits: number; saved_llm_calls: number }>(
      '/api/cache/stats'),
}

export interface WhatIfItem {
  viewpoint_id: number
  claim: string
  why: string
  evidence_ids: number[]
  direction?: string
  confidence?: 'high' | 'medium' | 'low'
}

export interface WhatIfResult {
  ok: boolean
  condition: string
  question: string
  condition_analysis: string | null
  impacted_viewpoints: WhatIfItem[]
  still_applicable: WhatIfItem[]
  needs_research: string[]
  evidence_note: string
  model_inference: boolean
  method: string
  source_count: number
}

export interface ReverseResult {
  ok: boolean
  action_label: string
  keywords: string[]
  new_source_count: number
  evidence_added?: number
  analysis: string | null
  counter: { point: string; quote: string | null; source_ids: number[] }[]
  premises: string[]
  blindspots: string[]
  biases: { type: string; explanation: string; source_ids: number[] }[]
  balanced_note: string | null
  new_viewpoints?: { id?: number; claim: string; stance?: string; source_ids?: number[] }[]
  new_viewpoint_count?: number
  merged_viewpoint_count?: number
  target_viewpoint_id?: number | null
  note: string | null
  search_errors?: string[]
}

export const whatIfApi = {
  run: (rid: string, condition: string) =>
    req<WhatIfResult>(`/api/research/${rid}/whatif`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ condition }),
    }),
}

export const reverseApi = {
  run: (rid: string, claim: string) =>
    req<ReverseResult>(`/api/research/${rid}/reverse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ claim }),
    }),
}

export interface AssistResult {
  ok: boolean
  answer: string
  model: string
  based_on_existing_materials: boolean
  evidence_ids: number[]
  note: string
}

export const assistApi = {
  explain: (rid: string, viewpointId: number) =>
    req<AssistResult>(`/api/research/${rid}/assist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ viewpoint_id: viewpointId }),
    }),
}

export interface FavoriteItem {
  key: string
  research_id: string
  kind: string
  item: Record<string, unknown>
  created_at: string
}

export const favoriteApi = {
  toggle: (kind: string, item: Record<string, unknown>, researchId: string) =>
    req<{ ok: boolean; action: 'added' | 'removed' }>(`/api/favorites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind, item: { ...item, id: item.id ?? item.id_ ?? '' },
        research_id: researchId,
      }),
    }),

  list: () => req<{ items: FavoriteItem[] }>('/api/favorites'),
}

export const feedbackApi = {
  submit: (body: {
    research_id: string
    target_type: string
    target_id: string
    kind: string
    note?: string
  }) =>
    req<{ ok: boolean }>(`/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  list: (limit = 50) =>
    req<{ items: Record<string, unknown>[] }>(`/api/feedback?limit=${limit}`),
}
