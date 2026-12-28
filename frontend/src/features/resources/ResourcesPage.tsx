import { useState } from 'react'
import { errorMessage } from '../../lib/api'
import { firstName } from '../../lib/collab'
import { downloadFile, fileSize, host, useLibrary, type Resource } from '../../lib/library'
import { ResourceForm } from './ResourceForm'
import './resources.css'

const filters = ['All', 'Notes', 'Links', 'Files', 'Shared with me'] as const
type Filter = (typeof filters)[number]
const fits: Record<Filter, (i: Resource) => boolean> = {
  All: () => true,
  Notes: (i) => i.kind === 'note',
  Links: (i) => i.kind === 'link',
  Files: (i) => i.kind === 'file',
  'Shared with me': (i) => !i.mine,
}
const labels = { note: 'Note', link: 'Link', file: 'File' }

function subtitle(item: Resource) {
  if (item.kind === 'link') return host(item.url)
  if (item.kind === 'note') return item.body.length > 100 ? `${item.body.slice(0, 100)}…` : item.body
  const type = item.file_name.split('.').pop()?.toUpperCase()
  const added = new Date(item.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  return `${type} · ${fileSize(item.file_size)} · added ${added}`
}

function Card({ item, partner, onEdit }: { item: Resource; partner: string | null; onEdit: () => void }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const who = !item.mine ? `From ${partner}` : item.shared ? `Shared with ${partner}` : 'Only you'
  return (
    <article className={`card res res-${item.kind} flex flex-col gap-3`}>
      <div className="flex justify-between gap-2">
        <span className="res-kind font-semibold">{labels[item.kind]}</span>
        <span className="muted">{who}</span>
      </div>
      <h2 className="m-0 text-lg break-words">{item.title}</h2>
      {open
        ? <p className="m-0 text-sm whitespace-pre-wrap break-words">{item.body || 'This note is empty.'}</p>
        : <span className="muted break-words">{subtitle(item)}</span>}
      {item.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {item.tags.map((t) => <span key={t} className="rounded-full border border-(--line) px-2.5 py-0.5 text-xs">{t}</span>)}
        </div>
      )}
      {error !== null && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(error)}</p>}
      <div className="mt-auto flex gap-2">
        {item.kind === 'note' && <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Open'}</button>}
        {item.kind === 'link' && <a className="btn no-underline text-(--ink)" href={item.url} target="_blank" rel="noreferrer">Visit</a>}
        {item.kind === 'file' && <button className="btn" onClick={() => { setError(null); downloadFile(item).catch(setError) }}>Download</button>}
        {item.mine && <button className="btn" onClick={onEdit}>Edit</button>}
      </div>
    </article>
  )
}

export function ResourcesPage() {
  const library = useLibrary()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('All')
  const [form, setForm] = useState<{ kind: Resource['kind']; item?: Resource } | null>(null)
  const partner = library.data?.partner_name ? firstName(library.data.partner_name) : null
  const query = search.trim().toLowerCase()
  const all = library.data?.items ?? []
  const shown = all.filter((i) => fits[filter](i)
    && [i.title, i.body, i.url, i.file_name, ...i.tags].join(' ').toLowerCase().includes(query))

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-3xl">Notes &amp; Resources</h1>
          <p className="muted m-0">Private until you choose to share.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={() => setForm({ kind: 'file' })}>Upload file</button>
          <button className="btn" onClick={() => setForm({ kind: 'link' })}>Add link</button>
          <button className="btn btn-main" onClick={() => setForm({ kind: 'note' })}>New note</button>
        </div>
      </header>
      {form && <ResourceForm key={form.item?.id ?? form.kind} {...form} partner={partner} onDone={() => setForm(null)} />}
      <div className="flex flex-wrap items-center gap-2">
        <input className="input flex-1 basis-56" aria-label="Search notes and resources" placeholder="Search by title, text or tag"
          value={search} onChange={(e) => setSearch(e.target.value)} />
        {filters.map((f) => (
          <button key={f} className={`btn ${filter === f ? 'btn-main' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>
        ))}
      </div>
      {library.isPending && <p className="muted m-0">Loading…</p>}
      {library.error && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(library.error)}</p>}
      {library.data && shown.length === 0 && (
        <p className="muted m-0">{all.length === 0 ? '' : 'Nothing matches that.'}</p>
      )}
      <div className="grid content-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((item) => (
          <Card key={item.id} item={item} partner={partner} onEdit={() => { setForm({ kind: item.kind, item }); window.scrollTo(0, 0) }} />
        ))}
      </div>
      <section className="add-tile">
        <button className="btn btn-main" onClick={() => { setForm({ kind: 'note' }); window.scrollTo(0, 0) }}>New note</button>
        <span className="muted">{all.length === 0 ? 'Nothing here yet. Write a note, save a link or upload a file.' : 'Keep adding what helps you study.'}</span>
      </section>
    </div>
  )
}