import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { api, feedbackApi, type ResearchListItem } from '../lib/api'

const FEEDBACK_KINDS = ['归类错误', '来源打不开', '证据不支持', '缺少反方材料', '分析错误']

/**
 * 个人研究空间：历史研究 + 收藏 + 反馈记录。
 * 收藏与反馈使用服务端存储，可在换设备后继续访问。
 */
export default function Personal() {
  const [history, setHistory] = useState<ResearchListItem[]>([])
  const [favorites, setFavorites] = useState<{ kind: string; item: any; research_id: string; key: string; created_at?: string }[]>([])
  const [feedbacks, setFeedbacks] = useState<any[]>([])
  const [tab, setTab] = useState<'history' | 'favorites' | 'feedback'>('history')

  const [fbKind, setFbKind] = useState(FEEDBACK_KINDS[0])
  const [fbNote, setFbNote] = useState('')
  const [fbTarget, setFbTarget] = useState('')
  const [fbBusy, setFbBusy] = useState(false)
  const [fbMsg, setFbMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    document.title = '研究档案 · 知见地图 InsightMap'
    api.history(30).then((r) => setHistory(r.items)).catch(() => {})
    api.list_favorites().then((r) => setFavorites(r.items)).catch(() => {})
    feedbackApi.list().then((r) => setFeedbacks(r.items)).catch(() => {})
  }, [])

  async function submitFb() {
    if (!fbNote.trim()) return
    setFbBusy(true)
    try {
      await feedbackApi.submit({
        research_id: fbTarget || history[0]?.id || '',
        target_type: 'report',
        target_id: fbTarget || history[0]?.id || '',
        kind: fbKind,
        note: fbNote,
      })
      setFbNote('')
      setFbMsg({ ok: true, text: '已记录，感谢反馈。' })
      const r = await feedbackApi.list()
      setFeedbacks(r.items)
      setTimeout(() => setFbMsg(null), 2600)
    } catch { setFbMsg({ ok: false, text: '提交失败，请稍后再试。' }) }
    finally { setFbBusy(false) }
  }

  const tabs = [
    { k: 'history' as const, label: '研究历史', n: history.length },
    { k: 'favorites' as const, label: '我的收藏', n: favorites.length },
    { k: 'feedback' as const, label: '反馈记录', n: feedbacks.length },
  ]

  return (
    <div className="min-h-screen bg-paper-0">
      <header className="sticky top-0 z-40 border-b border-ink-0/15 bg-paper-0/95 backdrop-blur-[8px]">
        <div className="mx-auto flex h-[68px] max-w-[1280px] items-center justify-between px-5 sm:px-8">
          <Link to="/" aria-label="返回首页"><Brand /></Link>
          <div className="flex items-center gap-5">
            <Link to="/" className="font-mono text-[12px] tracking-[0.04em] text-ink-3 hover:text-accent">
              新的探索
            </Link>
            <Link to="/" className="btn btn-outline h-10 min-h-0 px-3.5 text-[13px]">返回首页</Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-5 pb-24 pt-12 sm:px-8">
        {/* 档案头 */}
        <div className="flex flex-wrap items-end justify-between gap-8 border-b border-ink-0/25 pb-7">
          <div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] tracking-[0.16em] text-ink-4">PERSONAL ARCHIVE / 个人档案</span>
              <span className="h-px w-10 bg-ink-0/20" />
            </div>
            <h1 className="display mt-3 text-[40px] text-ink-0 sm:text-[48px]">研究档案</h1>
            <p className="mt-3 max-w-[560px] text-[14px] leading-[1.9] text-ink-3">
              这里保存你做过的研究、收藏的观点与材料，以及你对分析结果的反馈。
              所有数据均存于服务端，换设备也还在。
            </p>
          </div>

          <div className="grid grid-cols-3 gap-px border border-ink-0/15 bg-ink-0/12">
            {[
              ['研究', history.length],
              ['收藏', favorites.length],
              ['反馈', feedbacks.length],
            ].map(([k, v]) => (
              <div key={k} className="bg-paper-1 px-6 py-4 text-center">
                <div className="font-mono text-[11px] tracking-[0.06em] text-ink-4">{k}</div>
                <div className="mt-1.5 font-display text-[30px] font-bold leading-none text-ink-0">{v}</div>
              </div>
            ))}
          </div>
        </div>

        {/* 标签 */}
        <div className="mt-7 flex items-center gap-1 border-b border-ink-0/15">
          {tabs.map((t, i) => (
            <button key={t.k} onClick={() => setTab(t.k)}
                    className={`relative flex min-h-[48px] shrink-0 items-baseline gap-1.5 whitespace-nowrap px-2.5 text-[13.5px] transition-colors sm:gap-2 sm:px-4 sm:text-[14px] ${
                      tab === t.k ? 'text-ink-0' : 'text-ink-3 hover:text-ink-1'}`}>
              <span className="hidden font-mono text-[11px] text-ink-4 sm:inline">{String(i + 1).padStart(2, '0')}</span>
              <span className={tab === t.k ? 'font-medium' : ''}>{t.label}</span>
              <span className="font-mono text-[11px] text-ink-4 sm:text-[11px]">{t.n}</span>
              {tab === t.k && <span className="absolute inset-x-1.5 bottom-0 h-[2px] bg-accent sm:inset-x-2" />}
            </button>
          ))}
        </div>

        {/* 历史研究 */}
        {tab === 'history' && (
          <div className="mt-2">
            <div className="hidden grid-cols-[36px_1fr_100px_110px_160px] gap-4 border-b border-ink-0/15 py-3 font-mono text-[11px] tracking-[0.08em] text-ink-4 sm:grid">
              <span>NO.</span><span>QUESTION / 研究问题</span><span>STATUS</span><span>MATERIAL</span><span>DATE</span>
            </div>
            {history.length === 0 && (
              <div className="state mt-6 max-w-lg">
                <p className="state-title">还没有研究记录</p>
                <p className="state-body">从首页写下一个复杂问题，第一份研究档案会出现在这里。</p>
                <Link to="/" className="btn-quiet mt-3 text-[13px] text-accent">开始第一次探索 →</Link>
              </div>
            )}
            {history.map((h, i) => (
              <Link key={h.id} to={`/r/${h.id}`}
                    className="group grid grid-cols-[24px_1fr_auto] items-center gap-3 border-b border-ink-0/10 py-4 transition-colors hover:bg-paper-1/60 sm:grid-cols-[36px_1fr_100px_110px_160px] sm:gap-4">
                <span className="font-mono text-[11px] text-ink-4">{String(i + 1).padStart(2, '0')}</span>
                <div className="min-w-0">
                  <p className="truncate text-[15px] text-ink-1 transition-colors group-hover:text-accent">
                    {h.question}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-ink-4 sm:hidden">
                    {h.source_count} 条材料 · {h.created_at.slice(5, 16).replace('T', ' ')}
                  </p>
                </div>
                <span className={`hidden font-mono text-[11.5px] tracking-[0.02em] sm:inline ${
                  h.status === 'done' ? 'text-moss' : h.status === 'failed' ? 'text-accent' : 'text-ochre'}`}>
                  {h.status === 'done' ? '已完成' : h.status === 'failed' ? '未完成' : '进行中'}
                </span>
                <span className="hidden font-mono text-[11.5px] text-ink-3 sm:inline">{h.source_count} 条</span>
                <span className="font-mono text-[11px] text-ink-4 sm:text-[11.5px]">
                  {h.created_at.slice(5, 16).replace('T', ' ')}
                  <span className="ml-2 inline-block transition-transform group-hover:translate-x-1">→</span>
                </span>
              </Link>
            ))}
          </div>
        )}

        {/* 收藏 */}
        {tab === 'favorites' && (
          <>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {favorites.length === 0 && (
                <div className="state col-span-full max-w-xl">
                  <p className="state-title">还没有收藏</p>
                  <p className="state-body">
                    在观点地图中打开任意观点，可以收藏观点本身，或收藏支撑它的原始来源。
                    收藏会保存到服务端，换设备也能查看。
                  </p>
                  <Link to="/" className="btn-quiet mt-3 text-[13px] text-accent">去找一个观点 →</Link>
                </div>
              )}
              {favorites.map((f) => (
                <div key={f.key} className="flex flex-col border border-ink-0/15 bg-paper-1 p-4 transition-colors hover:border-ink-0/30">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] tracking-[0.08em] text-ink-4">
                      {f.kind === 'viewpoint' ? '观点 / VIEWPOINT' : f.kind === 'source' ? '来源 / SOURCE' : '证据 / EVIDENCE'}
                    </span>
                    <span className="font-mono text-[11px] text-ink-4">{f.created_at?.slice(5, 10)}</span>
                  </div>
                  <p className="mt-2.5 line-clamp-3 font-display text-[16px] font-bold leading-[1.65] text-ink-1">
                    {f.item?.claim || f.item?.title || '（未命名）'}
                  </p>
                  {f.item?.author && (
                    <p className="mt-2 font-mono text-[11px] text-ink-4">{f.item.author}</p>
                  )}
                  <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                    <Link to={`/r/${f.research_id}`}
                          className="font-mono text-[11px] tracking-[0.02em] text-ink-3 hover:text-accent">
                      查看研究 →
                    </Link>
                    {f.item?.url && (
                      <a href={f.item.url} target="_blank" rel="noreferrer"
                         className="font-mono text-[11px] text-accent hover:underline">原文 ↗</a>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {favorites.length > 0 && (
              <p className="mt-4 text-[12px] leading-relaxed text-ink-4">
                收藏内容来自具体研究；观点会随研究更新，请以对应研究页的最新分析为准。
              </p>
            )}
          </>
        )}

        {/* 反馈 */}
        {tab === 'feedback' && (
          <div className="mt-7 grid gap-10 lg:grid-cols-[380px_1fr]">
            <div className="border border-ink-0/15 bg-paper-1 p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-[18px] font-bold text-ink-0">记下你的反馈</h3>
                <span className="font-mono text-[11px] tracking-[0.08em] text-ink-4">NOTE</span>
              </div>
              <p className="mt-2 text-[12.5px] leading-[1.8] text-ink-3">
                反馈会记录在此，作为后续优化的依据。请尽量指出具体位置。
              </p>

              <label className="field-label mt-5">问题类型</label>
              <select value={fbKind} onChange={(e) => setFbKind(e.target.value)}
                      className="field mt-1.5">
                {FEEDBACK_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>

              <label className="field-label mt-3.5">关联的研究</label>
              <select value={fbTarget} onChange={(e) => setFbTarget(e.target.value)}
                      className="field mt-1.5">
                <option value="">（可选）</option>
                {history.map((h) => <option key={h.id} value={h.id}>{h.question}</option>)}
              </select>

              <label className="field-label mt-3.5">具体说明</label>
              <textarea value={fbNote} onChange={(e) => setFbNote(e.target.value)}
                        rows={4}
                        placeholder="例如：这条引文被判断为「反驳」，但它其实只是在谈另一个适用人群。"
                        className="field mt-1.5 resize-none leading-relaxed" />

              <button onClick={submitFb} disabled={fbBusy || !fbNote.trim()}
                      className="btn btn-accent mt-4 w-full text-[14px]">
                {fbBusy ? '提交中…' : '提交反馈'}
              </button>
              {fbMsg && (
                <p className={`mt-2.5 flex items-center justify-center gap-1.5 text-center text-[12.5px] ${
                  fbMsg.ok ? 'text-moss' : 'text-accent'}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${fbMsg.ok ? 'bg-moss' : 'bg-accent'}`} />
                  {fbMsg.text}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between border-b border-ink-0/15 pb-3">
                <span className="font-mono text-[11px] tracking-[0.1em] text-ink-4">FEEDBACK LOG / 反馈台账</span>
                <span className="font-mono text-[11px] text-ink-4">{feedbacks.length} 条</span>
              </div>
              {feedbacks.length === 0 && (
                <div className="state mt-5 max-w-lg">
                  <p className="state-title text-[16px]">还没有收到反馈</p>
                  <p className="state-body">左侧表单提交后，会在这里留下记录。</p>
                </div>
              )}
              <div>
                {feedbacks.map((f: any, i: number) => (
                  <div key={i} className="border-b border-ink-0/10 py-3.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="chip bg-ochre-soft text-ochre">{f.kind}</span>
                      {f.research_id && (
                        <Link to={`/r/${f.research_id}`} className="font-mono text-[11px] text-ink-3 hover:text-accent">
                          查看研究 →
                        </Link>
                      )}
                      <span className="ml-auto font-mono text-[11px] text-ink-4">
                        {f.created_at?.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                    <p className="mt-2 text-[13.5px] leading-[1.8] text-ink-2">{f.note}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
