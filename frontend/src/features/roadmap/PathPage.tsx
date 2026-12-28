import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { api, errorMessage } from '../../lib/api'
import { firstName, useCollabChange } from '../../lib/collab'
import { usePath, type PathDetail } from '../../lib/paths'
import { useTasks } from '../../lib/study'
import { MindMap } from './MindMap'
import { buildTree, type Node } from './tree'

const allIds = (node: Node): string[] => node.itemKey ? [] : [node.id, ...node.children.flatMap(allIds)]

function ListView({ node, open, done, theirs, onToggle, onItem }: {
  node: Node; open: Set<string>; done: Set<string>; theirs: Set<string>; onToggle: (id: string) => void; onItem: (key: string) => void
}) {
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {node.children.map((child) => (
        <li key={child.id}>
          {child.itemKey ? (
            <label className="flex min-h-11 items-center gap-2 pl-4 text-sm">
              <input type="checkbox" checked={done.has(child.itemKey)} onChange={() => onItem(child.itemKey!)} />
              <span className={done.has(child.itemKey) ? 'line-through' : ''}>{child.label}</span>
              {theirs.has(child.itemKey) && <span className="h-2 w-2 rounded-full bg-(--partner)" title="Partner has done this" />}
            </label>
          ) : (
            <>
              <button className="btn w-full justify-between!" aria-expanded={open.has(child.id)} onClick={() => onToggle(child.id)}>
                <span className="text-left">{child.label}</span>
                <span className="muted">{child.keys.filter((k) => done.has(k)).length}/{child.keys.length}</span>
              </button>
              {open.has(child.id) && <div className="mt-1 pl-3"><ListView node={child} open={open} done={done} theirs={theirs} onToggle={onToggle} onItem={onItem} /></div>}
            </>
          )}
        </li>
      ))}
    </ul>
  )
}

function Selected({ path, itemKey, label }: { path: PathDetail; itemKey: string; label: string }) {
  const tasks = useTasks()
  const link = useCollabChange((v: { id: string; linked: boolean }) =>
    api.put(`/paths/${path.slug}/topics/${itemKey}/tasks/${v.id}`, { linked: v.linked }))
  const linked = path.links[itemKey] ?? []
  const free = tasks.data?.filter((t) => t.status !== 'cancelled' && !linked.some((l) => l.id === t.id)) ?? []
  return (
    <section className="card flex flex-col gap-2">
      <h2 className="m-0 text-base">{label}: practice tasks</h2>
      {linked.map((t) => (
        <div key={t.id} className="flex items-center justify-between gap-2 text-sm">
          <span>{t.title}{t.done && ' · done'}</span>
          <button className="btn" aria-label={`Unlink ${t.title}`} onClick={() => link.mutate({ id: t.id, linked: false })}>Unlink</button>
        </div>
      ))}
      <select className="input" aria-label={`Link a task to ${label}`} value="" disabled={link.isPending}
        onChange={(e) => e.target.value && link.mutate({ id: e.target.value, linked: true })}>
        <option value="">{free.length ? 'Link one of your tasks…' : 'Add a task in My Tasks first'}</option>
        {free.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
      </select>
      {link.error && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(link.error)}</p>}
    </section>
  )
}

function Path({ path }: { path: PathDetail }) {
  const root = buildTree(path)
  const [open, setOpen] = useState(() => new Set(['root', '0']))
  // A mind map is hard to use on a phone, so small screens start with the list.
  const [list, setList] = useState(() => window.innerWidth < 640)
  const [selected, setSelected] = useState<string | null>(null)
  const done = new Set(path.done)
  const theirs = new Set(path.partner_done ?? [])
  const partner = path.partner_name ? firstName(path.partner_name) : null
  const tick = useCollabChange((v: { key: string; linked: boolean }) => api.put(`/paths/${path.slug}/ticks/${v.key}`, { linked: v.linked }))
  const share = useCollabChange((shared: boolean) => api.put(`/paths/${path.slug}/sharing`, { shared }))

  const onToggle = (id: string) => setOpen((old) => {
    const next = new Set(old)
    if (!next.delete(id)) next.add(id)
    return next
  })
  const onItem = (key: string) => {
    setSelected(key)
    tick.mutate({ key, linked: !done.has(key) })
  }
  const label = path.phases.flatMap((p) => p.topics.flatMap((t) => t.items)).find((i) => i.key === selected)?.name
  const percent = Math.round((100 * path.done.length) / root.keys.length)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Link className="btn no-underline" to="/roadmap">← Paths</Link>
        <h1 className="m-0 text-2xl">{path.name} Roadmap</h1>
        <span className="muted ml-auto" role="status">{path.done.length} of {root.keys.length} done ({percent}%)</span>
        <a className="btn no-underline" href={`https://www.underratedcoder.com/roadmap/${path.slug}`} target="_blank" rel="noopener noreferrer">Full guide ↗</a>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn" onClick={() => setList(!list)}>{list ? 'Show mind map' : 'Show list'}</button>
        <button className="btn" onClick={() => setOpen(new Set(allIds(root)))}>Expand all</button>
        <button className="btn" onClick={() => setOpen(new Set(['root']))}>Collapse all</button>
        {partner && (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={path.shared} disabled={share.isPending} onChange={(e) => share.mutate(e.target.checked)} />
            {partner} can see my progress
          </label>
        )}
        {partner && path.partner_done && <span className="muted">Green dot: {partner} has done it</span>}
      </div>
      {(tick.error || share.error) && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(tick.error || share.error)}</p>}
      {list
        ? <div className="card"><ListView node={root} open={open} done={done} theirs={theirs} onToggle={onToggle} onItem={onItem} /></div>
        : <MindMap root={root} open={open} done={done} theirs={theirs} selected={selected} onToggle={onToggle} onItem={onItem} />}
      {selected && label
        ? <Selected path={path} itemKey={selected} label={label} />
        : <p className="muted m-0">Click a topic to open it. Click a small topic to tick it and link your tasks to it.</p>}
    </div>
  )
}

export function PathPage() {
  const { slug = '' } = useParams()
  const path = usePath(slug)
  if (path.isPending) return <p className="muted m-0">Loading…</p>
  if (!path.data) return <p role="alert" className="m-0 text-(--danger)">{errorMessage(path.error)}</p>
  return <Path key={slug} path={path.data} />
}