import { useEffect, useRef, useState } from 'react'
import { useParams, Link, useSearchParams, useNavigate } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { ViewpointMap, MapLegend, StanceLegend, EvidenceLegend, type MapViewCommand } from '../components/ViewpointMap'
import { ViewpointPanel } from '../components/ViewpointPanel'
import { ExplorePanel } from '../components/ExplorePanel'
import { ReverseExplorer } from '../components/ReverseExplorer'
import { IdeaArena } from '../components/IdeaArena'
import { WhatIfPanel } from '../components/WhatIfPanel'
import { BlindspotRadar } from '../components/BlindspotRadar'
import { JudgeTour } from '../components/JudgeTour'
import { JourneyReplay, recordJourney, type JourneyEvent } from '../components/JourneyReplay'
import { DecisionExplorer } from '../components/DecisionExplorer'
import { ViewLens } from '../components/ViewLens'
import { exportMapPng, exportReportMd } from '../lib/export' 
import { ReportView } from '../components/ReportView'
import { ReportShare } from '../components/ReportShare'
import { ResearchProgress } from '../components/ResearchProgress'
import { api, type ResearchDetail, type ResearchStatus, type ViewpointItem, type RelationItem, type SourceItem } from '../lib/api'
import { STANCE_COLOR, STANCE_LABEL, KIND_LABEL, KIND_HINT } from '../lib/constants'

type Tab = 'map' | 'report' | 'sources'

const TABS: { k: Tab; label: string; en: string; hint: string }[] = [
  { k: 'map', label: '观点地图', en: 'MAP', hint: '看清观点之间的关系' },
  { k: 'report', label: '研究报告', en: 'REPORT', hint: '条件化判断与争议分析' },
  { k: 'sources', label: '全部材料', en: 'SOURCES', hint: '本次检索到的真实来源' },
]

export default function Research() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [search] = useSearchParams()
  const cachedFrom = search.get('cached')
  const replay = search.get('replay') === '1'

  const [st, setSt] = useState<ResearchStatus | null>(null)
  const [data, setData] = useState<ResearchDetail | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>(() =>
    search.get('share') === '1' || search.get('tab') === 'report' ? 'report' : 'map')
  const [sel, setSel] = useState<ViewpointItem | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)
  const [focusEv, setFocusEv] = useState<{ id: number; nonce: number } | null>(null)
  const [legendOpen, setLegendOpen] = useState(false)
  const [hiddenKinds, setHiddenKinds] = useState<Set<string>>(new Set())
  const [srcFilter, setSrcFilter] = useState<'all' | 'zhihu' | 'web'>('all')
  const [viewCmd, setViewCmd] = useState<MapViewCommand | null>(null)
  const [selRelation, setSelRelation] = useState<RelationItem | null>(null)
  const [arenaOpen, setArenaOpen] = useState(false)
  const [arenaPair, setArenaPair] = useState<{ a: number | null; b: number | null }>({ a: null, b: null })
  const [whatIfOpen, setWhatIfOpen] = useState(false)
  const [whatIfSeed, setWhatIfSeed] = useState('')
  const [radarOpen, setRadarOpen] = useState(false)
  const [tourOpen, setTourOpen] = useState(search.get('tour') === '1' || search.has('tourStep'))
  const [toolNotice, setToolNotice] = useState<string | null>(null)
  const [journeyOpen, setJourneyOpen] = useState(false)
  const [decisionOpen, setDecisionOpen] = useState(false)
  const [lensOpen, setLensOpen] = useState(false)
  const [lensIds, setLensIds] = useState<Set<number> | null>(null)
  const [lensLabel, setLensLabel] = useState('')
  const [toolsOpen, setToolsOpen] = useState(false)
  const openedRef = useRef(false)
  const [justCompleted, setJustCompleted] = useState(false)
  const timer = useRef<number | null>(null)
  const liveKey = useRef('')
  const prevStatus = useRef<string | null>(null)

  async function startConditionResearch(question: string) {
    setToolNotice('正在以新条件发起真实研究…')
    try {
      const r = await api.createResearch(question)
      if (r.error) { setToolNotice(`研究未能开始：${r.error}`); return }
      navigate(`/r/${r.id}`)
    } catch (e: any) {
      setToolNotice(`研究创建失败：${e.message || e}`)
    }
  }

  function tourMap() {
    setArenaOpen(false); setWhatIfOpen(false); setRadarOpen(false)
    setSelRelation(null); setPanelOpen(false); setTab('map')
  }
  function tourArena() {
    if (!data) return
    tourMap()
    const a = data.viewpoints.find((v) => v.stance === 'support') ?? data.viewpoints[0]
    const b = data.viewpoints.find((v) => v.stance === 'oppose')
      ?? data.viewpoints.find((v) => v.id !== a?.id)
    setArenaPair({ a: a?.id ?? null, b: b?.id ?? null })
    setArenaOpen(true)
    recordJourney(id, 'arena', '进入观点对决')
  }
  function tourWhatIf() {
    setArenaOpen(false); setRadarOpen(false); setPanelOpen(false)
    setWhatIfSeed(''); setWhatIfOpen(true)
    recordJourney(id, 'whatif', '进入假设挑战')
  }
  function tourRadar() {
    setArenaOpen(false); setWhatIfOpen(false); setPanelOpen(false)
    setRadarOpen(true)
    recordJourney(id, 'radar', '打开知识盲区雷达')
  }
  function tourReport() {
    setArenaOpen(false); setWhatIfOpen(false); setRadarOpen(false)
    setPanelOpen(false); setTab('report')
    recordJourney(id, 'report', '查看研究报告')
  }

  function openEvidenceById(eid: number) {
    if (!data) return
    for (const v of data.viewpoints) {
      const e = v.evidence.find((x) => x.id === eid)
      if (e) { setSel(v); setPanelOpen(true); setFocusEv({ id: e.id, nonce: Date.now() }); return }
    }
  }
  function openJourneyTool(type: JourneyEvent['type']) {
    setJourneyOpen(false)
    setToolsOpen(false)
    if (type === 'arena') { tourArena(); return }
    if (type === 'whatif') { tourWhatIf(); return }
    if (type === 'radar') { tourRadar(); return }
    if (type === 'decision') { setDecisionOpen(true); recordJourney(id, 'decision', '进入多条件决策'); return }
    if (type === 'lens') { setLensOpen(true); return }
    if (type === 'report') { setTab('report'); setPanelOpen(false) }
  }

  const toggleKind = (kind: string) => setHiddenKinds((prev) => {
    const next = new Set(prev)
    if (next.has(kind)) next.delete(kind)
    else next.add(kind)
    return next
  })

  async function refresh() {
    try {
      const d = await api.research(id)
      setData(d)
      setSel((prev) => (prev ? d.viewpoints.find((v) => v.id === prev.id) ?? prev : prev))
    } catch { /* 刷新失败不影响已展示内容 */ }
  }

  useEffect(() => {
    if (!data || openedRef.current) return
    openedRef.current = true
    recordJourney(id, 'open', `打开研究：${data.research.question.slice(0, 40)}`)
  }, [data, id])

  useEffect(() => {
    let alive = true
    // 先取一次详情：研究进行中也应该显示真实问题与已产生的计数
    api.research(id).then((d) => { if (alive) setData(d) }).catch(() => {})
    if (replay) return
    const poll = async () => {
      try {
        const s = await api.researchStatus(id)
        if (!alive) return
        setSt(s)
        if (s.status === 'done' || s.status === 'failed') {
          const was = prevStatus.current
          prevStatus.current = s.status
          const d = await api.research(id)
          if (!alive) return
          setData(d)
          if (s.status === 'done' && was && was !== 'done') {
            setJustCompleted(true)
            window.setTimeout(() => setJustCompleted(false), 1800)
          }
          return
        }
        prevStatus.current = s.status
        // 研究进行中按真实计数变化拉取详情，供研究过程场景展示已落库数据
        const key = `${s.stage}|${s.subquestion_count}|${s.source_count}|${s.viewpoint_count}`
        if (key !== liveKey.current) {
          liveKey.current = key
          api.research(id).then((d) => { if (alive) setData(d) }).catch(() => {})
        }
        timer.current = window.setTimeout(poll, 2500)
      } catch (e: any) {
        if (alive) setErr(String(e.message || e))
      }
    }
    poll()
    return () => { alive = false; if (timer.current) clearTimeout(timer.current) }
  }, [id])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setSel(null); setPanelOpen(false) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const lock = !!sel && panelOpen && tab === 'map'
    document.body.style.overflow = lock ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [sel, panelOpen, tab])

  useEffect(() => {
    if (data?.research.question) document.title = `${data.research.question} · 知见地图`
  }, [data?.research.question])

  const r = data?.research
  const failed = st?.status === 'failed'
  const shownSt: ResearchStatus | null = replay && data ? {
    id, status: 'running', stage: 'conflicts',
    stage_note: '真实研究数据回放 · 非实时检索', error: null,
    source_count: data.sources.length, viewpoint_count: data.viewpoints.length,
    subquestion_count: data.subquestions.length,
  } : st
  const running = shownSt && shownSt.status !== 'done' && shownSt.status !== 'failed'
  const done = st?.status === 'done' && !!data

  const zhihuCount = data?.sources.filter((s) => s.platform === 'zhihu').length ?? 0
  const webCount = (data?.sources.length ?? 0) - zhihuCount
  const filteredSources = data?.sources.filter((s) =>
    srcFilter === 'all' ? true : srcFilter === 'zhihu' ? s.platform === 'zhihu' : s.platform !== 'zhihu') ?? []
  const srcById = new Map((data?.sources ?? []).map((s) => [s.id, s]))
  const relationSources = (r: RelationItem) => {
    try {
      const ids = JSON.parse(r.basis || '{}')?.shared_source_ids
      if (!Array.isArray(ids)) return []
      const found: SourceItem[] = []
      for (const id of ids) {
        const s = srcById.get(Number(id))
        if (s) found.push(s)
      }
      return found
    } catch { return [] }
  }
  const relFrom = selRelation && data ? data.viewpoints.find((v) => v.id === selRelation.from_vp) : null
  const relTo = selRelation && data ? data.viewpoints.find((v) => v.id === selRelation.to_vp) : null

  const stanceCounts = (data?.viewpoints ?? []).reduce<Record<string, number>>((m, v) => {
    m[v.stance] = (m[v.stance] ?? 0) + 1
    return m
  }, {})
  const focusStance = (stance: string) =>
    setViewCmd({ type: 'stance', stance, nonce: Date.now() })

  function openDecompose() {
    setTab('report')
    window.setTimeout(() => {
      document.getElementById('decompose')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 260)
  }

  return (
    <div className="flex min-h-screen flex-col bg-paper-0 lg:h-screen lg:overflow-hidden">
      {/* ── 工作台顶栏 ── */}
      <header className="sticky top-0 z-40 shrink-0 border-b border-ink-0/15 bg-paper-0/95 backdrop-blur-[8px]">
        <div className="flex items-center gap-3 px-4 py-2.5 sm:gap-4 sm:px-5">
          <Link to="/" className="shrink-0" aria-label="返回首页"><Brand compact /></Link>
          <span className="hidden h-7 w-px bg-ink-0/15 sm:block" />

          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-[15.5px] font-bold leading-tight text-ink-0" title={r?.question}>
              {r?.question || '载入中…'}
            </p>
            <p className="mt-1 hidden font-mono text-[11px] tracking-[0.08em] text-ink-4 sm:block">
              RESEARCH / {id.slice(0, 8).toUpperCase()}
              {r?.created_at ? ` · ${r.created_at.slice(0, 10)}` : ''}
              {cachedFrom ? ` · 复用 ${cachedFrom.slice(0, 10)} 的结果` : ''}
            </p>
          </div>

          <div className="hidden items-center gap-4 font-mono text-[11.5px] text-ink-3 xl:flex">
            <span><b className="text-[13px] text-ink-0">{data?.viewpoints.length ?? st?.viewpoint_count ?? 0}</b> 观点</span>
            <span><b className="text-[13px] text-ink-0">{data ? data.relations.length : '—'}</b> 关系</span>
            <span><b className="text-[13px] text-ink-0">{data?.sources.length ?? st?.source_count ?? 0}</b> 材料</span>
          </div>

          <Link to="/me" className="hidden font-mono text-[12px] tracking-[0.04em] text-ink-2 transition-colors hover:text-accent sm:inline">
            研究空间
          </Link>
          <Link to="/" className="btn btn-outline h-10 min-h-0 px-3.5 text-[13px]">
            新的探索
          </Link>
        </div>
      </header>

      {/* ── 主区 ── */}
      <main className="min-h-0 flex-1 overflow-y-auto lg:overflow-hidden">
        {err && (
          <div className="mx-auto mt-10 max-w-2xl px-6">
            <div className="border-l-2 border-accent bg-accent-soft/50 px-4 py-3 text-[13.5px] text-accent-deep">
              载入失败：{err}
            </div>
          </div>
        )}

        {!st && !err && (
          <div className="flex h-[65vh] items-center justify-center px-6">
            <div className="flex flex-col items-center gap-5 text-center">
              <svg width="86" height="86" viewBox="0 0 86 86" fill="none" aria-hidden>
                <circle cx="43" cy="43" r="32" stroke="rgba(25,23,18,0.16)" strokeWidth="1" />
                <circle cx="43" cy="43" r="32" stroke="#bc4128" strokeWidth="1.2"
                        strokeDasharray="26 175" strokeLinecap="round"
                        className="spin-slow" style={{ transformOrigin: '43px 43px', animationDuration: '3.2s' }} />
                <circle cx="43" cy="43" r="20" stroke="rgba(25,23,18,0.14)" strokeWidth="0.8" strokeDasharray="1 5" />
                <circle cx="43" cy="43" r="5" fill="#16140f" />
                <circle cx="43" cy="43" r="11" stroke="rgba(188,65,40,0.25)" strokeWidth="1" />
              </svg>
              <div>
                <p className="font-display text-[17px] font-bold text-ink-1">正在读取研究状态</p>
                <p className="mt-1.5 font-mono text-[11.5px] tracking-[0.12em] text-ink-4">
                  CONNECTING / 真实接口
                </p>
              </div>
            </div>
          </div>
        )}

        {running && shownSt && (
          <div className="overflow-y-auto">
            <ResearchProgress
              st={shownSt}
              detail={data}
              replay={replay}
              onFinish={() => navigate(replay ? `/r/${id}?tour=1&tourStep=${search.get('tourStep') ?? '1'}` : `/r/${id}`)}
            />
          </div>
        )}

        {failed && (
          <div className="relative mx-auto flex min-h-[calc(100vh-64px)] max-w-[1000px] flex-col justify-center px-5 py-14 sm:px-8">
            <span aria-hidden
                  className="pointer-events-none absolute -right-6 top-1/2 hidden -translate-y-1/2 select-none font-display
                             text-[300px] font-bold leading-none text-ink-0/[0.03] lg:block">断</span>

            <div className="grid gap-10 lg:grid-cols-[1fr_280px] lg:gap-14">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="h-2 w-2 rounded-full bg-accent" />
                  <span className="font-mono text-[11.5px] tracking-[0.14em] text-accent">RESEARCH INTERRUPTED</span>
                </div>
                <h1 className="display mt-5 text-[34px] text-ink-0 sm:text-[40px]">这次研究没有完成。</h1>

                <div className="mt-6 border-l-2 border-accent bg-accent-soft/25 px-4 py-3.5">
                  <p className="font-mono text-[11px] tracking-[0.08em] text-accent">真实失败原因</p>
                  <p className="mt-2 max-w-[560px] text-[13.5px] leading-[1.85] text-ink-2">
                    {st?.error || '未知原因'}
                  </p>
                </div>

                <p className="mt-4 max-w-[560px] text-[13px] leading-[1.9] text-ink-3">
                  系统不会用模拟数据替代真实结果，因此这里只展示真实的失败原因。
                  你可以换一个更具体的问题，或稍后重试。
                </p>

                <div className="mt-7 flex flex-wrap gap-3">
                  <Link to="/" className="btn btn-accent h-11 text-[14px]">换个问题</Link>
                  <Link to="/me" className="btn btn-outline h-11 text-[14px]">查看研究空间</Link>
                </div>
              </div>

              <aside className="self-start border-t border-ink-0/20 pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-1">
                <p className="font-mono text-[11px] tracking-[0.12em] text-ink-4">可以做什么 / NEXT</p>
                <ol className="mt-4 space-y-3.5">
                  {[
                    ['01', '把问题写得更具体：加入人群、时间或预算条件。'],
                    ['02', '换一个更接近事实判断的问题，而不是价值判断。'],
                    ['03', '回到研究空间，查看已完成的研究与材料。'],
                  ].map(([n, text]) => (
                    <li key={n} className="flex gap-2.5">
                      <span className="font-mono text-[11px] text-ink-4">{n}</span>
                      <span className="text-[12.5px] leading-[1.8] text-ink-2">{text}</span>
                    </li>
                  ))}
                </ol>
              </aside>
            </div>
          </div>
        )}

        {done && data && (
          <div className="flex min-h-0 flex-col lg:h-full">
            {/* 标签栏 */}
            <div className="shrink-0 border-b border-ink-0/15 bg-paper-1/55">
              <div className="flex items-stretch gap-1 px-3 sm:px-5">
                {TABS.map((t, i) => (
                  <button key={t.k} onClick={() => { setTab(t.k); if (t.k !== 'map') setPanelOpen(false) }} title={t.hint}
                          className={`group relative flex min-h-[48px] items-baseline gap-2 px-3 text-[14px] transition-colors sm:px-4 ${
                            tab === t.k ? 'text-ink-0' : 'text-ink-3 hover:text-ink-1'}`}>
                    <span className="font-mono text-[11px] tracking-[0.06em] text-ink-4">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className={tab === t.k ? 'font-medium' : ''}>{t.label}</span>
                    <span className="hidden font-mono text-[11px] tracking-[0.06em] text-ink-4 sm:inline">{t.en}</span>
                    {tab === t.k && <span className="absolute inset-x-2 bottom-0 h-[2px] bg-accent" />}
                  </button>
                ))}

                <div className="ml-auto hidden items-center gap-4 pr-1 font-mono text-[11.5px] text-ink-3 md:flex">
                  <span>知乎 {zhihuCount}</span>
                  <span className="h-3 w-px bg-ink-0/15" />
                  <span>全网 {webCount}</span>
                  <span className="h-3 w-px bg-ink-0/15" />
                  <span className="text-moss">真实返回</span>
                </div>
              </div>
            </div>

            {/* 观点地图 */}
            {tab === 'map' && (
              <div className="relative flex min-h-0 flex-1 flex-col xl:flex-row">
                {/* 图例栏 */}
                <aside className="hidden w-[236px] shrink-0 overflow-y-auto border-r border-ink-0/15 bg-paper-1/35 xl:block">
                  <div className="p-4">
                    <div className="flex items-baseline justify-between">
                      <span className="font-mono text-[11px] tracking-[0.12em] text-ink-4">LEGEND</span>
                      <span className="font-mono text-[11px] text-ink-4">01</span>
                    </div>
                    <h2 className="mt-2 font-display text-[20px] font-bold text-ink-0">一张图的读法</h2>
                    <p className="mt-2 text-[12.5px] leading-[1.8] text-ink-3">
                      中心是问题，四周是立场，节点是观点，连线是关系。
                      选中观点可展开证据卷宗。
                    </p>

                    <button onClick={openDecompose}
                            className="group mt-4 w-full border border-ink-0/15 bg-paper-1 p-3 text-left transition-colors hover:border-ink-0/35 hover:bg-paper-0">
                      <span className="font-mono text-[11px] tracking-[0.08em] text-ink-4">研究框架 / FRAME</span>
                      <span className="mt-1.5 block text-[12.5px] leading-snug text-ink-1">
                        问题被拆解为 {data.subquestions.length} 个子问题
                      </span>
                      <span className="mt-1.5 block font-mono text-[11px] text-accent">在报告中查看 →</span>
                    </button>

                    <button onClick={() => { setArenaPair({ a: sel?.id ?? null, b: null }); setArenaOpen(true) }}
                            className="group mt-2 w-full border border-accent/35 bg-accent-soft/25 p-3 text-left transition-colors hover:border-accent hover:bg-accent-soft/45">
                      <span className="font-mono text-[11px] tracking-[0.08em] text-accent">IDEA ARENA / 观点对决</span>
                      <span className="mt-1.5 block text-[12.5px] leading-snug text-ink-1">
                        选两个观点，并置双方证据与成立条件
                      </span>
                      <span className="mt-1.5 block font-mono text-[11px] text-accent">进入对决 →</span>
                    </button>

                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button onClick={() => { setWhatIfSeed(''); setWhatIfOpen(true) }}
                              className="border border-ink-0/15 bg-paper-1 p-2.5 text-left transition-colors hover:border-ochre/60">
                        <span className="font-mono text-[10px] tracking-[0.06em] text-ochre">WHAT IF</span>
                        <span className="mt-1 block text-[11.5px] leading-tight text-ink-2">改变一个条件</span>
                      </button>
                      <button onClick={() => setRadarOpen(true)}
                              className="border border-ink-0/15 bg-paper-1 p-2.5 text-left transition-colors hover:border-indigo/60">
                        <span className="font-mono text-[10px] tracking-[0.06em] text-indigo">RADAR</span>
                        <span className="mt-1 block text-[11.5px] leading-tight text-ink-2">知识盲区</span>
                      </button>
                    </div>

                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {[
                        ['路径', '探索路径', () => setJourneyOpen(true), 'text-indigo'],
                        ['条件', '条件决策', () => setDecisionOpen(true), 'text-ochre'],
                        ['视角', '多视角', () => setLensOpen(true), 'text-indigo'],
                        ['PNG', '导出地图', () => data && exportMapPng(data, data.relations), 'text-moss'],
                        ['MD', '导出报告', () => data && exportReportMd(data), 'text-moss'],
                        ['清除', '清除视角', () => { setLensIds(null); setLensLabel('') }, 'text-ink-3'],
                      ].map(([tag, label, fn, color]) => (
                        <button key={String(label)} onClick={fn as () => void}
                                className="border border-ink-0/15 bg-paper-1 p-2 text-left transition-colors hover:border-ink-0/40">
                          <span className={`font-mono text-[10px] ${String(color)}`}>{String(tag)}</span>
                          <span className="mt-0.5 block text-[11.5px] text-ink-2">{String(label)}</span>
                        </button>
                      ))}
                    </div>
                    {lensIds && (
                      <p className="mt-2 font-mono text-[10px] text-indigo">当前视角：{lensLabel} · {lensIds.size} 个观点高亮</p>
                    )}

                    <div className="mt-4 border-t border-ink-0/12 pt-3">
                      <p className="mb-2 font-mono text-[11px] tracking-[0.1em] text-ink-4">立场 / STANCE</p>
                      <StanceLegend viewpoints={data.viewpoints} />
                    </div>

                    <div className="mt-4 border-t border-ink-0/12 pt-3">
                      <p className="mb-1.5 font-mono text-[11px] tracking-[0.1em] text-ink-4">关系 / RELATION</p>
                      <MapLegend relations={data.relations} hidden={hiddenKinds} onToggle={toggleKind} />
                    </div>

                    <div className="mt-4 border-t border-ink-0/12 pt-3">
                      <p className="mb-2 font-mono text-[11px] tracking-[0.1em] text-ink-4">证据状态 / EVIDENCE</p>
                      <EvidenceLegend />
                    </div>

                    <p className="mt-4 border-t border-ink-0/12 pt-3 text-[11px] leading-[1.75] text-ink-4">
                      中心连线表示观点都在回应同一个问题；关系名称只在选中时出现。
                      连线不等于共同材料证据，是否有共同材料依据见研究报告的「关系依据说明」。
                    </p>
                  </div>
                </aside>

                {/* 地图 */}
                <div className="relative min-h-0 flex-1">
                  <div className="h-[calc(100dvh-166px)] min-h-[460px] lg:h-full lg:min-h-0">
                    <ViewpointMap
                      viewpoints={data.viewpoints}
                      relations={data.relations}
                      onSelect={(v) => {
                        setSel(v)
                        setPanelOpen(!!v)
                        setFocusEv(null)
                        if (v) recordJourney(id, 'viewpoint', `查看观点 V${String(v.idx + 1).padStart(2, '0')}`, v.id)
                      }}
                      lensIds={lensIds}
                      selectedId={sel?.id ?? null}
                      hiddenKinds={hiddenKinds}
                      viewCommand={viewCmd}
                      onRelation={setSelRelation}
                      onEvidence={(e) => {
                        setFocusEv({ id: e.id, nonce: Date.now() })
                        setPanelOpen(true)
                        recordJourney(id, 'evidence', `定位证据 E${e.id}`, e.id)
                      }}
                      question={data.research.question}
                      hideCluster={panelOpen}
                    />
                  </div>

                  <button onClick={() => setToolsOpen(true)}
                          className="absolute right-3 top-3 z-20 border border-ink-0/20 bg-paper-1/95 px-3 py-2 font-mono text-[11px] text-ink-2 xl:hidden">
                    工具 ☰
                  </button>

                  {/* 小屏：按立场快速定位 */}
                  <div className="absolute inset-x-3 bottom-3 z-20 grid grid-cols-6 items-stretch gap-0.5 border border-ink-0/15 bg-paper-1/95 p-1 xl:hidden">
                    <button onClick={() => setViewCmd({ type: 'fit', nonce: Date.now() })}
                            className="min-h-[42px] font-mono text-[11.5px] text-ink-2 hover:text-ink-0">
                      全图
                    </button>
                    <button onClick={() => { setArenaPair({ a: sel?.id ?? null, b: null }); setArenaOpen(true) }}
                            className="min-h-[42px] border-l border-accent/25 font-mono text-[11.5px] text-accent hover:bg-accent-soft/30">
                      对决
                    </button>
                    {(['support', 'supplement', 'oppose', 'conditional'] as const).map((s) => (
                      <button key={s} onClick={() => focusStance(s)}
                              className="flex min-h-[42px] min-w-0 items-center justify-center gap-1 border-l border-ink-0/10 px-0.5 text-[11.5px] text-ink-2 hover:text-ink-0">
                        <span className="h-[6px] w-[6px] shrink-0 rounded-full" style={{ background: STANCE_COLOR[s] }} />
                        <span className="truncate">
                          {s === 'supplement' ? '补充' : s === 'conditional' ? '条件' : STANCE_LABEL[s]}
                        </span>
                        <span className="font-mono text-[10.5px] text-ink-4">{stanceCounts[s] ?? 0}</span>
                      </button>
                    ))}
                  </div>

                  <div className="absolute inset-x-3 bottom-[58px] z-20 grid grid-cols-2 gap-1.5 xl:hidden">
                    <button onClick={() => { setWhatIfSeed(''); setWhatIfOpen(true) }}
                            className="min-h-[38px] border border-ochre/35 bg-paper-1/95 font-mono text-[11px] text-ochre">
                      假设挑战
                    </button>
                    <button onClick={() => setRadarOpen(true)}
                            className="min-h-[38px] border border-indigo/35 bg-paper-1/95 font-mono text-[11px] text-indigo">
                      知识盲区
                    </button>
                  </div>

                  {/* 小屏图例 */}
                  <button onClick={() => setLegendOpen((v) => !v)}
                          aria-expanded={legendOpen}
                          className="absolute right-3 top-9 z-20 flex min-h-[40px] items-center border border-ink-0/20 bg-paper-1 px-3 font-mono text-[11.5px] tracking-[0.04em] text-ink-2 xl:hidden">
                    图例 {legendOpen ? '×' : '≡'}
                  </button>

                  {sel && panelOpen && (
                    <div aria-hidden
                         className="pointer-events-none absolute inset-y-0 right-[480px] z-10 hidden w-14 bg-gradient-to-l from-paper-0 to-transparent lg:block" />
                  )}
                  {legendOpen && (
                    <div className="absolute right-3 top-[72px] z-30 max-h-[62%] w-[270px] overflow-y-auto border border-ink-0/20 bg-paper-1 p-4 shadow-panel xl:hidden">
                      <p className="font-mono text-[11px] tracking-[0.1em] text-ink-4">立场 / STANCE</p>
                      <div className="mt-2"><StanceLegend viewpoints={data.viewpoints} /></div>
                      <p className="mt-4 border-t border-ink-0/12 pt-3 font-mono text-[11px] tracking-[0.1em] text-ink-4">关系 / RELATION</p>
                      <div className="mt-1.5"><MapLegend relations={data.relations} hidden={hiddenKinds} onToggle={toggleKind} /></div>
                      <p className="mt-2 text-[11px] leading-[1.7] text-ink-4">
                        连线不等于共同材料证据；关系依据见报告。
                      </p>
                      <p className="mt-4 border-t border-ink-0/12 pt-3 font-mono text-[11px] tracking-[0.1em] text-ink-4">证据状态 / EVIDENCE</p>
                      <div className="mt-2"><EvidenceLegend /></div>
                    </div>
                  )}
                </div>

                {/* 证据卷宗浮层 */}
                {sel && panelOpen && (
                  <>
                    <div className="fixed inset-0 z-40 bg-ink-0/30 lg:hidden" onClick={() => setSel(null)} />
                    <div className="fixed inset-x-0 bottom-0 z-50 h-[78vh] border-t border-ink-0/25 bg-paper-1
                                    shadow-[0_-24px_60px_-36px_rgba(25,23,18,0.7)] panel-in
                                    lg:absolute lg:inset-y-3 lg:left-auto lg:right-3 lg:h-auto
                                    lg:w-[472px] lg:border lg:shadow-panel">
                      <div aria-hidden className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 bg-ink-0/20 lg:hidden" />
                      <ViewpointPanel
                        vp={sel}
                        rid={id}
                        viewpoints={data.viewpoints}
                        relations={data.relations}
                        onSelect={(v) => { setSel(v); setFocusEv(null) }}
                        onClose={() => setPanelOpen(false)}
                        focusEvidence={focusEv}
                        footer={
                          <>
                            <ExplorePanel rid={id} viewpointId={sel.id} onUpdated={refresh} />
                            <ReverseExplorer rid={id} onUpdated={refresh} />
                          </>
                        }
                      />
                    </div>
                  </>
                )}

                {/* 卷宗收起后：保留选中与证据簇，提示如何重新打开 */}
                {sel && !panelOpen && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-20 z-20 flex justify-center px-4 xl:bottom-5">
                    <button
                      onClick={() => setPanelOpen(true)}
                      className="pointer-events-auto flex min-h-[44px] items-center gap-2.5 border border-ink-0/25 bg-paper-1/95 px-4 shadow-sm transition-colors hover:border-ink-0/50">
                      <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                      <span className="text-[13px] text-ink-2">
                        已收起 V{String(sel.idx + 1).padStart(2, '0')} 卷宗 · 点击地图上的证据可重新打开
                      </span>
                      <span className="font-mono text-[12px] text-accent">展开 →</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 研究报告 */}
            {tab === 'report' && (
              <div className="min-h-0 flex-1 overflow-y-auto">
                <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-5 pb-2 pt-6 sm:px-8">
                  <div className="hidden items-center gap-2 font-mono text-[11px] tracking-[0.1em] text-ink-4 sm:flex">
                    <span className="h-1.5 w-1.5 rounded-full bg-moss" />
                    MODEL SYNTHESIS / 基于真实材料的模型综述
                  </div>
                  <div className="ml-auto flex items-center gap-4">
                    <div className="hidden sm:block">
                      <button onClick={() => setTab('map')} className="btn-quiet text-[13px]">
                        在地图中查看 →
                      </button>
                    </div>
                    {data.report && <ReportShare rid={id} report={data.report} />}
                  </div>
                </div>

                {data.report
                  ? <ReportView
                      report={data.report}
                      relations={data.relations}
                      viewpoints={data.viewpoints}
                      subquestions={data.subquestions}
                      question={data.research.question}
                      rid={id}
                      onSelectViewpoint={(vp) => { setSel(vp); setTab('map') }}
                    />
                  : (
                    <div className="mx-auto max-w-md px-6 py-16">
                      <div className="state text-center">
                        <p className="state-title">本次研究未生成报告</p>
                        <p className="state-body">
                          材料可能不足，或生成阶段中断。已经检索到的观点与材料仍可在
                          观点地图中查看。
                        </p>
                        {data.research.error && (
                          <p className="mt-2 font-mono text-[11.5px] leading-relaxed text-ink-4">
                            {data.research.error}
                          </p>
                        )}
                        <button onClick={() => setTab('map')} className="btn btn-outline mt-4 h-10 text-[13px]">
                          去看观点地图
                        </button>
                      </div>
                    </div>
                  )}
              </div>
            )}

            {/* 全部材料 */}
            {tab === 'sources' && (
              <div className="min-h-0 flex-1 overflow-y-auto">
                <div className="mx-auto max-w-[1280px] px-5 py-8 sm:px-8">
                  <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink-0/20 pb-4">
                    <div>
                      <div className="font-mono text-[11px] tracking-[0.12em] text-ink-4">SOURCE LEDGER / 材料台账</div>
                      <h2 className="display mt-2 text-[26px] text-ink-0">本次研究用到的全部材料</h2>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {([
                        ['all', `全部 ${data.sources.length}`],
                        ['zhihu', `知乎 ${zhihuCount}`],
                        ['web', `全网 ${webCount}`],
                      ] as const).map(([k, label]) => (
                        <button key={k} onClick={() => setSrcFilter(k)}
                                className={`min-h-[36px] border px-3 font-mono text-[12px] tracking-[0.02em] transition-colors ${
                                  srcFilter === k
                                    ? 'border-ink-0 bg-ink-0 text-paper-0'
                                    : 'border-ink-0/20 text-ink-3 hover:border-ink-0/40 hover:text-ink-1'}`}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="mt-3 max-w-[860px] text-[12.5px] leading-[1.9] text-ink-3">
                    以下为本次研究实际检索到的材料，均来自知乎开放平台真实返回，未做改写。
                    材料与问题相关，不代表它能证明任何观点；点赞数不等于可信度。
                  </p>

                  <div className="mt-6 grid gap-px border border-ink-0/15 bg-ink-0/12 sm:grid-cols-2 xl:grid-cols-3">
                    {filteredSources.map((s, i) => (
                      <article key={`${s.url}-${i}`} className="group flex flex-col bg-paper-1 p-4 transition-colors hover:bg-white">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`font-mono text-[11px] tracking-[0.08em] ${
                            s.platform === 'zhihu' ? 'text-moss' : 'text-indigo'}`}>
                            {s.platform === 'zhihu' ? '知乎 / ZHIHU' : '全网 / WEB'}
                          </span>
                          <span className="font-mono text-[11px] text-ink-4">{String(i + 1).padStart(3, '0')}</span>
                        </div>
                        <h3 className="mt-2.5 line-clamp-2 text-[15px] font-medium leading-[1.6] text-ink-0">
                          {s.title || '（无标题）'}
                        </h3>
                        {s.snippet && (
                          <p className="mt-2 line-clamp-3 text-[13px] leading-[1.8] text-ink-3">{s.snippet}</p>
                        )}
                        <div className="mt-auto flex items-end justify-between gap-2 pt-4">
                          <span className="min-w-0 truncate font-mono text-[11px] text-ink-4">
                            {s.author || '作者未提供'}{s.published_at ? ` · ${s.published_at}` : ''}
                            {typeof s.voteup === 'number' ? ` · 赞 ${s.voteup}` : ''}
                          </span>
                          <a href={s.url} target="_blank" rel="noreferrer"
                             className="shrink-0 font-mono text-[11.5px] tracking-[0.02em] text-accent hover:underline">
                            原文 ↗
                          </a>
                        </div>
                      </article>
                    ))}
                  </div>

                  {filteredSources.length === 0 && (
                    <div className="state mt-6 max-w-md">
                      <p className="state-title text-[16px]">该筛选下没有材料</p>
                      <p className="state-body">切换到「全部」查看本次检索到的其他来源。</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 真实研究完成过场：只使用已完成研究的真实计数，短暂出现后回到地图 */}
        {justCompleted && data && (
          <div className="pointer-events-none fixed inset-0 z-[80] flex items-center justify-center bg-paper-0/95">
            <div className="animate-rise relative w-full max-w-[680px] px-6 text-center">
              <div className="mx-auto h-px w-28 bg-accent" />
              <p className="mt-5 font-mono text-[11px] tracking-[0.22em] text-accent">KNOWLEDGE MAP READY</p>
              <h2 className="mt-3 font-display text-[34px] font-bold leading-tight text-ink-0 sm:text-[46px]">
                知识地图已生成
              </h2>
              <p className="mx-auto mt-3 max-w-[560px] text-[14px] leading-[1.8] text-ink-3">
                {data.research.question}
              </p>
              <div className="mx-auto mt-6 flex max-w-[520px] items-stretch justify-center gap-px border border-ink-0/15 bg-ink-0/12">
                {[
                  ['观点', data.viewpoints.length],
                  ['证据', data.viewpoints.reduce((n, v) => n + v.evidence.length, 0)],
                  ['关系', data.relations.length],
                ].map(([k, n]) => (
                  <div key={String(k)} className="flex-1 bg-paper-1 px-4 py-3">
                    <p className="font-mono text-[10.5px] text-ink-4">{k}</p>
                    <p className="mt-1 font-mono text-[24px] tabular-nums text-ink-0">{n}</p>
                  </div>
                ))}
              </div>
              <p className="mt-4 font-mono text-[11px] tracking-[0.08em] text-ink-4">正在进入探索空间…</p>
            </div>
          </div>
        )}

        {/* 关系检视：点击地图连线后展示真实类型、解释、共同材料与双方主张 */}
        {selRelation && data && (
          <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink-0/35 sm:items-center sm:p-4"
               onClick={() => setSelRelation(null)}>
            <div className="max-h-[84vh] w-full max-w-[560px] overflow-y-auto border border-ink-0/25 bg-paper-1 p-5 shadow-panel"
                 onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] tracking-[0.12em] text-ink-4">RELATION / 观点关系</p>
                  <h3 className="mt-2 font-display text-[22px] font-bold text-ink-0">
                    {KIND_LABEL[selRelation.kind] ?? selRelation.kind}
                  </h3>
                  <p className="mt-1 text-[12.5px] leading-[1.7] text-ink-3">
                    {KIND_HINT[selRelation.kind] ?? '模型识别的观点关系'}
                  </p>
                </div>
                <button onClick={() => setSelRelation(null)} aria-label="关闭关系检视"
                        className="flex h-9 w-9 shrink-0 items-center justify-center border border-ink-0/20 text-[18px] text-ink-2 hover:border-ink-0 hover:bg-paper-2">
                  ×
                </button>
              </div>

              <p className="mt-4 border-l-2 border-accent/60 pl-3 text-[13px] leading-[1.85] text-ink-2">
                {selRelation.explanation}
              </p>

              <div className="mt-4 grid gap-px border border-ink-0/12 bg-ink-0/12 sm:grid-cols-2">
                {[relFrom, relTo].map((v, i) => v && (
                  <button key={v.id} onClick={() => { setSel(v); setPanelOpen(true); setSelRelation(null) }}
                          className="bg-paper-1 p-3 text-left transition-colors hover:bg-paper-0">
                    <span className="font-mono text-[10.5px] tracking-[0.08em] text-ink-4">
                      {i === 0 ? 'FROM / 观点 A' : 'TO / 观点 B'} · V{String(v.idx + 1).padStart(2, '0')}
                    </span>
                    <span className="mt-1.5 block text-[12.5px] leading-[1.65] text-ink-1">{v.claim}</span>
                    <span className="mt-1 block font-mono text-[10.5px]" style={{ color: STANCE_COLOR[v.stance] }}>
                      {STANCE_LABEL[v.stance] ?? v.stance} · {v.evidence.length} 条证据
                    </span>
                  </button>
                ))}
              </div>

              <div className="mt-4 border-t border-ink-0/15 pt-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-[11px] tracking-[0.1em] text-ink-4">EVIDENCE BASIS / 关系依据</span>
                  <span className="font-mono text-[10.5px] text-ink-4">
                    {relationSources(selRelation).length > 0
                      ? `共同材料 ${relationSources(selRelation).length} 条`
                      : '无共同材料'}
                  </span>
                </div>
                {relationSources(selRelation).length > 0 ? (
                  <div className="mt-2 space-y-1.5">
                    {relationSources(selRelation).slice(0, 4).map((s, i) => (
                      <a key={`${s.id}-${i}`} href={s.url} target="_blank" rel="noreferrer"
                         className="flex items-start gap-2 border border-ink-0/10 bg-paper-0/50 p-2 text-[11.5px] leading-[1.6] text-ink-2 hover:border-ink-0/30">
                        <span className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-moss" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{s.title || s.url}</span>
                          <span className="mt-0.5 block font-mono text-[10px] text-ink-4">原文 ↗</span>
                        </span>
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 border border-ochre/30 bg-ochre-soft/30 p-2.5 text-[11.5px] leading-[1.7] text-ochre">
                    这条关系仅基于双方主张的模型分析，没有共同材料依据；不代表已被证据证明。
                  </p>
                )}
              </div>

              <button onClick={() => {
                  setArenaPair({ a: selRelation.from_vp, b: selRelation.to_vp })
                  setArenaOpen(true)
                  setSelRelation(null)
                }}
                className="btn btn-ink mt-4 h-10 w-full text-[12.5px]">
                在观点对决中并置对照 →
              </button>
            </div>
          </div>
        )}

        {toolsOpen && data && (
          <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink-0/45 xl:hidden" onClick={() => setToolsOpen(false)}>
            <div className="w-full border-t border-ink-0/30 bg-paper-1 p-4" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] tracking-[0.12em] text-accent">EXPLORE TOOLS / 探索工具</span>
                <button onClick={() => setToolsOpen(false)} className="font-mono text-[11px] text-ink-4">关闭</button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {[
                  ['探索路径', () => openJourneyTool('open')],
                  ['条件决策', () => openJourneyTool('decision')],
                  ['多视角', () => openJourneyTool('lens')],
                  ['知识盲区', () => openJourneyTool('radar')],
                  ['导出地图 PNG', () => exportMapPng(data, data.relations)],
                  ['导出报告 MD', () => exportReportMd(data)],
                ].map(([label, fn]) => (
                  <button key={String(label)} onClick={fn as () => void}
                          className="min-h-[44px] border border-ink-0/15 bg-paper-0 px-3 text-left text-[12.5px] text-ink-2">
                    {String(label)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {journeyOpen && data && (
          <JourneyReplay
            rid={id}
            detail={data}
            onClose={() => setJourneyOpen(false)}
            onOpenViewpoint={(vid) => {
              const v = data.viewpoints.find((x) => x.id === vid)
              if (v) { setSel(v); setPanelOpen(true); setJourneyOpen(false) }
            }}
            onOpenEvidence={openEvidenceById}
            onTool={openJourneyTool}
          />
        )}

        {decisionOpen && data && (
          <DecisionExplorer
            detail={data}
            onClose={() => setDecisionOpen(false)}
            onContinue={(q) => { setDecisionOpen(false); startConditionResearch(q) }}
          />
        )}

        {lensOpen && data && (
          <ViewLens
            detail={data}
            active={lensIds}
            onClose={() => setLensOpen(false)}
            onApply={(ids, label) => { setLensIds(ids); setLensLabel(label); setLensOpen(false); recordJourney(id, 'lens', `切换视角：${label}`) }}
            onClear={() => { setLensIds(null); setLensLabel(''); setLensOpen(false) }}
          />
        )}

        {tourOpen && data && (
          <JudgeTour
            detail={data}
            onMap={tourMap}
            onArena={tourArena}
            onWhatIf={tourWhatIf}
            onRadar={tourRadar}
            onReport={tourReport}
            onExit={() => { setTourOpen(false); tourMap() }}
            onReplay={() => navigate(`/r/${id}?replay=1&tourStep=1`)}
            initialStep={Number(search.get('tourStep') ?? 0)}
          />
        )}

        {whatIfOpen && data && (
          <WhatIfPanel
            detail={data}
            initialCondition={whatIfSeed}
            onClose={() => setWhatIfOpen(false)}
            onContinue={(question) => { setWhatIfOpen(false); startConditionResearch(question) }}
          />
        )}

        {radarOpen && data && (
          <BlindspotRadar
            detail={data}
            onClose={() => setRadarOpen(false)}
            onSelect={(v) => { setSel(v); setPanelOpen(true) }}
            onChallenge={(condition) => { setWhatIfSeed(condition); setWhatIfOpen(true) }}
          />
        )}

        {arenaOpen && data && (
          <IdeaArena
            viewpoints={data.viewpoints}
            relations={data.relations}
            sources={data.sources}
            initialA={arenaPair.a}
            initialB={arenaPair.b}
            onClose={() => setArenaOpen(false)}
            onSelect={(v) => {
              setSel(v); setPanelOpen(true); setArenaOpen(false)
            }}
          />
        )}
        {toolNotice && (
          <div className="fixed bottom-4 left-1/2 z-[80] w-[calc(100%-2rem)] max-w-[420px] -translate-x-1/2 border border-ochre/40 bg-paper-1 px-3 py-2 text-[12px] leading-[1.7] text-ochre shadow-panel">
            {toolNotice}
            <button onClick={() => setToolNotice(null)} className="float-right ml-2 font-mono text-[11px] text-ink-4">×</button>
          </div>
        )}
      </main>
    </div>
  )
}
