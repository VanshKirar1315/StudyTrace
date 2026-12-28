import { Camera, FileText, Image, Mic, Paperclip, SendHorizontal, Smile, Trash2, Video } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, errorMessage } from '../../lib/api'
import { useCollabChange } from '../../lib/collab'
import { fileSize, type ChatMessage } from '../../lib/library'
import { CameraDialog } from './CameraDialog'
import { emojiGroups, stickers } from './emoji'
import { gifsEnabled, GifPicker } from './GifPicker'
import { Sticker } from './Sticker'
import { useRecorder } from './useRecorder'

type Kind = Exclude<ChatMessage['kind'], 'text'>
const MB = 1024 * 1024
const choices = [
  { kind: 'document', label: 'Documents', icon: FileText, colour: '#c3b1ff', accept: '.pdf,.docx,.pptx,.xlsx,.txt,.md,.csv' },
  { kind: 'image', label: 'Images', icon: Image, colour: '#8ab4ff', accept: '.png,.jpg,.jpeg,.webp,.gif' },
  { kind: 'video', label: 'Videos', icon: Video, colour: '#ffba94', accept: '.mp4,.webm,.mov' },
] as const
const limit = (kind: Kind) => (kind === 'video' ? 25 : 10)

interface PickerProps { onEmoji: (e: string) => void; onSticker: (id: string) => void; onOwn: (f: File) => void; onGif: (url: string) => void }

// The GIF tab only exists once a GIPHY key has been added.
const pickerTabs = gifsEnabled ? (['Emoji', 'Stickers', 'GIFs'] as const) : (['Emoji', 'Stickers'] as const)

function Picker({ onEmoji, onSticker, onOwn, onGif }: PickerProps) {
  const [tab, setTab] = useState<'Emoji' | 'Stickers' | 'GIFs'>('Emoji')
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  return (
    <div className="pop picker">
      <div className="flex gap-1">
        {pickerTabs.map((t) => (
          <button key={t} type="button" className={`tab ${tab === t ? 'on' : ''}`} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      {tab === 'GIFs' ? <GifPicker onPick={onGif} /> : tab === 'Emoji' ? (
        <>
          <input className="input" aria-label="Search emoji" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="picker-scroll">
            {emojiGroups.map((group) => {
              const items = group.items.filter((i) => i.words.includes(query))
              if (items.length === 0) return null
              return (
                <div key={group.name}>
                  <span className="muted">{group.name}</span>
                  <div className="emoji-grid">
                    {items.map((i) => <button key={i.emoji} type="button" aria-label={i.words} onClick={() => onEmoji(i.emoji)}>{i.emoji}</button>)}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      ) : (
        <div className="picker-scroll">
          <div className="sticker-grid">
            {stickers.map((s) => <button key={s.id} type="button" aria-label={s.text} onClick={() => onSticker(s.id)}><Sticker id={s.id} small /></button>)}
          </div>
          <label className="btn mt-3 w-full">Send my own image as a sticker
            <input type="file" className="sr-only" accept=".png,.jpg,.jpeg,.webp,.gif"
              onChange={(e) => e.target.files?.[0] && onOwn(e.target.files[0])} />
          </label>
        </div>
      )}
    </div>
  )
}

export function Composer({ name }: { name: string }) {
  const [text, setText] = useState('')
  const [menu, setMenu] = useState<'attach' | 'picker' | null>(null)
  const [waiting, setWaiting] = useState<{ kind: Kind; file: File } | null>(null)
  const [camera, setCamera] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const lastTyping = useRef(0)

  const send = useCollabChange((body: string) => api.post('/chat', { body }))
  const sticker = useCollabChange((id: string) => api.post('/chat/sticker', { sticker: id }))
  const upload = useCollabChange(async ({ kind, file }: { kind: Kind; file: File }) => {
    if (file.size > limit(kind) * MB) throw new Error('too big')
    const form = new FormData()
    form.append('file', file)
    form.append('kind', kind)
    return api.post('/chat/file', form, { timeout: 0 })
  })
  const gif = useCollabChange((url: string) => api.post('/chat/gif', { url }))
  const recorder = useRecorder((file) => upload.mutate({ kind: 'audio', file }))
  const failed = send.error ?? sticker.error ?? gif.error ?? upload.error
  const problem = recorder.error
    || (upload.error?.message === 'too big' ? `That file is too big. Videos can be 25 MB, other files 10 MB.` : failed ? errorMessage(failed) : '')

  useEffect(() => {
    if (!menu) return
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setMenu(null) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(null) }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', key) }
  }, [menu])

  function type(value: string) {
    setText(value)
    if (value.trim() && Date.now() - lastTyping.current > 2000) {
      lastTyping.current = Date.now()
      api.post('/chat/typing').catch(() => {}) // only a hint, so failures do not matter
    }
  }

  function addEmoji(emoji: string) {
    const box = input.current!
    const from = box.selectionStart ?? text.length
    const to = box.selectionEnd ?? from
    type(text.slice(0, from) + emoji + text.slice(to))
    requestAnimationFrame(() => box.setSelectionRange(from + emoji.length, from + emoji.length))
  }

  function choose(kind: Kind, file: File) {
    upload.reset()
    setMenu(null)
    setCamera(false)
    setWaiting({ kind, file })
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const body = text.trim()
    if (body && !send.isPending) send.mutate(body, { onSuccess: () => { setText(''); lastTyping.current = 0 } })
  }

  return (
    <div ref={root} className="composer">
      {problem && <p role="alert" className="m-0 text-sm text-(--danger)">{problem}</p>}
      {waiting && (
        <div className="waiting">
          <span className="min-w-0 flex-1 break-words">{waiting.file.name} <span className="muted">· {fileSize(waiting.file.size)}</span></span>
          <button type="button" className="btn" disabled={upload.isPending} onClick={() => { upload.reset(); setWaiting(null) }}>Cancel</button>
          <button type="button" className="btn btn-main" disabled={upload.isPending}
            onClick={() => upload.mutate(waiting, { onSuccess: () => setWaiting(null) })}>
            {upload.isPending ? 'Sending…' : 'Send file'}
          </button>
        </div>
      )}
      {!waiting && upload.isPending && <span className="muted">Sending…</span>}

      {menu === 'attach' && (
        <div className="pop attach">
          {choices.map(({ kind, label, icon: Icon, colour, accept }) => (
            <label key={kind} className="choice">
              <span className="choice-icon" style={{ background: colour }}><Icon size={18} /></span>{label}
              <input type="file" className="sr-only" accept={accept}
                onChange={(e) => e.target.files?.[0] && choose(kind, e.target.files[0])} />
            </label>
          ))}
          <button type="button" className="choice" onClick={() => { setMenu(null); setCamera(true) }}>
            <span className="choice-icon" style={{ background: '#ff9cc0' }}><Camera size={18} /></span>Camera
          </button>
        </div>
      )}
      {menu === 'picker' && (
        <Picker onEmoji={addEmoji}
          onSticker={(id) => { setMenu(null); sticker.mutate(id) }}
          onOwn={(file) => choose('sticker', file)}
          onGif={(url) => { setMenu(null); gif.mutate(url) }} />
      )}

      {recorder.seconds !== null ? (
        <div className="flex items-center gap-2.5">
          <button type="button" className="round tint" aria-label="Delete recording" onClick={() => recorder.stop(false)}><Trash2 size={20} /></button>
          <div className="pill"><span className="rec-dot" /><span role="timer" className="py-3 text-sm">
            Recording {Math.floor(recorder.seconds / 60)}:{String(recorder.seconds % 60).padStart(2, '0')}</span></div>
          <button type="button" className="round send" aria-label="Send voice message" onClick={() => recorder.stop(true)}><SendHorizontal size={22} /></button>
        </div>
      ) : (
        <form className="flex items-center gap-2.5" onSubmit={submit}>
          <div className="pill">
            <button type="button" className="round" aria-label="Attach" aria-expanded={menu === 'attach'} onClick={() => setMenu(menu === 'attach' ? null : 'attach')}><Paperclip size={20} /></button>
            <button type="button" className="round" aria-label="Emoji and stickers" aria-expanded={menu === 'picker'} onClick={() => setMenu(menu === 'picker' ? null : 'picker')}><Smile size={20} /></button>
            <input ref={input} aria-label={`Message ${name}`} placeholder="Type a message" maxLength={2000} autoComplete="off"
              value={text} onChange={(e) => type(e.target.value)} />
          </div>
          {text.trim()
            ? <button key="send" className="round send" aria-label="Send" disabled={send.isPending}><SendHorizontal size={22} /></button>
            : <button key="mic" type="button" className="round send" aria-label="Record voice message" disabled={upload.isPending} onClick={recorder.start}><Mic size={22} /></button>}
        </form>
      )}
      {camera && <CameraDialog onPhoto={(file) => choose('image', file)} onClose={() => setCamera(false)} />}
    </div>
  )
}