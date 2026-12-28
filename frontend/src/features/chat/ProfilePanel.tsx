import { X } from 'lucide-react'
import { useState } from 'react'
import { errorMessage } from '../../lib/api'
import { downloadFile, host, useShared, type Partner } from '../../lib/library'
import { address, Clip, DocumentRow, Picture, trimUrl } from './MessageItem'
import { PartnerPhoto } from './PartnerPhoto'

const tabs = ['Media', 'Docs', 'Links'] as const

export function ProfilePanel({ partner, onClose }: { partner: Partner; onClose: () => void }) {
  const [tab, setTab] = useState<(typeof tabs)[number]>('Media')
  const [error, setError] = useState<unknown>(null)
  const shared = useShared(true)
  const data = shared.data
  const links = data ? [
    ...data.resource_links.map((l) => ({ key: l.id, url: l.url, title: l.title })),
    ...data.links.flatMap((m) => (m.body.match(address) ?? []).map((found, i) => {
      const url = trimUrl(found)
      return { key: `${m.id}-${i}`, url, title: url }
    })),
  ] : []
  const empty = data && (tab === 'Media' ? data.media.length === 0
    : tab === 'Docs' ? data.documents.length + data.resource_files.length === 0
    : links.length === 0)
  return (
    <aside className="card profile" aria-label={`${partner.name}'s profile`}>
      <div className="flex w-full items-center justify-between">
        <span className="muted">Contact info</span>
        <button className="round" aria-label="Close profile" onClick={onClose}><X size={20} /></button>
      </div>
      <PartnerPhoto partner={partner} size={110} />
      <h2 className="partner-name m-0 text-center text-lg">{partner.name}</h2>
      <span className="muted text-center">{partner.bio || 'Study partner'}</span>
      <div className="flex w-full justify-center gap-1 border-t border-(--line) pt-3">
        {tabs.map((t) => <button key={t} className={`tab ${tab === t ? 'on' : ''}`} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}
      </div>
      {shared.isPending && <span className="muted">Loading…</span>}
      {shared.error && <span role="alert" className="text-sm text-(--danger)">{errorMessage(shared.error)}</span>}
      {empty && <span className="muted">Nothing shared here yet.</span>}
      {tab === 'Media' && data && (
        <div className="media-grid">
          {data.media.map((m) => {
            if (m.kind === 'gif') return <img key={m.id} className="thumb gif" src={m.body} alt="GIF" referrerPolicy="no-referrer" />
            return m.kind === 'image' ? <Picture key={m.id} message={m} className="thumb" /> : <Clip key={m.id} message={m} className="thumb" />
          })}
        </div>
      )}
      {tab === 'Docs' && data && (
        <div className="flex w-full flex-col gap-2">
          {data.documents.map((m) => <DocumentRow key={m.id} message={m} />)}
          {data.resource_files.map((f) => (
            <button key={f.id} className="file-link" onClick={() => { setError(null); downloadFile(f).catch(setError) }}>{f.title} <span className="muted">· from Resources</span></button>
          ))}
          {error !== null && <span role="alert" className="text-sm text-(--danger)">{errorMessage(error)}</span>}
        </div>
      )}
      {tab === 'Links' && (
        <div className="flex w-full flex-col gap-3">
          {links.map((l) => (
            <a key={l.key} className="profile-link" href={l.url} target="_blank" rel="noreferrer">
              <span className="block break-words">{l.title}</span><span className="muted">{host(l.url)}</span>
            </a>
          ))}
        </div>
      )}
    </aside>
  )
}