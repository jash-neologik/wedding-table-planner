import type { Table, TableKind } from './types'

// All plan units are centimetres: 1 unit = 1 cm.
export const SEAT_R = 23 // chair drawn as a 46 cm circle
export const SEAT_GAP = 34 // distance from table edge to chair centre

export interface TableShape { kind: TableKind; w: number; h: number; r: number }

/** Table body dimensions (local coords, centred on 0,0). */
export function tableShape(kind: TableKind, capacity: number): TableShape {
  if (kind === 'round') {
    // 10 seater round is about 1.7 m across; scale gently with seat count
    const r = Math.max(60, Math.round(capacity * 8.5))
    return { kind, w: r * 2, h: r * 2, r }
  }
  if (kind === 'sweetheart') {
    const w = Math.max(150, capacity * 75)
    return { kind, w, h: 76, r: 0 }
  }
  // long: seats along both long sides plus one at each end
  const perSide = Math.ceil((capacity - 2) / 2)
  // trestle run: about 60 cm per person along each side, 76 cm wide
  const w = Math.max(180, perSide * 62 + 40)
  return { kind, w, h: 90, r: 0 }
}

/** Seat centres in table-local coordinates (before rotation). */
export function seatPositions(kind: TableKind, capacity: number): { x: number; y: number }[] {
  const s = tableShape(kind, capacity)
  const out: { x: number; y: number }[] = []
  if (kind === 'round') {
    const R = s.r + SEAT_GAP
    for (let i = 0; i < capacity; i++) {
      const a = -Math.PI / 2 + (i / capacity) * Math.PI * 2
      out.push({ x: Math.cos(a) * R, y: Math.sin(a) * R })
    }
    return out
  }
  if (kind === 'sweetheart') {
    const y = s.h / 2 + SEAT_GAP
    for (let i = 0; i < capacity; i++) {
      const x = ((i + 0.5) / capacity - 0.5) * s.w
      out.push({ x, y })
    }
    return out
  }
  // long
  const sideSeats = capacity - 2
  const top = Math.ceil(sideSeats / 2)
  const bottom = sideSeats - top
  const inner = s.w - 40
  for (let i = 0; i < top; i++) out.push({ x: ((i + 0.5) / top - 0.5) * inner, y: -(s.h / 2 + SEAT_GAP) })
  out.push({ x: s.w / 2 + SEAT_GAP, y: 0 })
  for (let i = 0; i < bottom; i++) out.push({ x: ((i + 0.5) / bottom - 0.5) * inner, y: s.h / 2 + SEAT_GAP })
  if (capacity >= 2) out.push({ x: -(s.w / 2 + SEAT_GAP), y: 0 })
  return out.slice(0, capacity)
}

/** Seat centres in room coordinates, after rotation and translation. */
export function seatWorldPositions(t: Table): { x: number; y: number }[] {
  const rad = (t.rotation * Math.PI) / 180
  const c = Math.cos(rad), s = Math.sin(rad)
  return seatPositions(t.kind, t.capacity).map((p) => ({
    x: t.x + p.x * c - p.y * s,
    y: t.y + p.x * s + p.y * c,
  }))
}

export function initials(first: string, last: string): string {
  return ((first[0] ?? '') + (last[0] ?? '')).toUpperCase()
}
