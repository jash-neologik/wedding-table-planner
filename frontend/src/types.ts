export type TableKind = 'round' | 'long' | 'sweetheart'
export type ElementKind =
  | 'dj' | 'dancefloor' | 'bar' | 'stage' | 'entrance' | 'cake' | 'gifts' | 'buffet' | 'photobooth' | 'walkway' | 'wall' | 'custom'
export type Status = 'not_invited' | 'invited' | 'yes' | 'no'
export type Side = 'bride' | 'groom'
export type ColourMode = 'family' | 'side'

export interface Room { id: number; name: string; width: number; height: number; meal_options: string }
export interface Family { id: number; name: string; colour: string; side: string }
export interface Guest {
  id: number; first_name: string; last_name: string; family_id: number | null
  table_id: number | null; seat: number | null; rsvp: Status; invited_by: Side; meal: string
  dietary: string; is_child: boolean; high_chair: boolean; plus_one_of: number | null
  keep_with: number[]; keep_apart: number[]; notes: string
}
export interface Table { id: number; name: string; kind: TableKind; capacity: number; x: number; y: number; rotation: number }
export interface RoomElement {
  id: number; kind: ElementKind; label: string; x: number; y: number; width: number; height: number; rotation: number
}
export interface Plan { room: Room; families: Family[]; guests: Guest[]; tables: Table[]; elements: RoomElement[] }

export type Selection = { type: 'table'; id: number } | { type: 'element'; id: number } | null

export const STATUS_LABEL: Record<Status, string> = { not_invited: 'Not invited', invited: 'Invited', yes: 'Attending', no: 'Declined' }
export const SIDE_LABEL: Record<Side, string> = { bride: 'Bride', groom: 'Groom' }
export const SIDE_COLOUR: Record<Side, string> = { bride: '#C97C7C', groom: '#6C8EAD' }

export const TABLE_PRESETS: Record<TableKind, { label: string; capacity: number }> = {
  round: { label: 'Round table (10)', capacity: 10 },
  long: { label: 'Long table (16)', capacity: 16 },
  sweetheart: { label: 'Sweetheart table (2)', capacity: 2 },
}

export const ELEMENT_PRESETS: Record<ElementKind, { label: string; width: number; height: number; fill: string }> = {
  dj: { label: 'DJ booth', width: 240, height: 120, fill: '#2B2B2B' },
  dancefloor: { label: 'Dance floor', width: 600, height: 600, fill: '#E9DDCB' },
  bar: { label: 'Bar', width: 400, height: 120, fill: '#8C6A4F' },
  stage: { label: 'Stage', width: 600, height: 240, fill: '#B8955A' },
  entrance: { label: 'Entrance', width: 180, height: 30, fill: '#9AA89B' },
  cake: { label: 'Cake table', width: 90, height: 90, fill: '#F1DADA' },
  gifts: { label: 'Gift table', width: 180, height: 75, fill: '#D6C7B8' },
  buffet: { label: 'Buffet', width: 480, height: 90, fill: '#C9B99B' },
  photobooth: { label: 'Photo booth', width: 250, height: 250, fill: '#A8B5C4' },
  walkway: { label: 'Walkway', width: 1500, height: 150, fill: '#F3EEE4' },
  wall: { label: 'Wall / pillar', width: 40, height: 300, fill: '#7A7A7A' },
  custom: { label: 'Custom area', width: 300, height: 200, fill: '#DADADA' },
}

export const FAMILY_COLOURS = [
  '#6F8F6B', '#B8955A', '#C97C7C', '#6C8EAD', '#9C7BB5', '#D29A5B', '#5E9E99', '#A6716B', '#7C8C5A', '#8A7CA8',
]

export const mealOptions = (room: Room) => room.meal_options.split(',').map((s) => s.trim()).filter(Boolean)
