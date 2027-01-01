import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { ELEMENT_PRESETS, TABLE_PRESETS } from '../types'
import type { ElementKind, TableKind } from '../types'
import { canvasApi } from './canvasApi'

function Menu({ label, children }: { label: string; children: (close: () => void) => React.ReactNode }) {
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
      <button className="btn" onClick={() => setOpen((o) => !o)}>{label} <span style={{ fontSize: 10, opacity: .6 }}>▾</span></button>
      {open && <div className="menu-list">{children(() => setOpen(false))}</div>}
    </div>
  )
}

export default function TopBar() {
  const { guests, tables, addTable, addElement, loadSample, room } = useStore()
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
      <div className="spacer" />
      <div className="stats">
        <span><b>{guests.length}</b> guests</span>
        <span><b>{seated}</b> seated</span>
        <span><b>{guests.length - seated}</b> to seat</span>
        <span><b>{tables.length}</b> tables</span>
      </div>
      <button className="btn ghost" onClick={() => { if (confirm('Reset the room layout to the Brooklands plan? Guests are kept but will be unseated.')) void loadSample() }}>Reset layout</button>
      <button className="btn primary" onClick={() => canvasApi.exportPng()}>Export PNG</button>
    </header>
  )
}
