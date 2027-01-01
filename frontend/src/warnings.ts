import type { Family, Guest, Table } from './types'

export interface Warning { kind: string; text: string; table_ids: number[]; guest_ids: number[] }

const name = (g: Guest) => `${g.first_name} ${g.last_name}`.trim()

/** Things worth a second look. Computed on the client from the current plan. */
export function computeWarnings(guests: Guest[], tables: Table[], families: Family[]): Warning[] {
  const out: Warning[] = []
  const byId = new Map(guests.map((g) => [g.id, g]))
  const tname = (id: number | null) => tables.find((t) => t.id === id)?.name ?? 'a table'

  for (const g of guests) {
    if (g.table_id === null) continue
    if (g.rsvp === 'no') out.push({ kind: 'declined', text: `${name(g)} declined but is seated at ${tname(g.table_id)}.`, table_ids: [g.table_id], guest_ids: [g.id] })
    if (g.rsvp === 'not_invited') out.push({ kind: 'not_invited', text: `${name(g)} is seated at ${tname(g.table_id)} but not yet invited.`, table_ids: [g.table_id], guest_ids: [g.id] })
    if (g.plus_one_of !== null) {
      const host = byId.get(g.plus_one_of)
      if (host && host.table_id !== g.table_id) out.push({ kind: 'plus_one', text: `${name(g)} is not at the same table as ${name(host)}.`, table_ids: [g.table_id, host.table_id].filter((x): x is number => x !== null), guest_ids: [g.id, host.id] })
    }
    for (const otherId of g.keep_apart) {
      const o = byId.get(otherId)
      if (o && o.table_id === g.table_id && g.id < o.id) out.push({ kind: 'keep_apart', text: `${name(g)} and ${name(o)} should be kept apart but are both at ${tname(g.table_id)}.`, table_ids: [g.table_id], guest_ids: [g.id, o.id] })
    }
    for (const otherId of g.keep_with) {
      const o = byId.get(otherId)
      if (o && o.table_id !== null && o.table_id !== g.table_id && g.id < o.id) out.push({ kind: 'keep_with', text: `${name(g)} and ${name(o)} should sit together but are at ${tname(g.table_id)} and ${tname(o.table_id)}.`, table_ids: [g.table_id, o.table_id], guest_ids: [g.id, o.id] })
    }
  }

  for (const t of tables) {
    const n = guests.filter((g) => g.table_id === t.id).length
    if (n > t.capacity) out.push({ kind: 'over', text: `${t.name} has ${n} people for ${t.capacity} seats.`, table_ids: [t.id], guest_ids: [] })
  }

  for (const f of families) {
    const seated = guests.filter((g) => g.family_id === f.id && g.table_id !== null)
    const tids = [...new Set(seated.map((g) => g.table_id as number))]
    if (tids.length > 1) out.push({ kind: 'split', text: `${f.name} is split across ${tids.map(tname).join(', ')}.`, table_ids: tids, guest_ids: seated.map((g) => g.id) })
  }
  return out
}
