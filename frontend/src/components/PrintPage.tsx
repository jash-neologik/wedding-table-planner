import { useEffect, useMemo } from 'react'
import { useStore, guestName } from '../store'
import type { Guest, Table } from '../types'

/** Printable pages. Open in a new tab and use the browser's Print, choosing "Save as PDF". */
export default function PrintPage({ kind }: { kind: string }) {
  const { load, loaded, room, guests, tables, families } = useStore()
  useEffect(() => { void load() }, [load])
  const byTable = useMemo(() => {
    const m = new Map<number, Guest[]>()
    for (const g of guests) if (g.table_id !== null) m.set(g.table_id, [...(m.get(g.table_id) ?? []), g])
    for (const list of m.values()) list.sort((a, b) => (a.seat ?? 0) - (b.seat ?? 0))
    return m
  }, [guests])
  const tname = (id: number | null) => tables.find((t) => t.id === id)?.name ?? ''
  const famName = (g: Guest) => families.find((f) => f.id === g.family_id)?.name ?? ''
  if (!loaded) return <div className="print-page">Loading…</div>

  const seatedTables = tables.filter((t) => (byTable.get(t.id) ?? []).length > 0)
  const title: Record<string, string> = { alpha: 'Seating plan', tables: 'Seating plan by table', placecards: 'Place cards', tablecards: 'Table cards' }

  return (
    <div className={'print-page ' + kind}>
      <div className="print-toolbar no-print">
        <span>{title[kind] ?? 'Print'} · {room.name}</span>
        <span style={{ flex: 1 }} />
        <button className="btn primary" onClick={() => window.print()}>Print or save as PDF</button>
        <button className="btn" onClick={() => window.close()}>Close</button>
      </div>

      {kind === 'alpha' && (
        <>
          <h1 className="print-title">{room.name}</h1>
          <p className="print-sub">Please find your table</p>
          <div className="alpha-cols">
            {[...guests].filter((g) => g.table_id !== null).sort((a, b) => (a.last_name || a.first_name).localeCompare(b.last_name || b.first_name) || a.first_name.localeCompare(b.first_name)).map((g) => (
              <div className="alpha-row" key={g.id}><span>{g.last_name ? `${g.last_name}, ${g.first_name}` : g.first_name}</span><span className="dots" /><b>{tname(g.table_id).replace(/^Table /, '')}</b></div>
            ))}
          </div>
        </>
      )}

      {kind === 'tables' && (
        <>
          <h1 className="print-title">{room.name}</h1>
          <p className="print-sub">Seating by table</p>
          <div className="table-grid">
            {seatedTables.map((t) => (
              <div className="table-card" key={t.id}>
                <h2>{t.name}</h2>
                <ol>{(byTable.get(t.id) ?? []).map((g) => <li key={g.id} value={(g.seat ?? 0) + 1}>{guestName(g)}{g.meal ? <small> · {g.meal}</small> : null}{g.dietary ? <small> · {g.dietary}</small> : null}</li>)}</ol>
                <div className="fam-line">{[...new Set((byTable.get(t.id) ?? []).map(famName).filter(Boolean))].join(' · ')}</div>
              </div>
            ))}
          </div>
        </>
      )}

      {kind === 'placecards' && (
        <div className="cards">
          {seatedTables.flatMap((t: Table) => (byTable.get(t.id) ?? []).map((g) => (
            <div className="place-card" key={g.id}>
              <div className="half flipped"><div className="pc-name">{guestName(g)}</div><div className="pc-table">{t.name}</div></div>
              <div className="half"><div className="pc-name">{guestName(g)}</div><div className="pc-table">{t.name}</div></div>
            </div>
          )))}
        </div>
      )}

      {kind === 'tablecards' && (
        <div className="cards">
          {tables.map((t) => (
            <div className="table-number-card" key={t.id}>
              <div className="tn-venue">{room.name}</div>
              <div className="tn-name">{t.name.replace(/^Table /, '')}</div>
              <div className="tn-label">{/^Table \d+$/.test(t.name) ? 'Table' : ''}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
