import { useMemo, useState } from 'react'
import { useStore, guestName } from '../store'
import { initials } from '../geometry'
import { FAMILY_COLOURS } from '../types'
import type { Family, Guest } from '../types'

function GuestRow({ g, fam }: { g: Guest; fam: Family | null }) {
  const { tables, activeGuestId, setActiveGuest, seatGuest, deleteGuest, updateGuest, families } = useStore()
  const [editing, setEditing] = useState(false)
  const table = tables.find((t) => t.id === g.table_id)
  const active = activeGuestId === g.id

  if (editing) {
    return (
      <div className="add-row" style={{ marginTop: 4, marginLeft: 20 }}>
        <input defaultValue={g.first_name} placeholder="First name" id={`fn${g.id}`} />
        <input defaultValue={g.last_name} placeholder="Last name" id={`ln${g.id}`} />
        <select defaultValue={g.family_id ?? ''} id={`fam${g.id}`}>
          <option value="">No family</option>
          {families.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
        <select defaultValue={g.rsvp} id={`rsvp${g.id}`}>
          <option value="pending">RSVP pending</option><option value="yes">Attending</option><option value="no">Declined</option>
        </select>
        <input defaultValue={g.dietary} placeholder="Dietary needs" id={`diet${g.id}`} style={{ flexBasis: '100%' }} />
        <button className="btn sm primary" onClick={() => {
          const v = (id: string) => (document.getElementById(id) as HTMLInputElement | HTMLSelectElement).value
          void updateGuest(g.id, {
            first_name: v(`fn${g.id}`), last_name: v(`ln${g.id}`), family_id: v(`fam${g.id}`) ? Number(v(`fam${g.id}`)) : null,
            rsvp: v(`rsvp${g.id}`), dietary: v(`diet${g.id}`),
          })
          setEditing(false)
        }}>Save</button>
        <button className="btn sm ghost" onClick={() => setEditing(false)}>Cancel</button>
      </div>
    )
  }

  return (
    <div className={'guest' + (active ? ' active' : '') + (table ? ' seated' : '')} draggable
      onDragStart={(e) => { e.dataTransfer.setData('guest/id', String(g.id)); e.dataTransfer.effectAllowed = 'move' }}
      onClick={() => setActiveGuest(active ? null : g.id)} title="Click to pick up, then click a seat. Or drag onto the plan.">
      <div className="avatar" style={{ background: fam?.colour ?? '#9a948c' }}>{initials(g.first_name, g.last_name)}</div>
      <div className="label">
        <span className="n">{guestName(g)}{g.is_child ? ' (child)' : ''}</span>
        <span className="where">{table ? `${table.name}, seat ${(g.seat ?? 0) + 1}` : 'Not seated'}{g.dietary ? ` · ${g.dietary}` : ''}</span>
      </div>
      {g.rsvp !== 'pending' && <span className={'tag ' + g.rsvp}>{g.rsvp === 'yes' ? 'Yes' : 'No'}</span>}
      {table && <button className="icon" title="Unseat" onClick={(e) => { e.stopPropagation(); void seatGuest(g.id, null, null) }}>↩</button>}
      <button className="icon" title="Edit" onClick={(e) => { e.stopPropagation(); setEditing(true) }}>✎</button>
      <button className="icon" title="Remove guest" onClick={(e) => { e.stopPropagation(); if (confirm(`Remove ${guestName(g)}?`)) void deleteGuest(g.id) }}>✕</button>
    </div>
  )
}

function FamilyGroup({ fam, guests, open, toggle }: { fam: Family | null; guests: Guest[]; open: boolean; toggle: () => void }) {
  const { updateFamily, deleteFamily } = useStore()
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

export default function GuestPanel() {
  const { families, guests, addFamily, addGuest, addGuests } = useStore()
  const [q, setQ] = useState('')
  const [closed, setClosed] = useState<Set<number | 'none'>>(new Set())
  const [first, setFirst] = useState(''); const [last, setLast] = useState(''); const [famId, setFamId] = useState<string>('')
  const [newFam, setNewFam] = useState('')
  const [bulk, setBulk] = useState(false); const [bulkText, setBulkText] = useState('')

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return s ? guests.filter((g) => guestName(g).toLowerCase().includes(s)) : guests
  }, [guests, q])
  const groups = useMemo(() => {
    const m = new Map<number | 'none', Guest[]>()
    for (const g of filtered) { const k = g.family_id ?? 'none'; m.set(k, [...(m.get(k) ?? []), g]) }
    return m
  }, [filtered])
  const toggle = (k: number | 'none') => setClosed((c) => { const n = new Set(c); if (n.has(k)) n.delete(k); else n.add(k); return n })

  const submitGuest = async () => {
    if (!first.trim()) return
    await addGuest({ first_name: first.trim(), last_name: last.trim(), family_id: famId ? Number(famId) : null })
    setFirst(''); setLast('')
  }
  const submitBulk = async () => {
    const rows = bulkText.split('\n').map((l) => l.trim()).filter(Boolean)
    if (!rows.length) return
    await addGuests(rows.map((full) => { const [f, ...rest] = full.split(/\s+/); return { first_name: f, last_name: rest.join(' '), family_id: famId ? Number(famId) : null } }))
    setBulkText(''); setBulk(false)
  }
  const submitFamily = async () => {
    if (!newFam.trim()) return
    const fam = await addFamily({ name: newFam.trim(), colour: FAMILY_COLOURS[families.length % FAMILY_COLOURS.length] })
    setFamId(String(fam.id)); setNewFam('')
  }

  const unseated = guests.filter((g) => g.table_id === null).length
  return (
    <aside className="panel left">
      <div className="panel-head">
        <h2>Guests</h2>
        <div className="sub">{guests.length} guests · {unseated} still to seat</div>
      </div>
      <div className="panel-body">
        <input className="search" placeholder="Search guests" value={q} onChange={(e) => setQ(e.target.value)} />

        {guests.length === 0 && (
          <div className="empty">
            <h3>No guests yet</h3>
            <p>Add a family below, then add guests to it one at a time or paste a list.</p>
          </div>
        )}

        {families.map((f) => (groups.get(f.id)?.length || !q) ? (
          <FamilyGroup key={f.id} fam={f} guests={groups.get(f.id) ?? []} open={!closed.has(f.id)} toggle={() => toggle(f.id)} />
        ) : null)}
        {groups.get('none')?.length ? <FamilyGroup fam={null} guests={groups.get('none')!} open={!closed.has('none')} toggle={() => toggle('none')} /> : null}

        <div className="section-title">Add a family</div>
        <div className="add-row">
          <input placeholder="e.g. Bride's family" value={newFam} onChange={(e) => setNewFam(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void submitFamily()} />
          <button className="btn sm" onClick={() => void submitFamily()}>Add</button>
        </div>

        <div className="section-title">Add guests</div>
        <div className="add-row">
          <select value={famId} onChange={(e) => setFamId(e.target.value)} style={{ flexBasis: '100%' }}>
            <option value="">No family</option>
            {families.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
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
        </div>
      </div>
    </aside>
  )
}
