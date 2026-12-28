import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { useCollabChange, useFeed, type Activity } from '../../lib/collab'
import { useAuth } from '../auth/AuthContext'

const reactions = [['clap', 'Clap'], ['fire', 'Fire'], ['proud', 'Proud']]
const quick = ['Great work!', 'Keep going!', 'Teach me this later']

function Item({ item, partnerName }: { item: Activity; partnerName: string }) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const react = useCollabChange((kind: string) => api.post('/workspace/reactions', { item_key: item.key, kind }))
  const reply = useCollabChange((value: string) => api.post('/workspace/replies', { item_key: item.key, text: value }))
  const you = item.actor_id === user?.id
  const name = you ? 'You' : partnerName

  return (
    <li className="rounded-xl border border-(--line) bg-(--card) p-3">
      <button className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent p-0 text-left text-(--ink)"
        aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold text-(--on) ${you ? 'bg-(--me)' : 'bg-(--partner)'}`}>
          {(you ? user!.name : partnerName).charAt(0).toUpperCase()}
        </span>
        <span className="flex-1 text-sm"><b>{name}</b> {item.text}
          <span className="muted block">{new Date(item.at).toLocaleString()}{item.replies.length > 0 && ` · ${item.replies.length} ${item.replies.length === 1 ? 'reply' : 'replies'}`}</span>
        </span>
        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
      <div className="mt-2 flex flex-wrap gap-2">
        {reactions.map(([kind, label]) => {
          const list = item.reactions.filter((r) => r.kind === kind)
          const mine = list.some((r) => r.user_id === user?.id)
          return (
            <button key={kind} className={`btn ${mine ? 'btn-main' : ''}`} aria-pressed={mine} disabled={react.isPending}
              onClick={() => react.mutate(kind)}>{label}{list.length > 0 && ` ${list.length}`}</button>
          )
        })}
      </div>
      {open && (
        <div className="mt-3 flex flex-col gap-2">
          {item.replies.map((r, i) => (
            <p key={i} className="m-0 text-sm"><b>{r.user_id === user?.id ? 'You' : partnerName}:</b> {r.text}</p>
          ))}
          <div className="flex flex-wrap gap-2">
            {quick.map((q) => <button key={q} className="btn" disabled={reply.isPending} onClick={() => reply.mutate(q)}>{q}</button>)}
          </div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) reply.mutate(text, { onSuccess: () => setText('') }) }}>
            <input className="input" aria-label="Write a reply" placeholder="Write a reply" maxLength={280} value={text} onChange={(e) => setText(e.target.value)} />
            <button className="btn" disabled={reply.isPending}>Send</button>
          </form>
        </div>
      )}
      {(react.error || reply.error) && <p role="alert" className="m-0 mt-2 text-sm text-(--danger)">{errorMessage(react.error || reply.error)}</p>}
    </li>
  )
}

export function ActivityFeed({ partnerName }: { partnerName: string }) {
  const { user } = useAuth()
  const feed = useFeed()
  const [filter, setFilter] = useState<'all' | 'you' | 'partner'>('all')
  const list = (feed.data ?? []).filter((i) => filter === 'all' || (filter === 'you') === (i.actor_id === user?.id))

  return (
    <section className="card peach flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-lg">Activity</h2>
        <div className="flex gap-2">
          {([['all', 'All'], ['you', 'You'], ['partner', partnerName]] as const).map(([key, label]) => (
            <button key={key} className={`btn ${filter === key ? 'btn-main' : ''}`} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>
          ))}
        </div>
      </div>
      {feed.isPending && <p className="muted m-0">Loading…</p>}
      {feed.error && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(feed.error)}</p>}
      {feed.data && list.length === 0 && <p className="muted m-0">Nothing shared in the last 14 days. Share a task or add progress to a goal.</p>}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {list.map((item) => <Item key={item.key} item={item} partnerName={partnerName} />)}
      </ul>
    </section>
  )
}