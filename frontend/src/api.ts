import type { Family, Guest, Plan, Room, RoomElement, Table } from './types'

async function req<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) throw new Error(`${method} ${path} failed: ${res.status} ${await res.text()}`)
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export interface SeatRow { id: number; table_id: number | null; seat: number | null }

export const api = {
  plan: () => req<Plan>('/api/plan'),
  saveLayout: (tables: { id: number; x: number; y: number; rotation?: number }[], elements: { id: number; x: number; y: number; rotation?: number }[]) =>
    req('/api/layout', 'PUT', { tables, elements }),
  updateRoom: (data: Partial<Room>) => req<Room>('/api/room', 'PATCH', data),
  lanIp: () => req<{ ip: string }>('/api/lan-ip'),

  createFamily: (data: Partial<Family>) => req<Family>('/api/families', 'POST', data),
  updateFamily: (id: number, data: Partial<Family>) => req<Family>(`/api/families/${id}`, 'PATCH', data),
  deleteFamily: (id: number) => req<void>(`/api/families/${id}`, 'DELETE'),

  createGuest: (data: Partial<Guest>) => req<Guest>('/api/guests', 'POST', data),
  createGuests: (data: Partial<Guest>[]) => req<Guest[]>('/api/guests/bulk', 'POST', data),
  updateGuest: (id: number, data: Partial<Guest>) => req<Guest[]>(`/api/guests/${id}`, 'PATCH', data),
  setPlusOnes: (id: number, count: number) => req<Plan>(`/api/guests/${id}/plus-ones`, 'PUT', { count }),
  seatGuest: (id: number, table_id: number | null, seat: number | null) =>
    req<Guest[]>(`/api/guests/${id}/seat`, 'PUT', { table_id, seat }),
  setSeating: (rows: SeatRow[]) => req<Guest[]>('/api/seating', 'PUT', rows),
  seatFamily: (table_id: number, family_id: number) =>
    req<{ guests: Guest[]; unplaced: number }>(`/api/tables/${table_id}/seat-family`, 'PUT', { family_id }),
  autoSeat: (family_id: number | null) => req<Plan>('/api/autoseat', 'POST', { family_id }),
  deleteGuest: (id: number) => req<void>(`/api/guests/${id}`, 'DELETE'),

  createTable: (data: Partial<Table>) => req<Table>('/api/tables', 'POST', data),
  updateTable: (id: number, data: Partial<Table>) => req<Table>(`/api/tables/${id}`, 'PATCH', data),
  deleteTable: (id: number) => req<void>(`/api/tables/${id}`, 'DELETE'),

  createElement: (data: Partial<RoomElement>) => req<RoomElement>('/api/elements', 'POST', data),
  updateElement: (id: number, data: Partial<RoomElement>) => req<RoomElement>(`/api/elements/${id}`, 'PATCH', data),
  deleteElement: (id: number) => req<void>(`/api/elements/${id}`, 'DELETE'),

  seed: () => req<Plan>('/api/seed', 'POST'),
  backup: () => req<Plan>('/api/backup'),
  restore: (plan: Plan) => req<Plan>('/api/restore', 'POST', plan),
  importFile: async (file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch('/api/import', { method: 'POST', body: fd })
    if (!res.ok) throw new Error(`Import failed: ${res.status} ${await res.text()}`)
    return res.json() as Promise<{ plan: Plan; added: number; updated: number; skipped: number; families_created: number; problems: string[] }>
  },
}
