import { useState } from 'react'
import type { ReportData } from '../lib/api'

/** 报告分享：生成可直达的链接，复制到剪贴板。 */
export function ReportShare({ rid, report }: { rid: string; report: ReportData }) {
  const [copied, setCopied] = useState(false)

  const shareUrl = `${window.location.origin}/r/${rid}?share=1`

  function copyLink() {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl).then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 2500)
      })
    } else {
      // 剪贴板 API 不可用时的兜底
      const input = document.createElement('input')
      input.value = shareUrl
      document.body.appendChild(input)
      input.select()
      document.execCommand?.('copy')
      document.body.removeChild(input)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    }
  }

  return (
    <div className="flex items-center gap-2.5">
      <span className="hidden font-mono text-[11px] text-ink-4 lg:inline">
        {report._meta?.viewpoint_count ?? 0} 观点 · {report._meta?.relation_count ?? 0} 关系
      </span>
      <button onClick={copyLink} type="button"
              className="btn btn-outline h-10 min-h-0 px-3.5 text-[12.5px]">
        {copied ? '链接已复制 ✓' : '分享报告 ↗'}
      </button>
    </div>
  )
}
