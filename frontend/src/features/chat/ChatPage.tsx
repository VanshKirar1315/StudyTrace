import { Phone, Video } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { api, errorMessage } from '../../lib/api'
import { firstName, useCollabChange } from '../../lib/collab'
import { startCall } from '../call/events'
import { useChat, useLibrary } from '../../lib/library'
import { Composer } from './Composer'
import { MessageItem } from './MessageItem'
import { PartnerPhoto } from './PartnerPhoto'
import { ProfilePanel } from './ProfilePanel'
import './chat.css'

const dayOf = (at: string) => new Date(at).toDateString()
const ASKED = 'studytrace:media-asked'

function dayLabel(at: string) {
  const day = new Date(at)
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  if (day.toDateString() === new Date().toDateString()) return 'Today'
  if (day.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return day.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Asks for camera and microphone once, up front. The browser shows its own prompt. */
function Permission() {
  const [show, setShow] = useState(() => {
    try { return !!navigator.mediaDevices && !localStorage.getItem(ASKED) } catch { return false }
  })
  if (!show) return null
  function done() {
    try { localStorage.setItem(ASKED, '1') } catch { /* the question simply returns next time */ }
    setShow(false)
  }
  async function allow() {
    // One at a time, so a missing camera does not also block the microphone.
    for (const want of [{ audio: true }, { video: true }]) {
      try { (await navigator.mediaDevices.getUserMedia(want)).getTracks().forEach((t) => t.stop()) } catch { /* asked again when used */ }
    }
    done()
  }
  return (
    <div className="pop permission">
      <h2 className="m-0 text-base">Allow camera and mic?</h2>
      <span className="muted">Needed for photos and voice messages. Files and pictures you pick need no permission.</span>
      <div className="flex gap-2">
        <button className="btn btn-main" onClick={allow}>Allow</button>
        <button className="btn" onClick={done}>Not now</button>
      </div>
    </div>
  )
}

function useTyping(newest: string | undefined) {
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const on = () => {
      setTyping(true)
      clearTimeout(timer)
      timer = setTimeout(() => setTyping(false), 3500)
    }
    window.addEventListener('st:typing', on)
    return () => { window.removeEventListener('st:typing', on); clearTimeout(timer) }
  }, [])
  useEffect(() => setTyping(false), [newest])
  return typing
}

export function ChatPage() {
  const [limit, setLimit] = useState(50)
  const [profile, setProfile] = useState(false)
  const chat = useChat(limit)
  const library = useLibrary()
  const list = useRef<HTMLDivElement>(null)
  const read = useCollabChange(() => api.post('/chat/read'))

  const messages = chat.data?.messages ?? []
  const newest = messages.at(-1)?.id
  const unread = chat.data?.unread ?? 0
  const partner = chat.data?.partner
  const name = partner ? firstName(partner.name) : ''
  const links = (library.data?.items ?? []).filter((i) => i.kind === 'link')
  const typing = useTyping(newest)

  // Scroll only the message list, and only when something new arrives.
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }, [newest, typing])

  // "Seen" means the other person had the chat open in front of them.
  const markRead = read.mutate
  useEffect(() => {
    if (!unread) return
    const look = () => { if (document.visibilityState === 'visible') markRead(undefined) }
    look()
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [unread, newest, markRead])

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="m-0 text-3xl">Chat</h1>
        <p className="muted m-0">Only the two of you can read this.</p>
      </header>
      {chat.isPending && <p className="muted m-0">Loading…</p>}
      {chat.error && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(chat.error)}</p>}
      {chat.data && !partner && (
        <section className="card lav flex flex-col items-start gap-3">
          <h2 className="m-0 text-lg">No study partner yet</h2>
          <p className="muted m-0">Chat opens once two people are in the same workspace.</p>
          <Link className="btn btn-main no-underline" to="/workspace">Open shared workspace</Link>
        </section>
      )}
      {partner && (
        <div className="flex gap-4">
          <section className="card chat">
            <div className="chat-head">
              <button className="chat-who" aria-label={`Open ${name}'s profile`} aria-expanded={profile} onClick={() => setProfile(!profile)}>
                <PartnerPhoto partner={partner} size={44} />
                <span className="flex flex-col text-left">
                  <span className="partner-name display text-lg">{name}</span>
                  <span className={typing ? 'typing-text' : 'muted'}>{typing ? 'typing…' : partner.online ? 'Online' : 'Offline'}</span>
                </span>
              </button>
              <span className="flex-1" />
              <button className="round tint" aria-label="Voice call" onClick={() => startCall(false)}><Phone size={20} /></button>
              <button className="round tint" aria-label="Video call" onClick={() => startCall(true)}><Video size={20} /></button>
            </div>
            <div ref={list} className="messages" role="log" aria-label="Messages">
              {chat.data?.has_more && limit < 1000 && <button className="btn self-center" onClick={() => setLimit(limit + 50)}>Load earlier</button>}
              {messages.length === 0 && <p className="muted m-0 self-center">No messages yet. Say hello to {name}.</p>}
              {messages.map((m, i) => (
                <div key={m.id} className="flex flex-col gap-2.5">
                  {(i === 0 || dayOf(messages[i - 1].at) !== dayOf(m.at)) && <span className="muted self-center">{dayLabel(m.at)}</span>}
                  <MessageItem message={m} links={links} photo={<PartnerPhoto partner={partner} size={28} />} />
                </div>
              ))}
              {typing && (
                <div className="line theirs">
                  <PartnerPhoto partner={partner} size={28} />
                  <div className="bubble theirs dots" role="status" aria-label={`${name} is typing`}><i /><i /><i /></div>
                </div>
              )}
            </div>
            <Composer name={name} />
            <Permission />
          </section>
          {profile && <ProfilePanel partner={partner} onClose={() => setProfile(false)} />}
        </div>
      )}
    </div>
  )
}