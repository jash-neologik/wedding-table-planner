import { useEffect } from 'react'
import { useStore } from './store'
import TopBar from './components/TopBar'
import GuestPanel from './components/GuestPanel'
import FloorPlan from './components/FloorPlan'
import Inspector from './components/Inspector'
import PrintPage from './components/PrintPage'
import ViewPage from './components/ViewPage'

function Toasts() {
  const { error, notice } = useStore()
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => useStore.setState({ notice: null }), 6000)
    return () => clearTimeout(id)
  }, [notice])
  return (
    <>
      {notice && !error && (
        <div className="toast"><span>{notice}</span><button onClick={() => useStore.setState({ notice: null })}>✕</button></div>
      )}
      {error && (
        <div className="toast">
          <span>{error.startsWith('GET /api/plan') ? 'Cannot reach the backend. Start it with: uvicorn app.main:app --port 8000 (in backend/)' : error}</span>
          <button onClick={() => useStore.setState({ error: null })}>✕</button>
        </div>
      )}
    </>
  )
}

function Planner() {
  const { load, loaded, selection, select, setActiveGuest, tables, elements, updateTable, updateElement, deleteTable, deleteElement, undo } = useStore()
  useEffect(() => { void load() }, [load])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); void undo(); return }
      if (e.key === 'Escape') { select(null); setActiveGuest(null) }
      if (!selection) return
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selection.type === 'table') { const t = tables.find((x) => x.id === selection.id); if (t && confirm(`Delete ${t.name}?`)) void deleteTable(t.id) }
        else void deleteElement(selection.id)
      }
      if (e.key === 'r' || e.key === 'R') {
        const step = e.shiftKey ? -15 : 15
        if (selection.type === 'table') { const t = tables.find((x) => x.id === selection.id); if (t) void updateTable(t.id, { rotation: (t.rotation + step + 360) % 360 }) }
        else { const el = elements.find((x) => x.id === selection.id); if (el) void updateElement(el.id, { rotation: (el.rotation + step + 360) % 360 }) }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selection, tables, elements, select, setActiveGuest, updateTable, updateElement, deleteTable, deleteElement, undo])

  return (
    <div className="app">
      <TopBar />
      <GuestPanel />
      {loaded ? <FloorPlan /> : <div className="canvas-wrap" style={{ display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>Loading plan…</div>}
      <Inspector />
    </div>
  )
}

export default function App() {
  const path = window.location.pathname
  const print = path.match(/^\/print\/(\w+)/)
  return (
    <>
      {print ? <PrintPage kind={print[1]} /> : path.startsWith('/view') ? <ViewPage /> : <Planner />}
      <Toasts />
    </>
  )
}
