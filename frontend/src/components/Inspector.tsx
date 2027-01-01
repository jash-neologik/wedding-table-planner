import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore, guestName } from '../store'
import { api } from '../api'
import { computeWarnings } from '../warnings'
import { ELEMENT_PRESETS, SIDE_COLOUR, STATUS_LABEL, TABLE_PRESETS } from '../types'
import type { ElementKind, Guest, Plan, TableKind } from '../types'

function NumberField({ label, value, onCommit, step = 1 }: { label: string; value: number; onCommit: (v: number) => void; step?: number }) {
  const [v, setV] = useState(String(value))
  useEffect(() => setV(String(value)), [value])
  return (
    <div className="field">
      <label>{label}</label>
      <input type="number" step={step} value={v} onChange={(e) => setV(e.target.value)}
        onBlur={() => { const n = Number(v); if (!Number.isNaN(n) && n !== value) onCommit(n) }}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
    </div>
  )
}

function TextField({ label, value, onCommit, hint }: { label: string; value: string; onCommit: (v: string) => void; hint?: string }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return (
    <div className="field">
      <label>{label}</label>
      <input value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onCommit(v)} placeholder={hint}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
    </div>
  )
}

function MealCounts({ guests }: { guests: Guest[] }) {
  const counts = new Map<string, number>()
  for (const g of guests) counts.set(g.meal || 'Not chosen', (counts.get(g.meal || 'Not chosen') ?? 0) + 1)
  if (!guests.length) return null
  return <>{[...counts.entries()].sort().map(([k, n]) => <div className="kv" key={k}><span>{k}</span><span>{n}</span></div>)}</>
}

function TableInspector({ id }: { id: number }) {
  const { tables, guests, families, updateTable, deleteTable, seatGuest, seatFamily, activeGuestId, setActiveGuest, colourMode } = useStore()
  const [over, setOver] = useState<number | null>(null)
  const t = tables.find((x) => x.id === id)
  const warnings = useMemo(() => computeWarnings(guests, tables, families).filter((w) => w.table_ids.includes(id)), [guests, tables, families, id])
  if (!t) return null
  const seated = guests.filter((g) => g.table_id === t.id)
  const byseat = new Map(seated.map((g) => [g.seat, g]))
  const bride = seated.filter((g) => g.invited_by === 'bride').length
  return (
    <>
      <div className="panel-head"><h2>{t.name}</h2><div className="sub">{TABLE_PRESETS[t.kind].label.replace(/ \(\d+\)/, '')} · {seated.length} of {t.capacity} seated · {bride} bride, {seated.length - bride} groom</div></div>
      <div className="panel-body">
        <TextField label="Name" value={t.name} onCommit={(name) => void updateTable(t.id, { name })} />
        <div className="field-row">
          <div className="field">
            <label>Shape</label>
            <select value={t.kind} onChange={(e) => { const kind = e.target.value as TableKind; void updateTable(t.id, { kind, capacity: TABLE_PRESETS[kind].capacity }) }}>
              <option value="round">Round</option><option value="long">Long</option><option value="sweetheart">Sweetheart</option>
            </select>
          </div>
          <NumberField label="Seats" value={t.capacity} onCommit={(capacity) => void updateTable(t.id, { capacity: Math.max(1, Math.min(30, Math.round(capacity))) })} />
        </div>
        <div className="field-row">
          <NumberField label="Rotation" value={t.rotation} step={15} onCommit={(rotation) => void updateTable(t.id, { rotation })} />
          <div className="field"><label>Position (m)</label><input value={`${(t.x / 100).toFixed(1)}, ${(t.y / 100).toFixed(1)}`} readOnly /></div>
        </div>

        {warnings.length > 0 && <>
          <div className="section-title">Check</div>
          <div className="chips">{warnings.map((w, i) => <span className="chip warn" key={i}>{w.text}</span>)}</div>
        </>}

        <div className="section-title">Seats</div>
        <ul className="seat-list">
          {Array.from({ length: t.capacity }).map((_, i) => {
            const g = byseat.get(i)
            const fam = g ? families.find((f) => f.id === g.family_id) : null
            const colour = g ? (colourMode === 'side' ? SIDE_COLOUR[g.invited_by] : fam?.colour ?? '#9a948c') : undefined
            return (
              <li key={i} className={over === i ? 'drop-target' : ''}
                onDragOver={(e) => { e.preventDefault(); setOver(i) }} onDragLeave={() => setOver(null)}
                onDrop={(e) => { e.preventDefault(); setOver(null); const fid = Number(e.dataTransfer.getData('family/id')); if (fid) { void seatFamily(t.id, fid); return } const gid = Number(e.dataTransfer.getData('guest/id')); if (gid) void seatGuest(gid, t.id, i) }}
                onClick={() => { if (activeGuestId !== null) void seatGuest(activeGuestId, t.id, i); else if (g) setActiveGuest(g.id) }}>
                <span className={'num' + (g ? ' filled' : '')} style={colour ? { background: colour } : undefined}>{i + 1}</span>
                <span className={'nm' + (g ? '' : ' empty')}>{g ? guestName(g) : 'Empty'}{g?.meal ? <small style={{ color: 'var(--muted)' }}> · {g.meal}</small> : null}</span>
                {g && <button className="x" title="Unseat" onClick={(e) => { e.stopPropagation(); void seatGuest(g.id, null, null) }}>✕</button>}
              </li>
            )
          })}
        </ul>

        <div className="section-title">Meals at this table</div>
        <MealCounts guests={seated} />
        {seated.some((g) => g.dietary) && <div className="chips" style={{ marginTop: 8 }}>{seated.filter((g) => g.dietary).map((g) => <span className="chip" key={g.id}>{guestName(g)}: {g.dietary}</span>)}</div>}

        <div style={{ marginTop: 16, display: 'flex', gap: 8 }}>
          <button className="btn danger" onClick={() => { if (confirm(`Delete ${t.name}? Seated guests go back to the list.`)) void deleteTable(t.id) }}>Delete table</button>
        </div>
      </div>
    </>
  )
}

function ElementInspector({ id }: { id: number }) {
  const { elements, updateElement, deleteElement } = useStore()
  const e = elements.find((x) => x.id === id)
  if (!e) return null
  return (
    <>
      <div className="panel-head"><h2>{e.label || ELEMENT_PRESETS[e.kind].label}</h2><div className="sub">Room feature</div></div>
      <div className="panel-body">
        <TextField label="Label" value={e.label} onCommit={(label) => void updateElement(e.id, { label })} />
        <div className="field">
          <label>Type</label>
          <select value={e.kind} onChange={(ev) => void updateElement(e.id, { kind: ev.target.value as ElementKind })}>
            {(Object.keys(ELEMENT_PRESETS) as ElementKind[]).map((k) => <option key={k} value={k}>{ELEMENT_PRESETS[k].label}</option>)}
          </select>
        </div>
        <div className="field-row">
          <NumberField label="Width (cm)" value={e.width} step={10} onCommit={(width) => void updateElement(e.id, { width: Math.max(10, width) })} />
          <NumberField label="Depth (cm)" value={e.height} step={10} onCommit={(height) => void updateElement(e.id, { height: Math.max(10, height) })} />
        </div>
        <NumberField label="Rotation" value={e.rotation} step={15} onCommit={(rotation) => void updateElement(e.id, { rotation })} />
        <div style={{ marginTop: 16 }}>
          <button className="btn danger" onClick={() => void deleteElement(e.id)}>Delete</button>
        </div>
      </div>
    </>
  )
}

function ShareLink() {
  const [url, setUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  useEffect(() => { api.lanIp().then(({ ip }) => setUrl(`http://${ip}:${window.location.port || 80}/view`)).catch(() => setUrl(null)) }, [])
  if (!url) return null
  return (
    <div className="field">
      <label>Read only link (same wifi)</label>
      <div style={{ display: 'flex', gap: 6 }}>
        <input value={url} readOnly onFocus={(e) => e.target.select()} />
        <button className="btn sm" onClick={() => { void navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>{copied ? 'Copied' : 'Copy'}</button>
      </div>
    </div>
  )
}

function RoomInspector() {
  const { room, updateRoom, guests, tables, families, colourMode, setColourMode, autoSeat, restore } = useStore()
  const fileRef = useRef<HTMLInputElement>(null)
  const seated = guests.filter((g) => g.table_id !== null).length
  const capacity = tables.reduce((n, t) => n + t.capacity, 0)
  const warnings = useMemo(() => computeWarnings(guests, tables, families), [guests, tables, families])
  const count = (f: (g: Guest) => boolean) => guests.filter(f).length
  const downloadBackup = async () => {
    const plan = await api.backup()
    const blob = new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `table-plan-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click()
  }
  const restoreFile = async (f: File) => {
    const plan = JSON.parse(await f.text()) as Plan
    if (!plan.guests || !plan.tables) { alert('That file is not a table plan backup.'); return }
    if (confirm(`Replace everything with this backup (${plan.guests.length} guests, ${plan.tables.length} tables)? This cannot be undone.`)) await restore(plan)
  }
  return (
    <>
      <div className="panel-head"><h2>Reception room</h2><div className="sub">Select a table or feature to edit it</div></div>
      <div className="panel-body">
        <TextField label="Venue / room name" value={room.name} onCommit={(name) => void updateRoom({ name })} />
        <div className="field-row">
          <NumberField label="Length (m)" value={room.width / 100} step={0.5} onCommit={(m) => void updateRoom({ width: Math.max(400, Math.round(m * 100)) })} />
          <NumberField label="Width (m)" value={room.height / 100} step={0.5} onCommit={(m) => void updateRoom({ height: Math.max(300, Math.round(m * 100)) })} />
        </div>
        <TextField label="Meal options (comma separated)" value={room.meal_options} hint="Meat, Vegetarian, Vegan, Child" onCommit={(meal_options) => void updateRoom({ meal_options })} />
        <div className="field">
          <label>Colour seats by</label>
          <div className="seg">
            <button className={colourMode === 'family' ? 'on' : ''} onClick={() => setColourMode('family')}>Family</button>
            <button className={colourMode === 'side' ? 'on' : ''} onClick={() => setColourMode('side')}>Bride / groom</button>
          </div>
        </div>

        <div className="section-title">Summary</div>
        <div className="kv"><span>Guests</span><span>{guests.length}</span></div>
        <div className="kv"><span>Bride's guests / groom's guests</span><span>{count((g) => g.invited_by === 'bride')} / {count((g) => g.invited_by === 'groom')}</span></div>
        <div className="kv"><span>Seated / still to seat</span><span>{seated} / {guests.length - seated}</span></div>
        {(Object.keys(STATUS_LABEL) as (keyof typeof STATUS_LABEL)[]).map((k) => <div className="kv" key={k}><span>{STATUS_LABEL[k]}</span><span>{count((g) => g.rsvp === k)}</span></div>)}
        <div className="kv"><span>Children / high chairs</span><span>{count((g) => g.is_child)} / {count((g) => g.high_chair)}</span></div>
        <div className="kv"><span>Floor area</span><span>{Math.round(room.width * room.height / 10000)} m{'\u00B2'}</span></div>
        <div className="kv"><span>Tables / total seats</span><span>{tables.length} / {capacity}</span></div>
        <div className="kv"><span>Spare seats</span><span style={{ color: capacity - guests.length < 0 ? 'var(--danger)' : undefined }}>{capacity - guests.length}</span></div>

        <div className="section-title">Meals (seated guests)</div>
        <MealCounts guests={guests.filter((g) => g.table_id !== null)} />

        {families.length > 0 && <>
          <div className="section-title">By family</div>
          {families.map((f) => {
            const gs = guests.filter((g) => g.family_id === f.id)
            return <div className="kv" key={f.id}><span><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 9, background: f.colour, marginRight: 8 }} />{f.name}</span><span>{gs.filter((g) => g.table_id !== null).length}/{gs.length}</span></div>
          })}
        </>}

        <div className="section-title">Things to check{warnings.length ? ` (${warnings.length})` : ''}</div>
        {warnings.length === 0 ? <div style={{ color: 'var(--muted)' }}>Nothing flagged.</div> : <div className="chips">{warnings.map((w, i) => <span className="chip warn" key={i}>{w.text}</span>)}</div>}

        <div className="section-title">Tools</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button className="btn" onClick={() => { if (confirm('Seat everyone who is unseated, keeping families together? You can undo afterwards.')) void autoSeat(null) }}>⚡ Auto seat everyone unseated</button>
          <button className="btn" onClick={() => void downloadBackup()}>Download backup (JSON)</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Restore from backup…</button>
          <input ref={fileRef} type="file" accept=".json" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) void restoreFile(f); e.target.value = '' }} />
        </div>
        <div style={{ marginTop: 12 }}><ShareLink /></div>
      </div>
    </>
  )
}

export default function Inspector() {
  const selection = useStore((s) => s.selection)
  return (
    <aside className="panel right">
      {selection?.type === 'table' ? <TableInspector id={selection.id} /> : selection?.type === 'element' ? <ElementInspector id={selection.id} /> : <RoomInspector />}
    </aside>
  )
}
