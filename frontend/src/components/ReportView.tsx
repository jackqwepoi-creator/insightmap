import type { ReportData, RelationItem, ViewpointItem, SubQuestion } from '../lib/api'
import { KIND_LABEL, KIND_COLOR, EV_STATUS_COLOR, EV_STATUS_LABEL } from '../lib/constants'

const CONF: Record<string, { t: string; c: string }> = {
  supported: { t: '材料支持', c: '#3f6349' },
  refuted: { t: '材料反驳', c: '#a2402c' },
  disputed: { t: '存在争议', c: '#8a6114' },
  insufficient: { t: '证据不足', c: '#665f4f' },
}

type SectionDef = { id: string; ord: string; title: string }

function Section({
  id, ord, title, note, children,
}: { id: string; ord: string; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-14 scroll-mt-24 first:mt-0">
      <div className="flex items-baseline gap-3 border-b border-ink-0/15 pb-3">
        <span className="font-mono text-[11px] tracking-[0.1em] text-ink-4">{ord}</span>
        <h3 className="font-display text-[24px] font-bold text-ink-0">{title}</h3>
      </div>
      {note && <p className="mt-2 text-[12.5px] leading-[1.8] text-ink-4">{note}</p>}
      <div className="mt-5">{children}</div>
    </section>
  )
}

export function ReportView({
  report, relations, viewpoints, subquestions, onSelectViewpoint, question, rid,
}: {
  report: ReportData
  relations: RelationItem[]
  viewpoints?: ViewpointItem[]
  subquestions?: SubQuestion[]
  onSelectViewpoint?: (v: ViewpointItem) => void
  question?: string
  rid?: string
}) {
  const m = report._meta
  const vpById = new Map((viewpoints ?? []).map((v) => [v.id, v]))

  const sections: SectionDef[] = [
    m?.core_disagreement ? { id: 'core', ord: '01', title: '争议核心' } : null,
    subquestions?.length ? { id: 'decompose', ord: '02', title: '问题拆解' } : null,
    report.overview ? { id: 'overview', ord: '03', title: '问题概述' } : null,
    report.main_findings?.length ? { id: 'findings', ord: '04', title: '主要发现' } : null,
    report.disagreement_analysis ? { id: 'analysis', ord: '05', title: '争议分析' } : null,
    report.conditional_judgements?.length ? { id: 'conditions', ord: '06', title: '不同情况下的判断' } : null,
    m?.consensus?.length ? { id: 'consensus', ord: '07', title: '各方共识' } : null,
    report.insufficient_evidence?.length ? { id: 'gaps', ord: '08', title: '证据缺口' } : null,
    report.model_analysis_note ? { id: 'model', ord: '09', title: '哪些属于模型分析' } : null,
    report.further_questions?.length ? { id: 'further', ord: '10', title: '值得继续研究' } : null,
  ].filter(Boolean) as SectionDef[]

  return (
    <div className="mx-auto grid max-w-[1280px] gap-10 px-5 pb-24 sm:px-8 lg:grid-cols-[196px_minmax(0,748px)] xl:grid-cols-[196px_minmax(0,748px)_228px] xl:gap-14">
      {/* 目录 */}
      <aside className="hidden self-start pt-8 lg:sticky lg:top-20 lg:block">
        <p className="font-mono text-[11px] tracking-[0.14em] text-ink-4">CONTENTS</p>
        <nav className="mt-3 border-t border-ink-0/15">
          {sections.map((s) => (
            <a key={s.id} href={`#${s.id}`}
               className="group flex items-baseline gap-2.5 border-b border-ink-0/10 py-2.5 text-[13.5px] text-ink-3 transition-colors hover:text-accent">
              <span className="font-mono text-[11px] text-ink-4 group-hover:text-accent">{s.ord}</span>
              <span>{s.title}</span>
            </a>
          ))}
        </nav>
        <div className="mt-6 border border-ink-0/15 bg-paper-1 p-3.5">
          <p className="font-mono text-[11px] tracking-[0.08em] text-ink-4">DATA / 报告生成时统计</p>
          <div className="mt-2.5 space-y-2 font-mono text-[12px] text-ink-3">
            <div className="flex justify-between"><span>材料</span><span className="text-ink-0">{m?.source_count ?? 0}</span></div>
            <div className="flex justify-between"><span>知乎</span><span className="text-ink-0">{m?.zhihu_count ?? 0}</span></div>
            <div className="flex justify-between"><span>全网</span><span className="text-ink-0">{m?.web_count ?? 0}</span></div>
            <div className="flex justify-between"><span>观点</span><span className="text-ink-0">{m?.viewpoint_count ?? 0}</span></div>
            <div className="flex justify-between"><span>关系</span><span className="text-ink-0">{m?.relation_count ?? 0}</span></div>
            <p className="pt-1 text-[11px] leading-[1.6] text-ink-4">继续探索或反向探索后新增的数据不改写历史报告。</p>
          </div>
        </div>
      </aside>

      {/* 正文 */}
      <article className="min-w-0 pt-8">
        <header className="border-b border-ink-0/25 pb-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="h-px w-8 bg-accent" />
              <span className="font-mono text-[11px] tracking-[0.16em] text-accent">RESEARCH REPORT / 研究简报</span>
            </div>
            {rid && (
              <span className="font-mono text-[11px] tracking-[0.08em] text-ink-4">
                NO. {rid.slice(0, 8).toUpperCase()}
              </span>
            )}
          </div>

          <h1 className="display mt-5 text-[32px] leading-[1.35] text-ink-0 sm:text-[40px]">
            {question || '条件化判断报告'}
          </h1>

          {report.status && !report.summary && (
          <div className="mb-6 border-l-2 border-ochre bg-ochre-soft/30 px-4 py-3">
            <p className="font-mono text-[11px] tracking-[0.08em] text-ochre">报告生成未完成 · {report.status}</p>
            <p className="mt-1 text-[13px] leading-[1.8] text-ink-2">
              {report.reason || '模型未返回完整报告结构；观点与证据仍可正常查看。'}
            </p>
          </div>
        )}

        {report.summary && (
            <>
              <div className="mt-6 flex items-center gap-2.5">
                <span className="font-mono text-[11px] tracking-[0.14em] text-accent">摘要 / ABSTRACT</span>
                <span className="h-px flex-1 bg-ink-0/15" />
              </div>
              <p className="mt-3 max-w-[700px] font-display text-[16px] leading-[1.9] text-ink-1 sm:text-[17px] sm:leading-[1.95]">
                {report.summary}
              </p>
            </>
          )}

          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-t border-ink-0/10 pt-3 font-mono text-[11.5px] tracking-[0.02em] text-ink-3">
            <span>生成时材料 <b className="text-[13px] text-ink-0">{m?.source_count ?? 0}</b></span>
            <span>生成时观点 <b className="text-[13px] text-ink-0">{m?.viewpoint_count ?? 0}</b></span>
            <span>关系 <b className="text-[13px] text-ink-0">{m?.relation_count ?? 0}</b></span>
            {m?.generated_at && (
              <span className="text-ink-4">生成于 {m.generated_at.slice(0, 16).replace('T', ' ')}</span>
            )}
          </div>
        </header>

        {/* 01 争议核心 */}
        {m?.core_disagreement && (
          <section id="core" className="mt-10 scroll-mt-24">
            <div className="relative border-l-2 border-accent bg-accent-soft/25 py-5 pl-6 pr-5">
              <span className="font-mono text-[11px] tracking-[0.14em] text-accent">01 / THE CORE DISAGREEMENT / 争议核心</span>
              <p className="mt-3 font-display text-[21px] font-bold leading-[1.8] text-ink-0">
                {m.core_disagreement}
              </p>
              <p className="mt-3 text-[12.5px] leading-[1.8] text-ink-3">
                争议不一定意味着有一方错误。也可能只是双方在讨论不同的人、不同的目标或不同的时间尺度。
              </p>
            </div>
          </section>
        )}

        {/* 02 问题拆解 */}
        {!!subquestions?.length && (
          <Section id="decompose" ord="02" title="问题拆解"
                   note="这些子问题决定了检索与归纳的方向。它们是研究框架，不是结论。">
            <div className="border-t border-ink-0/15">
              {subquestions.map((s, i) => (
                <div key={s.id} className="grid grid-cols-[34px_1fr] gap-4 border-b border-ink-0/10 py-4">
                  <span className="font-mono text-[11.5px] text-ink-4">{String(i + 1).padStart(2, '0')}</span>
                  <div>
                    <p className="text-[15px] font-medium leading-[1.75] text-ink-0">{s.text}</p>
                    {s.rationale && (
                      <p className="mt-1.5 text-[13px] leading-[1.8] text-ink-3">
                        为什么值得研究：{s.rationale}
                      </p>
                    )}
                    {!!s.keywords?.length && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {s.keywords.map((k) => (
                          <span key={k} className="chip border border-ink-0/15 text-ink-3">{k}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Section>
        )}

        {/* 03 概述 */}
        {report.overview && (
          <Section id="overview" ord="03" title="问题概述">
            <p className="prose-cn whitespace-pre-line">{report.overview}</p>
          </Section>
        )}

        {/* 04 主要发现 */}
        {!!report.main_findings?.length && (
          <Section id="findings" ord="04" title="主要发现"
                   note="每一条都标注了当前材料对它的支持程度。">
            <div className="border-t border-ink-0/15">
              {report.main_findings.map((f, i) => {
                const c = CONF[f.confidence] ?? CONF.insufficient
                return (
                  <div key={i} className="grid grid-cols-[72px_1fr] gap-3 border-b border-ink-0/10 py-4 sm:grid-cols-[88px_1fr] sm:gap-5">
                    <div>
                      <span className="stamp" style={{ color: c.c }}>{c.t}</span>
                    </div>
                    <div>
                      <p className="text-[15px] font-medium leading-[1.75] text-ink-0">{f.point}</p>
                      {f.basis && (
                        <p className="mt-2 border-l border-ink-0/20 pl-3 text-[13px] leading-[1.85] text-ink-3">
                          依据：{f.basis}
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </Section>
        )}

        {/* 05 争议分析 */}
        {report.disagreement_analysis && (
          <Section id="analysis" ord="05" title="争议分析" note="分歧发生在事实、前提、目标、人群、时间还是价值？">
            <div className="space-y-4 text-[15.5px] leading-[1.95] text-ink-2">
              {report.disagreement_analysis.split('\n').filter(Boolean).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>

            {relations.length > 0 && (
              <div className="mt-8 border-t border-ink-0/15">
                <div className="flex items-center justify-between py-2.5">
                  <span className="font-mono text-[11px] tracking-[0.1em] text-ink-4">
                    RELATION LEDGER / 关系台账
                  </span>
                  <span className="font-mono text-[11px] text-ink-4">{relations.length} 条</span>
                </div>
                {relations.map((r) => {
                  const a = vpById.get(r.from_vp)
                  const b = vpById.get(r.to_vp)
                  const c = KIND_COLOR[r.kind] ?? '#665f4f'
                  return (
                    <div key={r.id} className="border-t border-ink-0/10 py-3.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-[12px] tracking-[0.02em]" style={{ color: c }}>
                          {KIND_LABEL[r.kind] ?? r.kind}
                        </span>
                        <span className="font-mono text-[11px] text-ink-4">
                          V{String((a?.idx ?? 0) + 1).padStart(2, '0')} × V{String((b?.idx ?? 0) + 1).padStart(2, '0')}
                        </span>
                        {viewpoints && a && (
                          <button onClick={() => onSelectViewpoint?.(a)}
                                  className="ml-auto inline-flex min-h-[32px] items-center py-1 font-mono text-[11px] text-ink-4 hover:text-accent">
                            查看 V{String(a.idx + 1).padStart(2, '0')} →
                          </button>
                        )}
                      </div>
                      <p className="mt-2 text-[12.5px] leading-[1.7] text-ink-4">
                        {a?.claim || '（观点未找到）'} <span className="px-1 text-ink-4">×</span> {b?.claim || '（观点未找到）'}
                      </p>
                      <p className="mt-2 text-[13.5px] leading-[1.85] text-ink-2">{r.explanation}</p>
                    </div>
                  )
                })}
              </div>
            )}
          </Section>
        )}

        {/* 06 条件判断 */}
        {!!report.conditional_judgements?.length && (
          <Section id="conditions" ord="06" title="不同情况下的判断"
                   note="这里不给统一答案。请找到最接近你处境的那一条。">
            <div className="border-t border-ink-0/15">
              {report.conditional_judgements.map((c, i) => (
                <div key={i} className="grid grid-cols-[36px_1fr] gap-4 border-b border-ink-0/10 py-5">
                  <span className="font-mono text-[11.5px] text-ink-4">{String(i + 1).padStart(2, '0')}</span>
                  <div>
                    <p className="font-display text-[17px] font-bold leading-[1.6] text-ink-0">{c.condition}</p>
                    <p className="mt-2 text-[15px] leading-[1.9] text-ink-2">{c.suggestion}</p>
                    {c.caveat && (
                      <p className="mt-2 flex gap-2 text-[12.5px] leading-[1.8] text-ochre">
                        <span className="shrink-0 font-mono">注意</span>
                        <span>{c.caveat}</span>
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Section>
        )}

        {/* 07 共识 */}
        {!!m?.consensus?.length && (
          <Section id="consensus" ord="07" title="各方共识">
            <ul className="space-y-2.5">
              {m.consensus.map((c, i) => (
                <li key={i} className="flex gap-3 text-[15px] leading-[1.9] text-ink-2">
                  <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-moss" />{c}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* 08 证据缺口 */}
        {!!report.insufficient_evidence?.length && (
          <Section id="gaps" ord="08" title="证据缺口" note="这些地方，当前材料没有给出可靠答案。">
            <div className="relative overflow-hidden border border-dashed border-ink-0/30 bg-paper-1/60 p-6">
              <span aria-hidden className="pointer-events-none absolute -right-2 -top-6 font-display text-[110px] font-bold leading-none text-ink-0/[0.045]">?</span>
              <ul className="relative space-y-3">
                {report.insufficient_evidence.map((x, i) => (
                  <li key={i} className="flex gap-3 text-[14.5px] leading-[1.9] text-ink-2">
                    <span className="mt-[10px] h-1 w-1 shrink-0 bg-ink-4" />{x}
                  </li>
                ))}
              </ul>
              <p className="relative mt-4 border-t border-ink-0/10 pt-2.5 font-mono text-[11px] leading-relaxed text-ink-4">
                证据不足 ≠ 观点错误。它只表示当前收集到的材料不够。
              </p>
            </div>
          </Section>
        )}

        {/* 09 模型分析 */}
        {report.model_analysis_note && (
          <Section id="model" ord="09" title="哪些属于模型分析">
            <div className="border-l-2 border-ochre/60 bg-ochre-soft/25 px-4 py-3.5">
              <p className="text-[14px] leading-[1.95] text-ink-2">{report.model_analysis_note}</p>
            </div>
          </Section>
        )}

        {/* 10 后续问题 */}
        {!!report.further_questions?.length && (
          <Section id="further" ord="10" title="值得继续研究">
            <ol className="border-t border-ink-0/15">
              {report.further_questions.map((q, i) => (
                <li key={i} className="flex items-baseline gap-3.5 border-b border-ink-0/10 py-3.5">
                  <span className="font-mono text-[11.5px] text-ink-4">{String(i + 1).padStart(2, '0')}</span>
                  <span className="text-[14.5px] leading-[1.8] text-ink-2">{q}</span>
                </li>
              ))}
            </ol>
          </Section>
        )}

        <footer className="mt-16 border-t border-ink-0/25 pt-4">
          <p className="text-[11.5px] leading-[1.9] text-ink-4">
            本报告由模型基于检索到的真实材料归纳生成，可能存在错误或遗漏。
            观点归类与关系分析属于模型判断，不是事实认定。
            重要决策请点击证据链接核实原文。
          </p>
        </footer>
      </article>

      {/* 右边注 */}
      <aside className="hidden self-start pt-8 xl:sticky xl:top-20 xl:block">
        <div className="border-t border-ink-0/15 pt-3.5">
          <p className="font-mono text-[11px] tracking-[0.12em] text-ink-4">READING NOTE / 阅读提示</p>
          <p className="mt-2.5 text-[12.5px] leading-[1.9] text-ink-3">
            这份报告不替你下结论。请先看争议发生在哪里，
            再找到与你处境最接近的条件，最后决定哪些证据值得你亲自核实。
          </p>
        </div>

        <div className="mt-6 border-t border-ink-0/15 pt-3.5">
          <p className="font-mono text-[11px] tracking-[0.12em] text-ink-4">EVIDENCE STATUS</p>
          <div className="mt-2.5 space-y-2">
            {(['supported', 'refuted', 'disputed', 'insufficient'] as const).map((k) => (
              <div key={k} className="flex items-center gap-2 text-[12px] text-ink-3">
                <span className="h-[7px] w-[7px] rounded-full" style={{ background: EV_STATUS_COLOR[k] }} />
                {EV_STATUS_LABEL[k]}
              </div>
            ))}
          </div>
        </div>

        {m?.generated_at && (
          <div className="mt-6 border-t border-ink-0/15 pt-3.5">
            <p className="font-mono text-[11px] tracking-[0.12em] text-ink-4">GENERATED</p>
            <p className="mt-1.5 font-mono text-[11.5px] text-ink-2">
              {m.generated_at.slice(0, 16).replace('T', ' ')}
            </p>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-4">
              材料数量与时间均来自本次研究记录。
            </p>
          </div>
        )}
      </aside>
    </div>
  )
}
