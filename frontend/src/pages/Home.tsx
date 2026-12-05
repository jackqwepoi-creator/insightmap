import { useEffect, useRef, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { AtlasBackdrop } from '../components/AtlasBackdrop'
import { MapPreview } from '../components/MapPreview'
import { api, exploreApi, type Capabilities, type HotItem, type ResearchDetail, type ResearchListItem, type SourceItem } from '../lib/api'
import { ResearchProcessStage } from '../components/ResearchProcessStage'
import { SearchContrastStage } from '../components/SearchContrastStage'

const RECOMMENDED = [
  { q: 'AI 编程工具普及后，零基础的人还有必要学习编程吗？', tag: '技术', color: '#4b5478' },
  { q: '大学生应该考研还是直接就业？', tag: '教育', color: '#3f6349' },
  { q: '买笔记本电脑应该优先考虑性能还是续航？', tag: '消费', color: '#8a6114' },
  { q: '每天喝咖啡对健康有好处吗？', tag: '健康', color: '#a2402c' },
]

const VALUE_CHAIN = ['拆解问题', '发现多方观点', '追踪证据', '生成可探索的地图']

function SectionHead({
  index, title, note, id,
}: { index: string; title: string; note?: string; id?: string }) {
  return (
    <div id={id} className="flex flex-col gap-3 border-b border-ink-0/20 pb-4 md:flex-row md:items-end md:justify-between md:gap-8">
      <div className="flex flex-col gap-1.5 md:flex-row md:items-baseline md:gap-4">
        <span className="section-index">{index}</span>
        <h2 className="display text-[28px] text-ink-0 md:text-[34px]">{title}</h2>
      </div>
      {note && <p className="max-w-[440px] text-[13.5px] leading-[1.8] text-ink-3">{note}</p>}
    </div>
  )
}

export default function Home() {
  const navigate = useNavigate()
  const [caps, setCaps] = useState<Capabilities | null>(null)
  const [hot, setHot] = useState<HotItem[]>([])
  const [hotErr, setHotErr] = useState<string | null>(null)
  const [hotLoading, setHotLoading] = useState(true)
  const [history, setHistory] = useState<ResearchListItem[]>([])
  const [sampleDetail, setSampleDetail] = useState<ResearchDetail | null>(null)
  const [saved, setSaved] = useState<number | null>(null)

  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'warn' | 'info'; text: string } | null>(null)

  const [preview, setPreview] = useState<SourceItem[] | null>(null)
  const [previewQ, setPreviewQ] = useState<string | null>(null)
  const [previewErr, setPreviewErr] = useState<string | null>(null)

  const inputRef = useRef<HTMLTextAreaElement>(null)
  const previewRef = useRef<HTMLDivElement>(null)

  const llmReady = caps?.llm ?? false
  const sampleDone = history.find((h) => h.status === 'done')
  const reload = () => { api.history(4).then((r) => setHistory(r.items)).catch(() => {}) }

  useEffect(() => {
    document.title = '知见地图 InsightMap · 让复杂问题不再只有一个 AI 答案'
    api.meta().then((m) => setCaps(m.capabilities)).catch(() => {})
    api.hot(6)
      .then((r) => (r.ok ? setHot(r.items) : setHotErr(r.error || '热榜获取失败')))
      .catch((e) => setHotErr(String(e.message || e)))
      .finally(() => setHotLoading(false))
    exploreApi.cacheStats().then((s) => setSaved(s.saved_llm_calls)).catch(() => {})
    reload()
  }, [])

  useEffect(() => {
    if (!sampleDone) return
    let alive = true
    api.research(sampleDone.id)
      .then((d) => { if (alive) setSampleDetail(d) })
      .catch(() => {})
    return () => { alive = false }
  }, [sampleDone?.id])

  async function startResearch() {
    const question = q.trim()
    if (question.length < 4) { setNotice({ kind: 'warn', text: '请先写下一个至少 4 个字的问题。' }); return }
    setBusy(true); setNotice(null)
    try {
      const r = await api.createResearch(question)
      reload()
      if (r.error) setNotice({ kind: 'warn', text: `研究未能开始：${r.error}` })
      else if (r.cached) navigate(`/r/${r.id}?cached=${encodeURIComponent(r.origin_created_at || '')}`)
      else navigate(`/r/${r.id}`)
    } catch (e: any) {
      setNotice({ kind: 'warn', text: `创建失败：${e.message || e}` })
    } finally { setBusy(false) }
  }

  async function runPreview() {
    const question = q.trim()
    if (question.length < 2) { setNotice({ kind: 'warn', text: '请先输入要检索的问题。' }); return }
    setBusy(true); setPreviewErr(null); setPreview(null); setNotice(null)
    try {
      const r = await api.searchPreview(question, 'zhihu', 4)
      setPreview(r.items); setPreviewQ(question)
      if (r.items.length === 0) setPreviewErr('本次检索没有返回结果，请更换关键词。')
      setTimeout(() => previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
    } catch (e: any) {
      const msg = String(e.message || e)
      setPreviewErr(msg.startsWith('检索失败') ? msg : `检索失败：${msg}`)
      setTimeout(() => previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
    } finally { setBusy(false) }
  }

  function startTour() {
    if (!sampleDone) { setNotice({ kind: 'info', text: '真实样例还在载入，请稍后再试。' }); return }
    navigate(`/r/${sampleDone.id}?tour=1`)
  }

  function pickQuestion(text: string) {
    setQ(text)
    inputRef.current?.focus()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="min-h-screen bg-paper-0 text-ink-0">
      {/* ── 顶栏 ── */}
      <header className="sticky top-0 z-40 border-b border-ink-0/15 bg-paper-0/92 backdrop-blur-[8px]">
        <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between gap-6 px-5 sm:px-8 lg:px-10">
          <Link to="/" aria-label="返回知见地图首页"><Brand /></Link>

          <nav className="hidden items-center gap-8 lg:flex">
            {[
              ['研究如何发生', '#process'],
              ['与 AI 搜索的差别', '#difference'],
              ['此刻被讨论', '#hot'],
            ].map(([label, href]) => (
              <a key={href} href={href}
                 className="text-[14px] text-ink-2 transition-colors hover:text-accent">
                {label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-3 sm:gap-5">
            <span className="hidden items-center gap-2 text-[12.5px] text-ink-3 md:inline-flex"
                  title={caps?.notes?.join('；') || undefined}>
              <span className={`h-[7px] w-[7px] rounded-full ${caps == null ? 'bg-ink-5' : llmReady ? 'bg-moss' : 'bg-ochre'}`} />
              {caps == null ? '能力检测中' : llmReady ? '知乎开放平台已接入' : '部分能力待接入'}
            </span>
            <span className="hidden font-mono text-[10.5px] text-ink-4 lg:inline"
                  title="当前为共享演示环境，研究、收藏与反馈可能被其他访问者看到；请勿输入个人信息。">
              公开演示环境
            </span>
            <Link to="/me" className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap text-[14px] text-ink-2 transition-colors hover:text-accent">
              研究空间
            </Link>
            <button
              onClick={() => inputRef.current?.focus()}
              className="btn btn-ink inline-flex h-10 min-h-0 px-4 text-[13.5px]">
              开始探索
              <span className="arrow-shift">↗</span>
            </button>
          </div>
        </div>
      </header>

      {/* ── 首屏 ── */}
      <section className="relative overflow-hidden">
        <AtlasBackdrop />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-paper-0 to-transparent" />

        <div className="relative mx-auto grid max-w-[1440px] gap-14 px-5 pb-14 pt-8 sm:px-8 lg:grid-cols-[1.03fr_0.97fr] lg:gap-14 lg:px-10 lg:pb-20 lg:pt-14">
          {/* 左：标题与委托单 */}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3 text-[12px] text-ink-3">
              <span className="inline-flex items-center gap-2">
                <span className="inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
                <span className="font-mono tracking-[0.14em]">AI 知识研究工作台</span>
              </span>
              <span className="h-px w-8 bg-ink-0/25" />
              <span className="font-mono tracking-[0.08em]">知乎黑客松 S3 · 湾区共创季</span>
            </div>

            <h1 className="display relative mt-6 text-[40px] leading-[1.12] text-ink-0 sm:text-[52px] lg:text-[58px]">
              让复杂问题
              <br />
              不再只有
              <br />
              <span className="relative inline-block text-accent">
                一个答案
                <span className="absolute -bottom-1.5 left-0 h-px w-full bg-accent/35" />
              </span>

              {/* 朱砂印章：另一种声音 */}
              <span
                aria-hidden
                className="absolute -right-1 top-[122px] hidden h-[64px] w-[64px] -rotate-6 select-none items-center
                           justify-center border-2 border-accent/75 text-accent/85 sm:flex lg:-right-5 lg:top-[140px]">
                <span className="font-display text-[17px] font-bold leading-[1.25] tracking-[0.12em]">
                  另有<br />一说
                </span>
              </span>
            </h1>

            <p className="mt-7 max-w-[580px] text-[15.5px] leading-[1.9] text-ink-2 sm:text-[16px]">
              输入一个你拿不准的问题。我们把知乎社区与全网公开资料中的真实讨论，
              展开成一张可以走进去的观点地图 —— 谁在说什么、凭什么、
              在哪里分歧、又在什么条件下成立。
            </p>

            {/* 价值链路：四步看懂产品（桌面用图签，手机用一行文字，避免横向裁切） */}
            <div className="mt-5 hidden flex-wrap items-center gap-x-2 gap-y-2 sm:flex">
              {VALUE_CHAIN.map((v, i) => (
                <span key={v} className="inline-flex shrink-0 items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 border border-ink-0/15 bg-paper-1/60 px-2 py-1 text-[12.5px] text-ink-2">
                    <span className="font-mono text-[11px] text-accent">{String(i + 1).padStart(2, '0')}</span>
                    {v}
                  </span>
                  {i < VALUE_CHAIN.length - 1 && <span className="text-[11px] text-ink-4">→</span>}
                </span>
              ))}
            </div>
            <p className="mt-4 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] leading-[1.7] text-ink-2 sm:hidden">
              {VALUE_CHAIN.map((v, i) => (
                <span key={v} className="inline-flex items-center gap-1.5">
                  <span>{v}</span>
                  {i < VALUE_CHAIN.length - 1 && <span className="text-[11px] text-accent">→</span>}
                </span>
              ))}
            </p>

            <button onClick={startTour} disabled={!sampleDone}
                    className="group mt-5 flex w-full items-center justify-between gap-4 border border-accent/45 bg-accent-soft/25 px-4 py-3 text-left transition-colors hover:border-accent hover:bg-accent-soft/45 disabled:opacity-50">
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center border border-accent/40 font-mono text-[13px] text-accent">▶</span>
                <span className="min-w-0">
                  <span className="block font-mono text-[10px] tracking-[0.14em] text-accent">JUDGE ROUTE / 3 MIN</span>
                  <span className="mt-0.5 block font-display text-[17px] font-bold text-ink-0">立即体验</span>
                  <span className="block truncate text-[11.5px] text-ink-3">跟随真实研究走完地图 → 对决 → 假设 → 盲区 → 报告</span>
                </span>
              </span>
              <span className="shrink-0 font-mono text-[11px] text-accent">开始 →</span>
            </button>

            {/* 研究委托单 */}
            <div className="brief mt-7 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-4 border-b border-ink-0/12 pb-3">
                <span className="font-mono text-[11.5px] tracking-[0.16em] text-ink-3">
                  RESEARCH BRIEF / 研究委托
                </span>
                <span className="font-mono text-[11.5px] tracking-[0.1em] text-ink-4">
                  NO. 001
                </span>
              </div>

              <textarea
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && llmReady) startResearch()
                }}
                rows={3}
                maxLength={200}
                aria-label="输入你要研究的问题"
                placeholder="例如：大学生应该考研，还是先工作？"
                className="mt-3 w-full resize-none bg-transparent text-[19px] leading-[1.65] text-ink-0
                           outline-none placeholder:text-ink-4 sm:text-[20px]"
              />

              <div className="mt-3 flex flex-col gap-3 border-t border-ink-0/12 pt-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="font-mono text-[11.5px] tracking-[0.04em] text-ink-3">
                  {q.trim().length} / 200 · CTRL + ENTER
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={runPreview} disabled={busy}
                          title="不消耗模型额度，直接看一次真实的知乎检索结果"
                          className="btn btn-outline h-11 min-h-0 px-4 text-[13.5px]">
                    {busy ? '检索中…' : '先看一次检索'}
                  </button>
                  <button onClick={startResearch} disabled={busy || !llmReady}
                          title={llmReady ? '开始一次完整研究' : '当前环境未配置模型能力'}
                          className={llmReady ? 'btn btn-accent h-11 min-h-0 px-5 text-[14px]' : 'btn-disabled h-11'}>
                    {busy ? '处理中…' : llmReady ? '开始探索' : '暂不可用'}
                    {llmReady && <span className="arrow-shift">→</span>}
                  </button>
                </div>
              </div>

              {!llmReady && caps && (
                <p className="mt-3 border-t border-ink-0/10 pt-3 text-[12.5px] leading-[1.8] text-ochre">
                  当前环境未配置知乎开放平台密钥，完整研究暂不可用；已保存的历史研究仍可正常查看。
                </p>
              )}
            </div>

            {notice && (
              <div className={`mt-3 border-l-2 px-4 py-3 text-[13.5px] ${
                notice.kind === 'warn'
                  ? 'border-accent bg-accent-soft/60 text-accent-deep'
                  : 'border-moss bg-moss-soft/60 text-moss'}`}>
                {notice.text}
              </div>
            )}

            {/* 推荐问题 */}
            <div className="mt-8">
              <div className="flex items-center gap-3">
                <span className="kicker">从这些问题开始</span>
                <span className="h-px flex-1 bg-ink-0/12" />
              </div>
              <div className="mt-1 grid sm:grid-cols-2">
                {RECOMMENDED.map((r, i) => (
                  <button key={r.q} onClick={() => pickQuestion(r.q)} title={r.q}
                          className="group flex h-full w-full min-h-[76px] items-stretch gap-3 border-b border-ink-0/10 py-3.5 pr-2 text-left">
                    <span className="mt-[3px] font-mono text-[11px] tracking-wider text-ink-4">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className="mt-[7px] h-[7px] w-[7px] shrink-0 rounded-full"
                          style={{ background: r.color }} aria-hidden />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="block text-[14.5px] leading-[1.65] text-ink-1 transition-colors group-hover:text-accent">
                        {r.q}
                      </span>
                      <span className="mt-auto block pt-1.5 font-mono text-[11px] tracking-[0.12em] text-ink-4">
                        {r.tag}
                      </span>
                    </span>
                    <span className="mt-1 text-[14px] text-ink-4 transition-all group-hover:translate-x-0.5 group-hover:text-accent">↗</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11.5px] tracking-[0.1em] text-ink-3">
              <span>知乎站内搜索</span>
              <span className="h-2.5 w-px bg-ink-0/15" />
              <span>全网资料</span>
              <span className="h-2.5 w-px bg-ink-0/15" />
              <span>观点关系</span>
              <span className="h-2.5 w-px bg-ink-0/15" />
              <span>条件化报告</span>
            </div>
          </div>

          {/* 右：图版 */}
          <div className="relative hidden lg:block">
            <span aria-hidden
                  className="pointer-events-none absolute -right-10 top-24 select-none font-display
                             text-[400px] font-bold leading-none text-ink-0/[0.025]">图</span>

            <div className="relative animate-rise" style={{ animationDelay: '140ms' }}>
              <div className="mb-3 flex items-end justify-between gap-4">
                <span className="font-mono text-[11.5px] tracking-[0.16em] text-ink-3">
                  PLATE 01 / 一张图的读法
                </span>
                <span className="font-mono text-[11px] tracking-[0.06em] text-ink-4">
                  形态示意，非真实研究结果
                </span>
              </div>

              <div className="surface-raised overflow-hidden p-4">
                <MapPreview />
              </div>

              <div className="mt-4 grid grid-cols-3 divide-x divide-ink-0/12 border border-ink-0/15 bg-paper-1">
                {[
                  ['数据来源', '知乎开放平台'],
                  ['分析模型', '知乎直答'],
                  ['结果复用', saved !== null && saved > 0 ? `已节省 ${saved} 次调用` : '自动缓存'],
                ].map(([k, v]) => (
                  <div key={k} className="px-3.5 py-3">
                    <div className="font-mono text-[11px] tracking-[0.08em] text-ink-4">{k}</div>
                    <div className="mt-1.5 text-[12.5px] leading-snug text-ink-1">{v}</div>
                  </div>
                ))}
              </div>

              <p className="mt-3 text-[12px] leading-[1.8] text-ink-3">
                图上的节点、连线与证据标记，就是研究完成后你会拿到的结构。
                真实地图由接口数据生成，节点可拖动、可缩放、可逐条查看来源。
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── 真实检索预览 ── */}
      {(preview || previewErr) && (
        <section ref={previewRef} className="scroll-mt-20 border-t border-ink-0/15 bg-paper-1/60">
          <div className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 lg:px-10">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="kicker">LIVE SEARCH / 真实检索</div>
                <h2 className="display mt-2 text-[28px] text-ink-0">这一次，先不经过模型</h2>
              </div>
              <div className="flex items-center gap-4">
                {previewQ && (
                  <span className="max-w-[420px] truncate font-mono text-[11.5px] text-ink-3">
                    关键词「{previewQ}」· 知乎站内
                  </span>
                )}
                <button onClick={() => { setPreview(null); setPreviewErr(null); setPreviewQ(null) }}
                        className="btn-quiet text-[13px]">收起</button>
              </div>
            </div>

            {previewErr && (
              <div className="mt-5 border-l-2 border-accent bg-accent-soft/50 px-4 py-3 text-[14px] text-accent-deep">
                {previewErr}
              </div>
            )}

            <div className="mt-6 grid gap-px border border-ink-0/15 bg-ink-0/12 sm:grid-cols-2 lg:grid-cols-4">
              {preview?.map((s, i) => (
                <article key={i} className="group flex flex-col bg-paper-1 p-4 transition-colors hover:bg-white">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] tracking-[0.1em] text-moss">知乎 / ZHIHU</span>
                    <span className="font-mono text-[11px] text-ink-4">{String(i + 1).padStart(2, '0')}</span>
                  </div>
                  <h3 className="mt-3 line-clamp-3 text-[15px] font-medium leading-[1.6] text-ink-0">
                    {s.title || '（无标题）'}
                  </h3>
                  {s.snippet && (
                    <p className="mt-2 line-clamp-3 text-[13px] leading-[1.8] text-ink-3">{s.snippet}</p>
                  )}
                  <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                    <span className="truncate font-mono text-[11px] text-ink-4">
                      {s.author || '作者未提供'}{s.published_at ? ` · ${s.published_at}` : ''}
                    </span>
                    <a href={s.url} target="_blank" rel="noreferrer"
                       className="shrink-0 font-mono text-[11.5px] tracking-wide text-accent hover:underline">
                      原文 ↗
                    </a>
                  </div>
                </article>
              ))}
            </div>

            {preview && preview.length > 0 && (
              <p className="mt-4 max-w-3xl text-[12.5px] leading-[1.8] text-ink-3">
                以上为知乎开放平台真实返回的内容，未做改写。材料与问题相关，不代表它能证明任何观点；
                点赞数不等于可信度。点击原文自行核实。
              </p>
            )}
          </div>
        </section>
      )}

      {/* ── 01 研究如何发生 ── */}
      <section className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10 lg:py-24">
        <SectionHead
          index="01 / PROCESS"
          id="process"
          title="一次研究如何发生"
          note="六个阶段，每个阶段都有明确的输入与输出。你看到的每一个数字，都来自接口真实返回，而不是进度条上的装饰。"
        />

        <ResearchProcessStage detail={sampleDetail} />

        <div className="mt-5 flex items-center gap-3 font-mono text-[11px] tracking-[0.12em] text-ink-3">
          <span>问题</span>
          <span className="h-px flex-1 bg-ink-0/20" />
          <span className="text-accent">一张可以逐条核实的图</span>
        </div>
      </section>

      {/* ── 02 与 AI 搜索的差别 ── */}
      <section className="border-y border-ink-0/15 bg-paper-1/55">
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10 lg:py-24">
          <SectionHead
            index="02 / DIFFERENCE"
            id="difference"
            title="它和普通 AI 搜索，差在哪里"
            note="不是多给几个链接，而是把「观点—证据—分歧—条件」四件事分开处理，并且允许结论是不确定。"
          />

          <SearchContrastStage detail={sampleDetail} />

          <div className="mt-5 flex flex-col gap-2 border-l-2 border-accent pl-4 sm:flex-row sm:items-baseline sm:justify-between">
            <p className="font-display text-[18px] font-bold text-ink-1">相关，不等于支持。点赞，不等于可信。</p>
            <p className="max-w-[620px] text-[12.5px] leading-[1.8] text-ink-3">
              右侧把材料与观点的关系分成五档：直接支持、部分支持、反驳、无关、无法判断；
              每条线都来自真实证据关系，而不是装饰。
            </p>
          </div>
        </div>
      </section>

      {/* ── 03 热榜 ── */}
      <section className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10 lg:py-24">
        <SectionHead
          index="03 / LIVE"
          id="hot"
          title="此刻正在被讨论"
          note="来自知乎热榜的实时问题。你可以直接把它变成一次研究，或打开原问题看看社区正在怎么说。"
        />

        {hotErr ? (
          <div className="mt-9 grid gap-px border border-ink-0/15 bg-ink-0/12 lg:grid-cols-[1.25fr_1fr]">
            <div className="relative overflow-hidden bg-paper-1 p-7 sm:p-9">
              <span className="kicker text-ochre">HOT LIST / OFFLINE</span>
              <h3 className="display mt-3 text-[28px] text-ink-0 sm:text-[32px]">
                热榜暂时没有接通。
              </h3>
              <p className="mt-3 max-w-[440px] text-[14px] leading-[1.85] text-ink-2">
                这不影响你自己提一个问题。热榜只是入口之一，
                真正的研究仍然会从知乎站内与全网检索开始。
              </p>
              <p className="mt-3 max-w-[480px] break-words font-mono text-[11.5px] leading-relaxed text-ink-4">
                真实原因：{hotErr}
              </p>
              <button onClick={() => inputRef.current?.focus()}
                      className="btn btn-ink mt-6 h-11 min-h-0 px-4 text-[13.5px]">
                直接写下问题 <span className="arrow-shift">→</span>
              </button>
              {sampleDone && (
                <Link to={`/r/${sampleDone.id}`}
                      className="btn-quiet mt-4 block w-fit text-[13px]">
                  或先看一份已完成的真实研究 →
                </Link>
              )}
            </div>
            <div className="bg-paper-1 p-7 sm:p-9">
              <p className="kicker">或者，从一个已知问题开始</p>
              <div className="mt-4">
                {RECOMMENDED.map((r, i) => (
                  <button key={r.q} onClick={() => pickQuestion(r.q)}
                          className="group flex w-full items-start gap-3 border-b border-ink-0/10 py-3.5 text-left last:border-0">
                    <span className="mt-[3px] font-mono text-[11px] text-ink-4">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className="min-w-0 flex-1 text-[14px] leading-[1.6] text-ink-1 transition-colors group-hover:text-accent">
                      {r.q}
                    </span>
                    <span className="mt-0.5 text-[13px] text-ink-4 transition-transform group-hover:translate-x-0.5">→</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-2 grid lg:grid-cols-2 lg:gap-x-14">
            {hot.map((h, i) => (
              <div key={i} className="group flex items-start gap-4 border-b border-ink-0/10 py-4">
                <span className="mt-0.5 font-mono text-[12px] tracking-wider text-ink-4">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-[15px] leading-[1.65] text-ink-1 transition-colors group-hover:text-ink-0">
                    {h.title}
                  </p>
                  <div className="mt-2 flex items-center gap-4">
                    <button onClick={() => pickQuestion(h.title)}
                            className="font-mono text-[11.5px] tracking-[0.04em] text-accent hover:underline">
                      用这个问题研究 →
                    </button>
                    <a href={h.url} target="_blank" rel="noreferrer"
                       className="font-mono text-[11.5px] text-ink-4 hover:text-ink-2">原问题 ↗</a>
                  </div>
                </div>
              </div>
            ))}
            {hotLoading && Array.from({ length: 4 }).map((_, i) => (
              <div key={`sk-${i}`} className="border-b border-ink-0/10 py-4">
                <div className="skeleton h-3.5 w-4/5" />
                <div className="skeleton mt-2 h-2.5 w-1/4" />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── 04 最近研究 ── */}
      <section className="border-t border-ink-0/15 bg-paper-1/40">
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10 lg:py-20">
          <div className="flex flex-col gap-3 border-b border-ink-0/20 pb-4 md:flex-row md:items-end md:justify-between md:gap-4">
            <div className="flex flex-col gap-1.5 md:flex-row md:items-baseline md:gap-4">
              <span className="section-index">04 / ARCHIVE</span>
              <h2 className="display text-[28px] text-ink-0 md:text-[34px]">最近的研究</h2>
            </div>
            <Link to="/me" className="btn-quiet w-fit text-[13.5px]">打开研究空间 →</Link>
          </div>

          {history.length === 0 ? (
            <div className="state mt-7 max-w-xl">
              <p className="state-title">这里还没有记录</p>
              <p className="state-body">你的第一张图，会从上面的问题开始。</p>
              <button onClick={() => inputRef.current?.focus()} className="btn-quiet mt-3 text-[13px] text-accent">
                写下一个问题 →
              </button>
            </div>
          ) : (
            <div className="mt-2">
              {history.map((h, i) => (
                <Link key={h.id} to={`/r/${h.id}`}
                      className="group grid grid-cols-[auto_1fr_auto] items-center gap-4 border-b border-ink-0/10 py-4 sm:grid-cols-[auto_1fr_auto_auto_auto]">
                  <span className="font-mono text-[11.5px] text-ink-4">{String(i + 1).padStart(2, '0')}</span>
                  <div className="min-w-0">
                    <p className="truncate text-[15px] text-ink-1 transition-colors group-hover:text-accent">
                      {h.question}
                    </p>
                    <p className="mt-1 font-mono text-[11px] tracking-[0.06em] text-ink-4 sm:hidden">
                      {h.source_count} 条材料 · {h.created_at.slice(5, 16).replace('T', ' ')}
                    </p>
                  </div>
                  <span className={`hidden font-mono text-[11.5px] tracking-[0.06em] sm:inline ${
                    h.status === 'done' ? 'text-moss' : h.status === 'failed' ? 'text-accent' : 'text-ochre'}`}>
                    {h.status === 'done' ? '已完成' : h.status === 'failed' ? '未完成' : '进行中'}
                  </span>
                  <span className="hidden font-mono text-[11.5px] text-ink-4 sm:inline">{h.source_count} 条材料</span>
                  <span className="font-mono text-[11.5px] text-ink-4">
                    {h.created_at.slice(5, 16).replace('T', ' ')}
                    <span className="ml-3 inline-block transition-transform group-hover:translate-x-1">→</span>
                  </span>
                </Link>
              ))}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12.5px] leading-relaxed text-ink-4">
              研究记录与收藏保存在服务端；换一台设备也可以继续查看。
            </p>
            <Link to="/me" className="font-mono text-[11.5px] tracking-[0.02em] text-ink-3 hover:text-accent">
              全部记录 →
            </Link>
          </div>
        </div>
      </section>

      {/* ── 页脚 ── */}
      <footer className="bg-ink-0 text-paper-0">
        <div className="mx-auto max-w-[1440px] px-5 py-14 sm:px-8 lg:px-10">
          <div className="grid gap-10 border-b border-paper-0/15 pb-10 lg:grid-cols-[1.4fr_1fr]">
            <div>
              <p className="font-mono text-[11px] tracking-[0.18em] text-paper-0/60">INSIGHTMAP / 知见地图</p>
              <p className="mt-4 font-display text-[38px] font-bold leading-[1.3] text-paper-0 sm:text-[46px]">
                让复杂问题<br />不再只有一个答案。
              </p>
              <p className="mt-4 max-w-[460px] text-[13.5px] leading-[1.9] text-paper-0/60">
                从信息搜索走向观点理解，从单一答案走向多角度探索，
                从被动接收结论走向有依据的独立判断。
              </p>
            </div>

            <div className="grid grid-cols-2 gap-8 self-end">
              <div>
                <p className="font-mono text-[11px] tracking-[0.14em] text-paper-0/50">START</p>
                <div className="mt-3 space-y-2.5 text-[13.5px] text-paper-0/75">
                  <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                          className="inline-flex min-h-[40px] items-center transition-colors hover:text-paper-0">写下问题</button>
                  <Link to="/me" className="inline-flex min-h-[40px] items-center transition-colors hover:text-paper-0">研究空间</Link>
                  <a href="#process" className="inline-flex min-h-[40px] items-center transition-colors hover:text-paper-0">研究方法</a>
                </div>
              </div>
              <div>
                <p className="font-mono text-[11px] tracking-[0.14em] text-paper-0/50">CREDIT</p>
                <div className="mt-3 space-y-2.5 text-[13.5px] text-paper-0/75">
                  <p>知乎黑客松 S3</p>
                  <p>湾区共创季</p>
                  <p>AI × 知识与探索</p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-center gap-3">
              <Brand compact tone="paper" />
            </div>
            <p className="max-w-[720px] text-[11.5px] leading-[1.9] text-paper-0/60">
              内容来自知乎数据开放平台与全网公开资料。观点归纳、关系分析与报告由模型生成，可能存在错误或遗漏；
              证据状态只表示当前收集到的材料情况，不代表对现实世界的真伪判定。重要决策请点击来源链接自行核实。
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
