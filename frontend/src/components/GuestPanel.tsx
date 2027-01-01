import { useMemo, useRef, useState } from 'react'
import { useStore, guestName } from '../store'
import { initials } from '../geometry'
import { FAMILY_COLOURS, SIDE_COLOUR, STATUS_LABEL, mealOptions } from '../types'
import type { Family, Guest, Side, Status } from '../types'

const STATUS_KEYS = Object.keys(STATUS_LABEL) as Status[]

function PeoplePicker({ label, value, onChange, exclude }: { label: string; value: number[]; onChange: (ids: number[]) => void; exclude: number }) {
  const guests = useStore((s) => s.guests)
  const byId = new Map(guests.map((g) => [g.id, g]))
  return (
    <div className="field" style={{ flexBasis: '100%' }}>
      <label>{label}</label>
      <div className="chips" style={{ marginBottom: 4 }}>
        {value.map((id) => byId.get(id)).filter((g): g is Guest => !!g).map((g) => (
          <span className="chip" key={g.id}>{guestName(g)} <button className="x" style={{ border: 0, background: 'none', padding: '0 2px', cursor: 'pointer' }} onClick={() => onChange(value.filter((x) => x !== g.id))}>✕</button></span>
        ))}
      </div>
      <select value="" onChange={(e) => { const id = Number(e.target.value); if (id && !value.includes(id)) onChange([...value, id]) }}>
        <option value="">Add a person…</option>
        {guests.filter((g) => g.id !== exclude && !value.includes(g.id)).map((g) => <option key={g.id} value={g.id}>{guestName(g)}</option>)}
      </select>
    </div>
  )
}

function GuestEditor({ g, close }: { g: Guest; close: () => void }) {
  const { families, room, guests, updateGuest, setPlusOnes } = useStore()
  const [d, setD] = useState<Partial<Guest>>({
    first_name: g.first_name, last_name: g.last_name, family_id: g.family_id, invited_by: g.invited_by, rsvp: g.rsvp,
    meal: g.meal, dietary: g.dietary, is_child: g.is_child, high_chair: g.high_chair, keep_with: g.keep_with, keep_apart: g.keep_apart, notes: g.notes,
  })
  const plusOnes = guests.filter((x) => x.plus_one_of === g.id).length
  const [po, setPo] = useState(plusOnes)
  const meals = mealOptions(room)
  const save = async () => {
    await updateGuest(g.id, d)
    if (po !== plusOnes) await setPlusOnes(g.id, po)
    close()
  }
  return (
    <div className="add-row editor">
      <input value={d.first_name} placeholder="First name" onChange={(e) => setD({ ...d, first_name: e.target.value })} />
      <input value={d.last_name} placeholder="Last name" onChange={(e) => setD({ ...d, last_name: e.target.value })} />
      <select value={d.family_id ?? ''} onChange={(e) => setD({ ...d, family_id: e.target.value ? Number(e.target.value) : null })}>
        <option value="">No family</option>
        {families.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
      </select>
      <select value={d.invited_by} onChange={(e) => setD({ ...d, invited_by: e.target.value as Side })}>
        <option value="groom">Groom's guest</option><option value="bride">Bride's guest</option>
      </select>
      <select value={d.rsvp} onChange={(e) => setD({ ...d, rsvp: e.target.value as Status })}>
        {STATUS_KEYS.map((k) => <option key={k} value={k}>{STATUS_LABEL[k]}</option>)}
      </select>
      <select value={d.meal} onChange={(e) => setD({ ...d, meal: e.target.value })}>
        <option value="">Meal: not chosen</option>
        {meals.map((mo) => <option key={mo} value={mo}>{mo}</option>)}
        {d.meal && !meals.includes(d.meal) && <option value={d.meal}>{d.meal}</option>}
      </select>
      <input value={d.dietary} placeholder="Dietary needs / allergies" onChange={(e) => setD({ ...d, dietary: e.target.value })} style={{ flexBasis: '100%' }} />
      <label className="check"><input type="checkbox" checked={!!d.is_child} onChange={(e) => setD({ ...d, is_child: e.target.checked })} /> Child</label>
      <label className="check"><input type="checkbox" checked={!!d.high_chair} onChange={(e) => setD({ ...d, high_chair: e.target.checked })} /> High chair</label>
      {g.plus_one_of === null && (
        <label className="check">Plus ones <input type="number" min={0} max={10} value={po} onChange={(e) => setPo(Number(e.target.value))} style={{ width: 56, marginLeft: 6 }} /></label>
      )}
      <PeoplePicker label="Keep together with" value={d.keep_with ?? []} onChange={(keep_with) => setD({ ...d, keep_with })} exclude={g.id} />
      <PeoplePicker label="Keep apart from" value={d.keep_apart ?? []} onChange={(keep_apart) => setD({ ...d, keep_apart })} exclude={g.id} />
      <input value={d.notes} placeholder="Notes" onChange={(e) => setD({ ...d, notes: e.target.value })} style={{ flexBasis: '100%' }} />
      <button className="btn sm primary" onClick={() => void save()}>Save</button>
      <button className="btn sm ghost" onClick={close}>Cancel</button>
    </div>
  )
}

function GuestRow({ g, fam }: { g: Guest; fam: Family | null }) {
  const { tables, activeGuestId, setActiveGuest, seatGuest, deleteGuest, colourMode } = useStore()
  const [editing, setEditing] = useState(false)
  const table = tables.find((t) => t.id === g.table_id)
  const active = activeGuestId === g.id
  if (editing) return <GuestEditor g={g} close={() => setEditing(false)} />
  const colour = colourMode === 'side' ? SIDE_COLOUR[g.invited_by] : fam?.colour ?? '#9a948c'
  const extras = [g.is_child ? 'child' : '', g.high_chair ? 'high chair' : '', g.dietary].filter(Boolean).join(' · ')
  return (
    <div className={'guest' + (active ? ' active' : '') + (table ? ' seated' : '') + (g.plus_one_of ? ' plusone' : '')} draggable
      onDragStart={(e) => { e.dataTransfer.setData('guest/id', String(g.id)); e.dataTransfer.effectAllowed = 'move' }}
      onClick={() => setActiveGuest(active ? null : g.id)} title="Click to pick up, then click a seat. Or drag onto the plan.">
      <div className="avatar" style={{ background: colour }}>{g.plus_one_of ? '+1' : initials(g.first_name, g.last_name)}</div>
      <div className="label">
        <span className="n">{guestName(g)}</span>
        <span className="where">{table ? `${table.name}, seat ${(g.seat ?? 0) + 1}` : 'Not seated'}{extras ? ` · ${extras}` : ''}</span>
      </div>
      <span className={'tag side ' + g.invited_by} title={g.invited_by === 'bride' ? "Bride's guest" : "Groom's guest"}>{g.invited_by === 'bride' ? 'B' : 'G'}</span>
      {g.rsvp !== 'invited' && <span className={'tag ' + g.rsvp}>{STATUS_LABEL[g.rsvp]}</span>}
      {table && <button className="icon" title="Unseat" onClick={(e) => { e.stopPropagation(); void seatGuest(g.id, null, null) }}>↩</button>}
      <button className="icon" title="Edit" onClick={(e) => { e.stopPropagation(); setEditing(true) }}>✎</button>
      <button className="icon" title="Remove guest" onClick={(e) => { e.stopPropagation(); if (confirm(`Remove ${guestName(g)}?`)) void deleteGuest(g.id) }}>✕</button>
    </div>
  )
}

function FamilyGroup({ fam, guests, open, toggle }: { fam: Family | null; guests: Guest[]; open: boolean; toggle: () => void }) {
  const { updateFamily, deleteFamily, autoSeat } = useStore()
  const seated = guests.filter((g) => g.table_id !== null).length
  return (
    <div className="family">
      <div className="family-head" onClick={toggle} draggable={!!fam}
        title={fam ? 'Drag this family onto a table to seat everyone in it' : undefined}
        onDragStart={(e) => { if (!fam) return; e.dataTransfer.setData('family/id', String(fam.id)); e.dataTransfer.effectAllowed = 'move' }}>
        <span className="chev">{open ? '▾' : '▸'}</span>
        <span className="dot" style={{ background: fam?.colour ?? '#9a948c' }} />
        <span className="name">{fam?.name ?? 'No family'}</span>
        {fam && (
          <span className="actions">
            <button className="btn sm ghost" title="Auto seat this family" onClick={(e) => { e.stopPropagation(); void autoSeat(fam.id) }}>⚡</button>
            <button className="btn sm ghost" title="Change colour" onClick={(e) => { e.stopPropagation(); const i = FAMILY_COLOURS.indexOf(fam.colour); void updateFamily(fam.id, { colour: FAMILY_COLOURS[(i + 1) % FAMILY_COLOURS.length] }) }}>◐</button>
            <button className="btn sm ghost" title="Rename" onClick={(e) => { e.stopPropagation(); const n = prompt('Family name', fam.name); if (n) void updateFamily(fam.id, { name: n }) }}>✎</button>
            <button className="btn sm ghost" title="Delete family (guests are kept)" onClick={(e) => { e.stopPropagation(); if (confirm(`Delete ${fam.name}? Guests will be kept.`)) void deleteFamily(fam.id) }}>✕</button>
          </span>
        )}
        <span className="count">{seated}/{guests.length}</span>
      </div>
      {open && guests.map((g) => <GuestRow key={g.id} g={g} fam={fam} />)}
    </div>
  )
}

type Filter = 'all' | 'unseated' | 'seated' | 'yes' | 'no' | 'invited' | 'not_invited' | 'bride' | 'groom' | 'dietary' | 'children'

export default function GuestPanel() {
  const { families, guests, addFamily, addGuest, addGuests, importFile } = useStore()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [closed, setClosed] = useState<Set<number | 'none'>>(new Set())
  const [first, setFirst] = useState(''); const [last, setLast] = useState(''); const [famId, setFamId] = useState<string>(''); const [side, setSide] = useState<Side>('groom')
  const [newFam, setNewFam] = useState('')
  const [bulk, setBulk] = useState(false); const [bulkText, setBulkText] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return guests.filter((g) => {
      if (s && !guestName(g).toLowerCase().includes(s)) return false
      switch (filter) {
        case 'unseated': return g.table_id === null
        case 'seated': return g.table_id !== null
        case 'yes': case 'no': case 'invited': case 'not_invited': return g.rsvp === filter
        case 'bride': case 'groom': return g.invited_by === filter
        case 'dietary': return !!g.dietary.trim()
        case 'children': return g.is_child || g.high_chair
        default: return true
      }
    })
  }, [guests, q, filter])
  const groups = useMemo(() => {
    const m = new Map<number | 'none', Guest[]>()
    for (const g of filtered) { const k = g.family_id ?? 'none'; m.set(k, [...(m.get(k) ?? []), g]) }
    return m
  }, [filtered])
  const toggle = (k: number | 'none') => setClosed((c) => { const n = new Set(c); if (n.has(k)) n.delete(k); else n.add(k); return n })
  const exists = (f: string, l: string) => guests.some((g) => g.first_name.trim().toLowerCase() === f.trim().toLowerCase() && g.last_name.trim().toLowerCase() === l.trim().toLowerCase())

  const submitGuest = async () => {
    if (!first.trim()) return
    if (exists(first, last) && !confirm(`${first.trim()} ${last.trim()} is already on the list. Add again?`)) return
    await addGuest({ first_name: first.trim(), last_name: last.trim(), family_id: famId ? Number(famId) : null, invited_by: side })
    setFirst(''); setLast('')
  }
  const submitBulk = async () => {
    const rows = bulkText.split('\n').map((l) => l.trim()).filter(Boolean)
    if (!rows.length) return
    const parsed = rows.map((full) => { const [f, ...rest] = full.split(/\s+/); return { first_name: f, last_name: rest.join(' ') } })
    const fresh = parsed.filter((p) => !exists(p.first_name, p.last_name))
    const dupes = parsed.length - fresh.length
    if (fresh.length) await addGuests(fresh.map((p) => ({ ...p, family_id: famId ? Number(famId) : null, invited_by: side })))
    useStore.setState({ notice: `Added ${fresh.length}${dupes ? `, skipped ${dupes} already on the list` : ''}.` })
    setBulkText(''); setBulk(false)
  }
  const submitFamily = async () => {
    if (!newFam.trim()) return
    const fam = await addFamily({ name: newFam.trim(), colour: FAMILY_COLOURS[families.length % FAMILY_COLOURS.length] })
    setFamId(String(fam.id)); setNewFam('')
  }

  const unseated = guests.filter((g) => g.table_id === null).length
  const bride = guests.filter((g) => g.invited_by === 'bride').length
  return (
    <aside className="panel left">
      <div className="panel-head">
        <h2>Guests</h2>
        <div className="sub">{guests.length} guests · {unseated} to seat · {bride} bride, {guests.length - bride} groom</div>
      </div>
      <div className="panel-body">
        <div style={{ display: 'flex', gap: 6 }}>
          <input className="search" placeholder="Search guests" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="search" style={{ flex: '0 0 120px' }} value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
            <option value="all">Everyone</option><option value="unseated">Unseated</option><option value="seated">Seated</option>
            <option value="yes">Attending</option><option value="invited">Invited, no reply</option><option value="no">Declined</option><option value="not_invited">Not invited</option>
            <option value="bride">Bride's guests</option><option value="groom">Groom's guests</option>
            <option value="dietary">Dietary needs</option><option value="children">Children</option>
          </select>
        </div>

        {guests.length === 0 && (
          <div className="empty">
            <h3>No guests yet</h3>
            <p>Add a family below, then add guests to it one at a time, paste a list, or import a spreadsheet.</p>
          </div>
        )}

        {families.map((f) => (groups.get(f.id)?.length || (!q && filter === 'all')) ? (
          <FamilyGroup key={f.id} fam={f} guests={groups.get(f.id) ?? []} open={!closed.has(f.id)} toggle={() => toggle(f.id)} />
        ) : null)}
        {groups.get('none')?.length ? <FamilyGroup fam={null} guests={groups.get('none')!} open={!closed.has('none')} toggle={() => toggle('none')} /> : null}

        <div className="section-title">Add a family</div>
        <div className="add-row">
          <input placeholder="e.g. Mum's side" value={newFam} onChange={(e) => setNewFam(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void submitFamily()} />
          <button className="btn sm" onClick={() => void submitFamily()}>Add</button>
        </div>

        <div className="section-title">Add guests</div>
        <div className="add-row">
          <select value={famId} onChange={(e) => setFamId(e.target.value)}>
            <option value="">No family</option>
            {families.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <select value={side} onChange={(e) => setSide(e.target.value as Side)} style={{ flex: '0 0 120px' }}>
            <option value="groom">Groom's guest</option><option value="bride">Bride's guest</option>
          </select>
          {bulk ? (
            <>
              <textarea rows={6} placeholder={'One guest per line\nJane Smith\nJohn Smith'} value={bulkText} onChange={(e) => setBulkText(e.target.value)}
                style={{ flexBasis: '100%', padding: 8, border: '1px solid var(--line)', borderRadius: 8 }} />
              <button className="btn sm primary" onClick={() => void submitBulk()}>Add all</button>
              <button className="btn sm ghost" onClick={() => setBulk(false)}>Single</button>
            </>
          ) : (
            <>
              <input placeholder="First name" value={first} onChange={(e) => setFirst(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void submitGuest()} />
              <input placeholder="Last name" value={last} onChange={(e) => setLast(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void submitGuest()} />
              <button className="btn sm primary" onClick={() => void submitGuest()}>Add</button>
              <button className="btn sm ghost" onClick={() => setBulk(true)} title="Paste a list of names">Paste list</button>
            </>
          )}
          <button className="btn sm ghost" onClick={() => fileRef.current?.click()} title="Import an Excel or CSV file with columns such as First name, Last name, Family, Invited by, Status, Meal, Dietary">Import Excel / CSV</button>
          <input ref={fileRef} type="file" accept=".xlsx,.csv,.txt" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = '' }} />
        </div>
      </div>
    </aside>
  )
}
