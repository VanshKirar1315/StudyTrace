import { Maximize, Minus, Plus } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { layout, type Node, type Placed } from './tree'

interface Props {
  root: Node; open: Set<string>; done: Set<string>; theirs: Set<string>; selected: string | null
  onToggle: (id: string) => void; onItem: (key: string) => void
}
const clamp = (scale: number) => Math.min(2, Math.max(0.25, scale))
const onKey = (action: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); action() }
}

function curve({ x, y, parent }: Placed) {
  const fromX = parent!.x + parent!.width, fromY = parent!.y, mid = (fromX + x) / 2
  return `M${fromX},${fromY} C${mid},${fromY} ${mid},${y} ${x - 8},${y}`
}

export function MindMap({ root, open, done, theirs, selected, onToggle, onItem }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ x: 40, y: 200, scale: 1 })
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const dragged = useRef(false)
  const nodes = layout(root, open)

  const fit = () => {
    const el = box.current
    if (!el) return
    const left = Math.min(...nodes.map((n) => n.x)), right = Math.max(...nodes.map((n) => n.x + n.width + 50))
    const top = Math.min(...nodes.map((n) => n.y)) - 50, bottom = Math.max(...nodes.map((n) => n.y)) + 50
    const scale = clamp(Math.min(1.1, (el.clientWidth - 40) / (right - left), (el.clientHeight - 40) / (bottom - top)))
    setView({ scale, x: (el.clientWidth - (right - left) * scale) / 2 - left * scale, y: (el.clientHeight - (bottom - top) * scale) / 2 - top * scale })
  }
  // Fit once when a path opens; later clicks keep the view where the person left it.
  useLayoutEffect(fit, [root.label]) // eslint-disable-line react-hooks/exhaustive-deps

  const zoom = useCallback((factor: number, px?: number, py?: number) => setView((v) => {
    const el = box.current!
    const cx = px ?? el.clientWidth / 2, cy = py ?? el.clientHeight / 2
    const scale = clamp(v.scale * factor)
    return { scale, x: cx - ((cx - v.x) * scale) / v.scale, y: cy - ((cy - v.y) * scale) / v.scale }
  }), [])

  useEffect(() => {
    const el = box.current!
    // Must not be passive, or the page scrolls while zooming.
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX - r.left, e.clientY - r.top)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [zoom])

  const move = (e: PointerEvent) => {
    const from = drag.current
    if (!from) return
    const dx = e.clientX - from.x, dy = e.clientY - from.y
    if (!from.moved && Math.hypot(dx, dy) < 5) return
    if (!from.moved) box.current!.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, moved: true }
    dragged.current = true
    setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }))
  }
  const click = (action: () => void) => () => { if (!dragged.current) action() }

  return (
    <div ref={box} className="relative h-[65vh] min-h-96 cursor-grab touch-none select-none overflow-hidden rounded-[18px] border-2 border-(--line) bg-(--card)"
      onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, moved: false }; dragged.current = false }}
      onPointerMove={move} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
      <svg className="h-full w-full" aria-label={`${root.label} mind map`}>
        <g transform={`translate(${view.x},${view.y}) scale(${view.scale})`}>
          {nodes.filter((n) => n.parent).map((n) => (
            <path key={n.node.id} d={curve(n)} fill="none" stroke={n.node.colour} strokeWidth={n.node.depth === 1 ? 3 : 2} />
          ))}
          {nodes.map((n) => {
            const { node, x, y, width } = n
            const ticked = node.itemKey ? done.has(node.itemKey) : false
            const count = node.keys.filter((k) => done.has(k)).length
            const isOpen = open.has(node.id)
            const act = click(() => (node.itemKey ? onItem(node.itemKey) : onToggle(node.id)))
            return (
              <g key={node.id} transform={`translate(${x},${y})`} role={node.itemKey ? 'checkbox' : 'button'} tabIndex={0}
                aria-checked={node.itemKey ? ticked : undefined} aria-expanded={node.itemKey ? undefined : isOpen}
                aria-label={node.label} className="cursor-pointer outline-none focus-visible:underline" onClick={act} onKeyDown={onKey(() => (node.itemKey ? onItem(node.itemKey) : onToggle(node.id)))}>
                {node.depth === 0
                  ? <rect y={-36} width={width} height={72} rx={14} fill="var(--soft)" stroke="var(--line)" strokeWidth={2} />
                  : <rect x={-6} y={-16} width={width + 6} height={32} rx={8} fill={selected === node.id ? 'var(--soft)' : 'transparent'} />}
                {node.itemKey && (
                  <>
                    <circle cx={8} r={8} fill={ticked ? node.colour : 'none'} stroke={node.colour} strokeWidth={2} />
                    {ticked && <path d="M4,0 L7,3 L12,-3" fill="none" stroke="#fff" strokeWidth={2} />}
                    {theirs.has(node.itemKey) && <circle cx={width + 6} r={5} fill="var(--partner)" />}
                  </>
                )}
                <text x={node.depth === 0 ? width / 2 : node.itemKey ? 22 : 0} dy="0.35em" textAnchor={node.depth === 0 ? 'middle' : 'start'}
                  fill={ticked ? 'var(--mute)' : 'var(--ink)'} textDecoration={ticked ? 'line-through' : undefined}
                  fontSize={node.depth === 0 ? 20 : node.depth === 1 ? 17 : 15} fontWeight={node.depth < 3 ? 700 : 500}>{node.label}</text>
                {node.depth > 0 && !node.itemKey && !isOpen && (
                  <>
                    <line x1={width + 4} x2={width + 16} stroke={node.colour} strokeWidth={2} />
                    <rect x={width + 14} y={-10} width={44} height={20} rx={10} fill={node.colour} />
                    <text x={width + 36} dy="0.35em" textAnchor="middle" fill="#fff" fontSize={11} fontWeight={700}>{count}/{node.keys.length}</text>
                  </>
                )}
              </g>
            )
          })}
        </g>
      </svg>
      <div className="absolute bottom-3 right-3 flex gap-2" onPointerDown={(e) => e.stopPropagation()}>
        <button className="btn" aria-label="Zoom out" onClick={() => zoom(1 / 1.2)}><Minus size={16} /></button>
        <button className="btn" aria-label="Zoom in" onClick={() => zoom(1.2)}><Plus size={16} /></button>
        <button className="btn" aria-label="Fit to screen" onClick={fit}><Maximize size={16} /></button>
      </div>
    </div>
  )
}