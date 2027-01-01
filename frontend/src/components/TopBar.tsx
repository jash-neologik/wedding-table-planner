import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { ELEMENT_PRESETS, TABLE_PRESETS } from '../types'
import type { ElementKind, TableKind } from '../types'
import { canvasApi } from './canvasApi'

function Menu({ label, children, primary }: { label: string; children: (close: () => void) => React.ReactNode; primary?: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  return (
    <div className="menu" ref={ref}>
      <button className={'btn' + (primary ? ' primary' : '')} onClick={() => setOpen((o) => !o)}>{label} <span style={{ fontSize: 10, opacity: .6 }}>▾</span></button>
      {open && <div className="menu-list right">{children(() => setOpen(false))}</div>}
    </div>
  )
}

const openPrint = (kind: string) => window.open(`/print/${kind}`, '_blank')

export default function TopBar() {
  const { guests, tables, addTable, addElement, loadSample, room, undo, undoStack } = useStore()
  const seated = guests.filter((g) => g.table_id !== null).length
  const centre = { x: room.width / 2, y: room.height / 2 }
  return (
    <header className="topbar">
      <div className="brand"><h1>Table Planner</h1><span>{room.name}</span></div>
      <Menu label="+ Table">{(close) => (Object.keys(TABLE_PRESETS) as TableKind[]).map((k) => (
        <button key={k} onClick={() => { void addTable(k, centre); close() }}>
          <span className="swatch" style={{ borderRadius: k === 'round' ? '50%' : 3, background: '#fff', border: '1.5px solid #cfc8bc', width: k === 'long' ? 22 : 14 }} />
          {TABLE_PRESETS[k].label}
        </button>
      ))}</Menu>
      <Menu label="+ Room feature">{(close) => (Object.keys(ELEMENT_PRESETS) as ElementKind[]).map((k) => (
        <button key={k} onClick={() => { void addElement(k, centre); close() }}>
          <span className="swatch" style={{ background: ELEMENT_PRESETS[k].fill }} />{ELEMENT_PRESETS[k].label}
        </button>
      ))}</Menu>
      <button className="btn ghost" onClick={() => void undo()} disabled={!undoStack.length} title="Undo the last seating change (Ctrl+Z)">↶ Undo</button>
      <div className="spacer" />
      <div className="stats">
        <span><b>{guests.length}</b> guests</span>
        <span><b>{seated}</b> seated</span>
        <span><b>{guests.length - seated}</b> to seat</span>
        <span><b>{tables.length}</b> tables</span>
      </div>
      <button className="btn ghost" onClick={() => { if (confirm('Reset the room layout to the Brooklands plan? Guests are kept but will be unseated.')) void loadSample() }}>Reset layout</button>
      <Menu label="Export" primary>{(close) => (
        <>
          <button onClick={() => { window.location.href = '/api/export.xlsx'; close() }}>📊 Excel guest list (3 sheets)</button>
          <button onClick={() => { openPrint('alpha'); close() }}>🔤 Seating chart, A to Z</button>
          <button onClick={() => { openPrint('tables'); close() }}>🪑 Seating chart, by table</button>
          <button onClick={() => { openPrint('placecards'); close() }}>🏷 Place cards</button>
          <button onClick={() => { openPrint('tablecards'); close() }}>🔢 Table cards</button>
          <button onClick={() => { canvasApi.exportPng(); close() }}>🖼 Floor plan as PNG</button>
          <button onClick={() => { window.open('/view', '_blank'); close() }}>👀 Read only view</button>
        </>
      )}</Menu>
    </header>
  )
}
