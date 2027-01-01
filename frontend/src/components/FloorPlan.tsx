import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Stage, Layer, Rect, Line, Group, Circle, Text } from 'react-konva'
import type Konva from 'konva'
import type { KonvaEventObject } from 'konva/lib/Node'
import { useStore, guestName } from '../store'
import { seatPositions, seatWorldPositions, tableShape, SEAT_R, SEAT_GAP, initials } from '../geometry'
import { ELEMENT_PRESETS, SIDE_COLOUR } from '../types'
import type { Guest, RoomElement, Table } from '../types'
import { canvasApi } from './canvasApi'
import { computeWarnings } from '../warnings'

const GOLD = '#B8955A'
const FOREST = '#2F4A3A'

function TableNode({ t, guests, selected, warn }: { t: Table; guests: Guest[]; selected: boolean; warn: number }) {
  const { select, moveTable, seatGuest, activeGuestId, setActiveGuest, families, colourMode, readOnly } = useStore()
  const shape = tableShape(t.kind, t.capacity)
  const seats = seatPositions(t.kind, t.capacity)
  const byseat = new Map(guests.map((g) => [g.seat, g]))
  const famColour = (g: Guest) => colourMode === 'side' ? SIDE_COLOUR[g.invited_by] : families.find((f) => f.id === g.family_id)?.colour ?? '#8a8a8a'

  const onSeatClick = (i: number, e: KonvaEventObject<MouseEvent>) => {
    e.cancelBubble = true
    const occupant = byseat.get(i)
    if (readOnly) { select({ type: 'table', id: t.id }); return }
    if (activeGuestId !== null) {
      void seatGuest(activeGuestId, t.id, i)
    } else if (occupant) {
      setActiveGuest(occupant.id)
    } else {
      select({ type: 'table', id: t.id })
    }
  }

  return (
    <Group
      x={t.x} y={t.y} rotation={t.rotation} draggable={!readOnly}
      onClick={() => select({ type: 'table', id: t.id })}
      onTap={() => select({ type: 'table', id: t.id })}
      onDragStart={() => select({ type: 'table', id: t.id })}
      onDragEnd={(e) => moveTable(t.id, Math.round(e.target.x()), Math.round(e.target.y()))}
    >
      {t.kind === 'round' ? (
        <Circle radius={shape.r} fill="#fff" stroke={selected ? GOLD : '#cfc8bc'} strokeWidth={selected ? 3 : 1.5} shadowColor="#000" shadowOpacity={0.08} shadowBlur={10} shadowOffsetY={2} />
      ) : (
        <Rect x={-shape.w / 2} y={-shape.h / 2} width={shape.w} height={shape.h} cornerRadius={t.kind === 'sweetheart' ? 35 : 8}
          fill="#fff" stroke={selected ? GOLD : '#cfc8bc'} strokeWidth={selected ? 3 : 1.5} shadowColor="#000" shadowOpacity={0.08} shadowBlur={10} shadowOffsetY={2} />
      )}
      <Group rotation={-t.rotation}>
        <Text text={t.name} fontFamily="Cormorant Garamond, Georgia, serif" fontSize={32} fontStyle="600" fill={FOREST}
          width={shape.w} x={-shape.w / 2} y={-26} align="center" listening={false} />
        <Text text={`${guests.length} / ${t.capacity}`} fontFamily="Inter, sans-serif" fontSize={18} fill="#8a8580"
          width={shape.w} x={-shape.w / 2} y={12} align="center" listening={false} />
      </Group>
      {warn > 0 && (
        <Group x={shape.w / 2 - 6} y={-shape.h / 2 + 6} rotation={-t.rotation} listening={false}>
          <Circle radius={22} fill="#D29A5B" stroke="#fff" strokeWidth={3} />
          <Text text={String(warn)} fontSize={20} fontStyle="700" fontFamily="Inter, sans-serif" fill="#fff" width={44} height={44} offsetX={22} offsetY={22} align="center" verticalAlign="middle" />
        </Group>
      )}
      {seats.map((p, i) => {
        const g = byseat.get(i)
        const isActive = g && g.id === activeGuestId
        return (
          <Group key={i} x={p.x} y={p.y} onClick={(e) => onSeatClick(i, e)} onTap={(e) => onSeatClick(i, e as unknown as KonvaEventObject<MouseEvent>)}>
            <Circle radius={SEAT_R} fill={g ? famColour(g) : '#f6f3ee'} stroke={isActive ? GOLD : g ? 'rgba(0,0,0,0.12)' : '#cfc8bc'}
              strokeWidth={isActive ? 3 : 1} dash={g ? undefined : [3, 3]} />
            {g && (
              <Text text={g.plus_one_of ? '+1' : initials(g.first_name, g.last_name)} rotation={-t.rotation} fontSize={17} fontStyle="600" fontFamily="Inter, sans-serif" fill="#fff"
                width={SEAT_R * 2} height={SEAT_R * 2} offsetX={SEAT_R} offsetY={SEAT_R} align="center" verticalAlign="middle" listening={false} />
            )}
          </Group>
        )
      })}
    </Group>
  )
}

function ElementNode({ e, selected }: { e: RoomElement; selected: boolean }) {
  const { select, moveElement, readOnly } = useStore()
  const preset = ELEMENT_PRESETS[e.kind] ?? ELEMENT_PRESETS.custom
  const dark = ['dj', 'bar', 'wall', 'stage'].includes(e.kind)
  return (
    <Group x={e.x} y={e.y} rotation={e.rotation} draggable={!readOnly}
      onClick={() => select({ type: 'element', id: e.id })}
      onTap={() => select({ type: 'element', id: e.id })}
      onDragStart={() => select({ type: 'element', id: e.id })}
      onDragEnd={(ev) => moveElement(e.id, Math.round(ev.target.x()), Math.round(ev.target.y()))}
    >
      <Rect x={-e.width / 2} y={-e.height / 2} width={e.width} height={e.height} cornerRadius={e.kind === 'dancefloor' || e.kind === 'walkway' ? 4 : 10}
        fill={preset.fill} opacity={e.kind === 'dancefloor' ? 0.9 : 1}
        stroke={selected ? GOLD : 'rgba(0,0,0,0.12)'} strokeWidth={selected ? 3 : 1}
        dash={e.kind === 'dancefloor' ? [8, 6] : e.kind === 'walkway' ? [14, 10] : undefined} />
      {e.kind === 'dancefloor' && (
        <Group listening={false} opacity={0.35}>
          {Array.from({ length: Math.floor(e.width / 60) + 1 }).map((_, i) => (
            <Line key={'v' + i} points={[-e.width / 2 + i * 60, -e.height / 2, -e.width / 2 + i * 60, e.height / 2]} stroke="#b9a88c" strokeWidth={1} />
          ))}
          {Array.from({ length: Math.floor(e.height / 60) + 1 }).map((_, i) => (
            <Line key={'h' + i} points={[-e.width / 2, -e.height / 2 + i * 60, e.width / 2, -e.height / 2 + i * 60]} stroke="#b9a88c" strokeWidth={1} />
          ))}
        </Group>
      )}
      <Text text={e.label || preset.label} fontFamily="Inter, sans-serif" fontSize={Math.max(22, Math.min(40, Math.min(e.width, e.height) / 4))} fontStyle="600" letterSpacing={0.8}
        fill={dark ? '#fff' : e.kind === 'walkway' ? '#b5aea3' : FOREST} width={e.width} height={e.height} x={-e.width / 2} y={-e.height / 2}
        align="center" verticalAlign="middle" listening={false} />
    </Group>
  )
}

export default function FloorPlan() {
  const wrapRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<Konva.Stage>(null)
  const [size, setSize] = useState({ w: 800, h: 600 })
  const [view, setView] = useState({ x: 40, y: 40, scale: 0.6 })
  const [dropping, setDropping] = useState(false)
  const { room, tables, elements, guests, families, selection, select, seatGuest, seatFamily, activeGuestId, setActiveGuest, loaded, readOnly } = useStore()
  const warnByTable = useMemo(() => {
    const m = new Map<number, number>()
    for (const w of computeWarnings(guests, tables, families)) for (const id of new Set(w.table_ids)) m.set(id, (m.get(id) ?? 0) + 1)
    return m
  }, [guests, tables, families])

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  const fit = useCallback(() => {
    const pad = 40
    const scale = Math.min((size.w - pad * 2) / room.width, (size.h - pad * 2) / room.height)
    setView({ scale, x: (size.w - room.width * scale) / 2, y: (size.h - room.height * scale) / 2 })
  }, [size, room.width, room.height])

  const fitted = useRef(false)
  useEffect(() => {
    if (loaded && !fitted.current && size.w > 100) { fit(); fitted.current = true }
  }, [loaded, size, fit])

  useEffect(() => {
    canvasApi.fit = fit
    canvasApi.zoom = (d) => setView((v) => {
      const scale = Math.min(3, Math.max(0.04, v.scale * (d > 0 ? 1.2 : 1 / 1.2)))
      const cx = size.w / 2, cy = size.h / 2
      return { scale, x: cx - ((cx - v.x) / v.scale) * scale, y: cy - ((cy - v.y) / v.scale) * scale }
    })
    canvasApi.exportPng = () => {
      const stage = stageRef.current
      if (!stage) return
      const prev = { ...view }
      stage.scale({ x: 2, y: 2 }); stage.position({ x: 0, y: 0 })
      const url = stage.toDataURL({ x: 0, y: 0, width: room.width * 2, height: room.height * 2, pixelRatio: 1 })
      stage.scale({ x: prev.scale, y: prev.scale }); stage.position({ x: prev.x, y: prev.y })
      const a = document.createElement('a')
      a.href = url; a.download = `${room.name.replace(/\s+/g, '-').toLowerCase()}-seating-plan.png`; a.click()
    }
  }, [fit, size, view, room])

  const onWheel = (e: KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault()
    const stage = stageRef.current
    if (!stage) return
    const pointer = stage.getPointerPosition()
    if (!pointer) return
    const scaleBy = 1.08
    const newScale = e.evt.deltaY < 0 ? view.scale * scaleBy : view.scale / scaleBy
    const clamped = Math.min(3, Math.max(0.04, newScale))
    const mx = (pointer.x - view.x) / view.scale
    const my = (pointer.y - view.y) / view.scale
    setView({ scale: clamped, x: pointer.x - mx * clamped, y: pointer.y - my * clamped })
  }

  const toWorld = (clientX: number, clientY: number) => {
    const rect = wrapRef.current!.getBoundingClientRect()
    return { x: (clientX - rect.left - view.x) / view.scale, y: (clientY - rect.top - view.y) / view.scale }
  }

  /** Is a world point on this table, including its ring of chairs? */
  const tableContains = (t: Table, p: { x: number; y: number }, margin = SEAT_GAP + SEAT_R) => {
    const rad = (-t.rotation * Math.PI) / 180
    const dx = p.x - t.x, dy = p.y - t.y
    const lx = dx * Math.cos(rad) - dy * Math.sin(rad)
    const ly = dx * Math.sin(rad) + dy * Math.cos(rad)
    const sh = tableShape(t.kind, t.capacity)
    return t.kind === 'round' ? Math.hypot(lx, ly) <= sh.r + margin : Math.abs(lx) <= sh.w / 2 + margin && Math.abs(ly) <= sh.h / 2 + margin
  }
  const findTable = (p: { x: number; y: number }) => tables.find((t) => tableContains(t, p)) ?? null

  /** Find a seat near a world point: exact seat first, otherwise first free seat on a table under the point. */
  const findSeat = (p: { x: number; y: number }): { table_id: number; seat: number } | null => {
    let best: { table_id: number; seat: number; d: number } | null = null
    for (const t of tables) {
      seatWorldPositions(t).forEach((s, i) => {
        const d = Math.hypot(s.x - p.x, s.y - p.y)
        if (d < SEAT_R * 1.8 && (!best || d < best.d)) best = { table_id: t.id, seat: i, d }
      })
    }
    if (best) return best
    const t = findTable(p)
    if (t) {
      const taken = new Set(guests.filter((g) => g.table_id === t.id).map((g) => g.seat))
      for (let i = 0; i < t.capacity; i++) if (!taken.has(i)) return { table_id: t.id, seat: i }
    }
    return null
  }

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDropping(false)
    if (readOnly) return
    const p = toWorld(e.clientX, e.clientY)
    const familyId = Number(e.dataTransfer.getData('family/id'))
    if (familyId) {
      const t = findTable(p)
      if (t) void seatFamily(t.id, familyId)
      return
    }
    const id = Number(e.dataTransfer.getData('guest/id'))
    if (!id) return
    const target = findSeat(p)
    if (target) void seatGuest(id, target.table_id, target.seat)
  }

  const guestsByTable = new Map<number, Guest[]>()
  for (const g of guests) if (g.table_id !== null) guestsByTable.set(g.table_id, [...(guestsByTable.get(g.table_id) ?? []), g])
  const activeGuest = guests.find((g) => g.id === activeGuestId)
  const gridStep = 100 // 1 metre

  return (
    <div ref={wrapRef} className={'canvas-wrap' + (dropping ? ' dropping' : '')}
      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (!dropping) setDropping(true) }}
      onDragLeave={() => setDropping(false)} onDrop={onDrop}>
      <Stage ref={stageRef} width={size.w} height={size.h} x={view.x} y={view.y} scaleX={view.scale} scaleY={view.scale}
        draggable onWheel={onWheel}
        onDragEnd={(e) => { if (e.target === stageRef.current) setView((v) => ({ ...v, x: e.target.x(), y: e.target.y() })) }}
        onClick={(e) => { if (e.target === stageRef.current || e.target.name() === 'room') { select(null); setActiveGuest(null) } }}>
        <Layer>
          <Rect name="room" x={0} y={0} width={room.width} height={room.height} fill="#fff" stroke="#cfc8bc" strokeWidth={2}
            shadowColor="#000" shadowOpacity={0.06} shadowBlur={30} shadowOffsetY={6} />
          {Array.from({ length: Math.floor(room.width / gridStep) }).map((_, i) => (
            <Line key={'gv' + i} points={[(i + 1) * gridStep, 0, (i + 1) * gridStep, room.height]} stroke="#f0ece5" strokeWidth={1} listening={false} />
          ))}
          {Array.from({ length: Math.floor(room.height / gridStep) }).map((_, i) => (
            <Line key={'gh' + i} points={[0, (i + 1) * gridStep, room.width, (i + 1) * gridStep]} stroke="#f0ece5" strokeWidth={1} listening={false} />
          ))}
          <Text text={room.name} x={16} y={12} fontFamily="Cormorant Garamond, Georgia, serif" fontSize={40} fontStyle="italic" fill="#b5aea3" listening={false} />
          <Text text={`${(room.width / 100).toFixed(1)} m`} x={0} y={-30} width={room.width} align="center" fontFamily="Inter, sans-serif" fontSize={18} fill="#9a948c" listening={false} />
          <Text text={`${(room.height / 100).toFixed(1)} m`} x={-30} y={room.height} width={room.height} align="center" rotation={-90} fontFamily="Inter, sans-serif" fontSize={18} fill="#9a948c" listening={false} />
          {elements.map((e) => <ElementNode key={e.id} e={e} selected={selection?.type === 'element' && selection.id === e.id} />)}
          {tables.map((t) => <TableNode key={t.id} t={t} guests={guestsByTable.get(t.id) ?? []} selected={selection?.type === 'table' && selection.id === t.id} warn={warnByTable.get(t.id) ?? 0} />)}
        </Layer>
      </Stage>
      <div className="canvas-tools">
        <button className="btn sm ghost" onClick={() => canvasApi.zoom(-1)} title="Zoom out">−</button>
        <button className="btn sm ghost" onClick={fit} title="Fit to screen">Fit</button>
        <button className="btn sm ghost" onClick={() => canvasApi.zoom(1)} title="Zoom in">+</button>
      </div>
      {readOnly && selection?.type === 'table' && (() => { const t = tables.find((x) => x.id === selection.id); const gs = guestsByTable.get(selection.id) ?? []; return t ? (
        <div className="canvas-popover"><b>{t.name}</b><ol>{[...gs].sort((a, b) => (a.seat ?? 0) - (b.seat ?? 0)).map((g) => <li key={g.id} value={(g.seat ?? 0) + 1}>{guestName(g)}</li>)}</ol>{gs.length === 0 && <div style={{ color: 'var(--muted)' }}>Nobody seated yet</div>}</div>
      ) : null })()}
      <div className="canvas-hint">
        {readOnly ? (
          <>Read only. Scroll to zoom, drag the background to pan, tap a table to see who is on it.</>
        ) : activeGuest ? (
          <>Click a seat to place <b>{guestName(activeGuest)}</b>, or press Escape to cancel.</>
        ) : (
          <>Drag a guest onto a seat, or a whole family onto a table. Click a seated guest to pick them up. Grid squares are 1 m. Scroll to zoom, drag the background to pan, <b>R</b> rotates, <b>Delete</b> removes.</>
        )}
      </div>
    </div>
  )
}
