import { Check, CheckCheck, FileText, Play } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { errorMessage } from '../../lib/api'
import { fileSize, host, saveAs, type ChatMessage, type Resource } from '../../lib/library'
import { useAttachment } from './attachment'
import { Overlay } from './Overlay'
import { Sticker } from './Sticker'

export const address = /(https?:\/\/[^\s]+)/g
// Punctuation at the end of a sentence is not part of the address.
export const trimUrl = (url: string) => url.replace(/[.,!?)\]]+$/, '')

function linked(text: string): ReactNode[] {
  return text.split(address).map((part, i) => {
    if (i % 2 === 0) return part
    const url = trimUrl(part)
    return <span key={i}><a href={url} target="_blank" rel="noreferrer">{url}</a>{part.slice(url.length)}</span>
  })
}

export function Picture({ message, className }: { message: ChatMessage; className: string }) {
  const { url, failed } = useAttachment(message.id, message.file_name)
  const [open, setOpen] = useState(false)
  if (!url) return <span className={`${className} media-wait`}>{failed ? 'Not available' : 'Loading…'}</span>
  return (
    <>
      <button className="media-button" aria-label={`Open ${message.file_name}`} onClick={() => setOpen(true)}>
        <img className={className} src={url} alt={message.file_name} />
      </button>
      {open && <Overlay label={message.file_name} onClose={() => setOpen(false)}><img className="full" src={url} alt={message.file_name} /></Overlay>}
    </>
  )
}

/** Videos are only downloaded when someone presses play. */
export function Clip({ message, className }: { message: ChatMessage; className: string }) {
  const [wanted, setWanted] = useState(false)
  const { url, failed } = useAttachment(message.id, message.file_name, wanted)
  if (url) return <video className={className} src={url} controls autoPlay />
  return (
    <button className={`${className} media-wait`} onClick={() => setWanted(true)} aria-label={`Play ${message.file_name}`}>
      {failed ? 'Not available' : wanted ? 'Loading…' : <><Play size={28} /> <span>{fileSize(message.file_size)}</span></>}
    </button>
  )
}

function Voice({ message }: { message: ChatMessage }) {
  const { url, failed } = useAttachment(message.id, message.file_name)
  if (!url) return <span className="muted">{failed ? 'Voice message not available' : 'Loading voice message…'}</span>
  return <audio controls src={url} aria-label="Voice message" />
}

export function DocumentRow({ message }: { message: ChatMessage }) {
  const [error, setError] = useState<unknown>(null)
  return (
    <>
      <button className="doc" onClick={() => { setError(null); saveAs(`/chat/${message.id}/file`, message.file_name).catch(setError) }}>
        <FileText size={22} />
        <span className="min-w-0">
          <span className="block break-words">{message.file_name}</span>
          <span className="muted">{message.file_name.split('.').pop()?.toUpperCase()} · {fileSize(message.file_size)}</span>
        </span>
      </button>
      {error !== null && <span role="alert" className="text-sm text-(--danger)">{errorMessage(error)}</span>}
    </>
  )
}

export function MessageItem({ message, links, photo }: { message: ChatMessage; links: Resource[]; photo: ReactNode }) {
  const first = message.kind === 'text' ? message.body.match(address)?.[0] : undefined
  const url = first ? trimUrl(first) : null
  // The preview uses only what we already have: a saved title and the site name.
  const saved = links.find((l) => l.url === url)
  const time = new Date(message.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  const stamp = (
    <span className="stamp">
      {time}
      {message.mine && (message.seen
        ? <CheckCheck size={15} className="seen" role="img" aria-label="Seen" />
        : <Check size={15} role="img" aria-label="Sent" />)}
    </span>
  )
  const side = message.mine ? 'mine' : 'theirs'
  return (
    <div className={`line ${side}`}>
      {!message.mine && photo}
      {message.kind === 'sticker' ? (
        <div className="flex flex-col items-end gap-1">
          {message.file_name ? <Picture message={message} className="sticker-image" /> : <Sticker id={message.body} />}
          {stamp}
        </div>
      ) : (
        <div className={`bubble ${side}`}>
          {message.kind === 'text' && <span className="whitespace-pre-wrap break-words">{linked(message.body)}</span>}
          {message.kind === 'image' && <Picture message={message} className="media" />}
          {message.kind === 'gif' && <img className="gif" src={message.body} alt="GIF" referrerPolicy="no-referrer" />}
          {message.kind === 'video' && <Clip message={message} className="media" />}
          {message.kind === 'audio' && <Voice message={message} />}
          {message.kind === 'document' && <DocumentRow message={message} />}
          {url && (
            <a className="preview" href={url} target="_blank" rel="noreferrer">
              {saved && <b className="block">{saved.title}</b>}
              <span className="muted">{host(url)}</span>
            </a>
          )}
          {stamp}
        </div>
      )}
    </div>
  )
}