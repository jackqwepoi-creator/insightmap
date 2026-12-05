import React, { Suspense, lazy, useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom'
import Home from './pages/Home'
import './index.css'

// 研究页依赖 React Flow（体积较大），按需加载，不拖慢首页首屏
const Research = lazy(() => import('./pages/Research'))
const Personal = lazy(() => import('./pages/Personal'))

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

function PageFallback() {
  return (
    <div className="flex h-screen items-center justify-center bg-paper-0">
      <div className="flex flex-col items-center gap-3">
        <span className="font-mono text-[11px] tracking-[0.18em] text-ink-4">INSIGHTMAP / LOADING</span>
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-accent pulse-dot" />
          <span className="font-display text-[14px] font-bold text-ink-1">正在展开研究工作台</span>
        </div>
        <span className="h-px w-24 bg-ink-0/15" />
      </div>
    </div>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ScrollToTop />
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/r/:id" element={<Research />} />
          <Route path="/me" element={<Personal />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </React.StrictMode>,
)
