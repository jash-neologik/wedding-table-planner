import { useEffect, useState } from 'react'
import { useStore, guestName } from '../store'
import FloorPlan from './FloorPlan'

/** Read only plan for guests and helpers: find your table, look at the room, change nothing. */
export default function ViewPage() {
  const { load, loaded, room, guests, tables } = useStore()
  const [q, setQ] = useState('')
  useEffect(() => { useStore.setState({ readOnly: true }); void load() }, [load])
  const matches = q.trim() ? guests.filter((g) => guestName(g).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8) : []
  return (
    <div className="view-app">
      <header className="topbar">
        <div className="brand"><h1>{room.name}</h1><span>Seating plan</span></div>
        <div className="spacer" />
        <div style={{ position: 'relative' }}>
          <input className="search" style={{ width: 260 }} placeholder="Find your table" value={q} onChange={(e) => setQ(e.target.value)} />
          {matches.length > 0 && (
            <div className="menu-list" style={{ right: 0, left: 'auto', minWidth: 260 }}>
              {matches.map((g) => { const t = tables.find((x) => x.id === g.table_id); return <button key={g.id} onClick={() => { if (t) useStore.getState().select({ type: 'table', id: t.id }); setQ('') }}>{guestName(g)}<span style={{ marginLeft: 'auto', color: 'var(--muted)' }}>{t ? t.name : 'Not seated'}</span></button> })}
            </div>
          )}
        </div>
      </header>
      {loaded ? <FloorPlan /> : <div className="canvas-wrap" style={{ display: 'grid', placeItems: 'center' }}>Loading…</div>}
    </div>
  )
}
