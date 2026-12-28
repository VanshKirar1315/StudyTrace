import { useState, type FormEvent } from 'react'
import { api, errorMessage } from '../../lib/api'
import { useCollabChange } from '../../lib/collab'
import type { Resource } from '../../lib/library'

const MAX_BYTES = 10 * 1024 * 1024
const accept = '.pdf,.png,.jpg,.jpeg,.webp,.gif,.docx,.pptx,.xlsx,.txt,.md,.csv'
const words = (text: string) => [...new Set(text.split(',').map((t) => t.trim().slice(0, 24)).filter(Boolean))].slice(0, 8)
const headings = { note: 'New note', link: 'Add link', file: 'Upload file' }

interface Props { kind: Resource['kind']; item?: Resource; partner: string | null; onDone: () => void }

export function ResourceForm({ kind, item, partner, onDone }: Props) {
  const [title, setTitle] = useState(item?.title ?? '')
  const [body, setBody] = useState(item?.body ?? '')
  const [url, setUrl] = useState(item?.url ?? '')
  const [tags, setTags] = useState(item?.tags.join(', ') ?? '')
  const [shared, setShared] = useState(item?.shared ?? false)
  const [file, setFile] = useState<File | null>(null)
  const uploading = kind === 'file' && !item
  const tooBig = !!file && file.size > MAX_BYTES

  const save = useCollabChange(async () => {
    if (uploading) {
      const form = new FormData()
      form.append('file', file!)
      form.append('title', title)
      form.append('tags', tags)
      form.append('shared', String(shared))
      return api.post('/resources/file', form)
    }
    const data = { title, body, url: url.trim(), tags: words(tags), shared }
    return item ? api.put(`/resources/${item.id}`, data) : api.post('/resources', { ...data, kind })
  })
  const remove = useCollabChange(() => api.delete(`/resources/${item!.id}`))
  const problem = save.error ?? remove.error

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!tooBig) save.mutate(undefined, { onSuccess: onDone })
  }

  return (
    <form className="card lav flex flex-col gap-3" onSubmit={submit}>
      <h2 className="m-0 text-lg">{item ? 'Edit' : headings[kind]}</h2>
      {uploading && (
        <label className="flex flex-col gap-1 text-sm font-medium">File (up to 10 MB)
          <input className="input" type="file" required accept={accept} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
      )}
      {tooBig && <p role="alert" className="m-0 text-sm text-(--danger)">Choose a file under 10 MB.</p>}
      <label className="flex flex-col gap-1 text-sm font-medium">{uploading ? 'Title (optional)' : 'Title'}
        <input className="input" maxLength={120} required={!uploading} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      {kind === 'link' && (
        <label className="flex flex-col gap-1 text-sm font-medium">Web address
          <input className="input" type="url" required maxLength={500} placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
      )}
      {kind !== 'file' && (
        <label className="flex flex-col gap-1 text-sm font-medium">{kind === 'note' ? 'Note' : 'About this link (optional)'}
          <textarea className="input" rows={kind === 'note' ? 8 : 2} maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
      )}
      <label className="flex flex-col gap-1 text-sm font-medium">Tags, separated by commas
        <input className="input" maxLength={220} placeholder="SQL, revision" value={tags} onChange={(e) => setTags(e.target.value)} />
      </label>
      {partner && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
          Share with {partner}
        </label>
      )}
      {problem && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(problem)}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-main" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</button>
        <button type="button" className="btn" onClick={onDone}>Cancel</button>
        {item && (
          <button type="button" className="btn ml-auto text-(--danger)" disabled={remove.isPending}
            onClick={() => window.confirm(`Delete "${item.title}"? This cannot be undone.`) && remove.mutate(undefined, { onSuccess: onDone })}>
            Delete
          </button>
        )}
      </div>
    </form>
  )
}