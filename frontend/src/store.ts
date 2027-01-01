import { create } from 'zustand'
import { api } from './api'
import type { Family, Guest, Plan, Room, RoomElement, Selection, Table, TableKind, ElementKind } from './types'
import { ELEMENT_PRESETS, TABLE_PRESETS } from './types'

interface State extends Plan {
  loaded: boolean
  selection: Selection
  activeGuestId: number | null // guest picked up from the list, waiting for a seat click
  error: string | null
  notice: string | null
  load: () => Promise<void>
  select: (s: Selection) => void
  setActiveGuest: (id: number | null) => void

  updateRoom: (d: Partial<Room>) => Promise<void>
  addFamily: (d: Partial<Family>) => Promise<Family>
  updateFamily: (id: number, d: Partial<Family>) => Promise<void>
  deleteFamily: (id: number) => Promise<void>

  addGuest: (d: Partial<Guest>) => Promise<void>
  addGuests: (d: Partial<Guest>[]) => Promise<void>
  updateGuest: (id: number, d: Partial<Guest>) => Promise<void>
  deleteGuest: (id: number) => Promise<void>
  seatGuest: (id: number, table_id: number | null, seat: number | null) => Promise<void>
  seatFamily: (table_id: number, family_id: number) => Promise<void>

  addTable: (kind: TableKind, at?: { x: number; y: number }) => Promise<void>
  updateTable: (id: number, d: Partial<Table>) => Promise<void>
  moveTable: (id: number, x: number, y: number, rotation?: number) => void
  deleteTable: (id: number) => Promise<void>

  addElement: (kind: ElementKind, at?: { x: number; y: number }) => Promise<void>
  updateElement: (id: number, d: Partial<RoomElement>) => Promise<void>
  moveElement: (id: number, x: number, y: number, rotation?: number) => void
  deleteElement: (id: number) => Promise<void>

  loadSample: () => Promise<void>
}

const wrap = async <T,>(set: (p: Partial<State>) => void, fn: () => Promise<T>): Promise<T> => {
  try {
    return await fn()
  } catch (e) {
    set({ error: (e as Error).message })
    throw e
  }
}

export const useStore = create<State>((set, get) => ({
  room: { id: 1, name: 'Reception', width: 6500, height: 1500 },
  families: [], guests: [], tables: [], elements: [],
  loaded: false, selection: null, activeGuestId: null, error: null, notice: null,

  load: async () => {
    const plan = await wrap(set, api.plan)
    set({ ...plan, loaded: true })
  },
  select: (selection) => set({ selection }),
  setActiveGuest: (activeGuestId) => set({ activeGuestId }),

  updateRoom: async (d) => {
    const room = await wrap(set, () => api.updateRoom(d))
    set({ room })
  },

  addFamily: async (d) => {
    const fam = await wrap(set, () => api.createFamily(d))
    set({ families: [...get().families, fam].sort((a, b) => a.name.localeCompare(b.name)) })
    return fam
  },
  updateFamily: async (id, d) => {
    const fam = await wrap(set, () => api.updateFamily(id, d))
    set({ families: get().families.map((f) => (f.id === id ? fam : f)) })
  },
  deleteFamily: async (id) => {
    await wrap(set, () => api.deleteFamily(id))
    set({
      families: get().families.filter((f) => f.id !== id),
      guests: get().guests.map((g) => (g.family_id === id ? { ...g, family_id: null } : g)),
    })
  },

  addGuest: async (d) => {
    const g = await wrap(set, () => api.createGuest(d))
    set({ guests: [...get().guests, g] })
  },
  addGuests: async (d) => {
    const gs = await wrap(set, () => api.createGuests(d))
    set({ guests: [...get().guests, ...gs] })
  },
  updateGuest: async (id, d) => {
    const g = await wrap(set, () => api.updateGuest(id, d))
    set({ guests: get().guests.map((x) => (x.id === id ? g : x)) })
  },
  deleteGuest: async (id) => {
    await wrap(set, () => api.deleteGuest(id))
    set({ guests: get().guests.filter((g) => g.id !== id), activeGuestId: get().activeGuestId === id ? null : get().activeGuestId })
  },
  seatGuest: async (id, table_id, seat) => {
    const changed = await wrap(set, () => api.seatGuest(id, table_id, seat))
    const map = new Map(changed.map((g) => [g.id, g]))
    set({ guests: get().guests.map((g) => map.get(g.id) ?? g), activeGuestId: null })
  },

  seatFamily: async (table_id, family_id) => {
    const res = await wrap(set, () => api.seatFamily(table_id, family_id))
    const map = new Map(res.guests.map((g) => [g.id, g]))
    const table = get().tables.find((t) => t.id === table_id)
    const fam = get().families.find((f) => f.id === family_id)
    const notice = res.unplaced > 0
      ? `${res.guests.length} seated at ${table?.name ?? 'the table'}. ${res.unplaced} from ${fam?.name ?? 'the family'} did not fit and were left where they were.`
      : `${res.guests.length} from ${fam?.name ?? 'the family'} seated at ${table?.name ?? 'the table'}.`
    set({ guests: get().guests.map((g) => map.get(g.id) ?? g), activeGuestId: null, notice })
  },

  addTable: async (kind, at) => {
    const n = get().tables.filter((t) => t.kind === kind).length + 1
    const name = kind === 'sweetheart' ? 'Top table' : `Table ${get().tables.length + 1}`
    const t = await wrap(set, () =>
      api.createTable({ name, kind, capacity: TABLE_PRESETS[kind].capacity, x: at?.x ?? 400 + n * 60, y: at?.y ?? 400 + n * 60 }),
    )
    set({ tables: [...get().tables, t], selection: { type: 'table', id: t.id } })
  },
  updateTable: async (id, d) => {
    const t = await wrap(set, () => api.updateTable(id, d))
    // capacity shrink can unseat guests server side; mirror that locally
    set({
      tables: get().tables.map((x) => (x.id === id ? t : x)),
      guests: get().guests.map((g) => (g.table_id === id && g.seat !== null && g.seat >= t.capacity ? { ...g, table_id: null, seat: null } : g)),
    })
  },
  moveTable: (id, x, y, rotation) => {
    set({ tables: get().tables.map((t) => (t.id === id ? { ...t, x, y, rotation: rotation ?? t.rotation } : t)) })
    void api.updateTable(id, { x, y, ...(rotation !== undefined ? { rotation } : {}) }).catch((e) => set({ error: e.message }))
  },
  deleteTable: async (id) => {
    await wrap(set, () => api.deleteTable(id))
    set({
      tables: get().tables.filter((t) => t.id !== id),
      guests: get().guests.map((g) => (g.table_id === id ? { ...g, table_id: null, seat: null } : g)),
      selection: null,
    })
  },

  addElement: async (kind, at) => {
    const p = ELEMENT_PRESETS[kind]
    const e = await wrap(set, () =>
      api.createElement({ kind, label: p.label, width: p.width, height: p.height, x: at?.x ?? 400, y: at?.y ?? 400 }),
    )
    set({ elements: [...get().elements, e], selection: { type: 'element', id: e.id } })
  },
  updateElement: async (id, d) => {
    const e = await wrap(set, () => api.updateElement(id, d))
    set({ elements: get().elements.map((x) => (x.id === id ? e : x)) })
  },
  moveElement: (id, x, y, rotation) => {
    set({ elements: get().elements.map((e) => (e.id === id ? { ...e, x, y, rotation: rotation ?? e.rotation } : e)) })
    void api.updateElement(id, { x, y, ...(rotation !== undefined ? { rotation } : {}) }).catch((e) => set({ error: e.message }))
  },
  deleteElement: async (id) => {
    await wrap(set, () => api.deleteElement(id))
    set({ elements: get().elements.filter((e) => e.id !== id), selection: null })
  },

  loadSample: async () => {
    const plan = await wrap(set, api.seed)
    set({ ...plan, selection: null, activeGuestId: null })
  },
}))

/** Derived helpers */
export const guestName = (g: Guest) => `${g.first_name} ${g.last_name}`.trim()
export const familyOf = (s: Pick<State, 'families'>, g: Guest) => s.families.find((f) => f.id === g.family_id) ?? null
