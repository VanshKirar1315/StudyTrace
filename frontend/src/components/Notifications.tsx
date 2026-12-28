import { Bell } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { api } from '../lib/api'
import { useCollabChange, useNotices } from '../lib/collab'

export function Notifications() {
  const notices = useNotices()
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const markRead = useCollabChange(() => api.post('/notifications/read'))
  const unread = notices.data?.filter((n) => !n.read).length ?? 0

  useEffect(() => setOpen(false), [pathname])

  return (
    <div className="relative">
      <button className="btn" aria-label={`Notifications, ${unread} unread`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Bell size={18} />
        {unread > 0 && <span className="rounded-full bg-(--me) px-2 text-xs text-(--on)">{unread}</span>}
      </button>
      {open && (
        <div className="card absolute right-0 top-13 z-10 flex max-h-96 w-72 flex-col gap-2 overflow-auto text-sm">
          {notices.data?.length === 0 && <p className="muted m-0">No notifications yet.</p>}
          {unread > 0 && <button className="btn" onClick={() => markRead.mutate(undefined)}>Mark all read</button>}
          {notices.data?.map((n) => (
            <div key={n.id} className="border-b border-(--line) pb-2">
              <p className={`m-0 ${n.read ? '' : 'font-semibold'}`}>{n.text}</p>
              <p className="muted m-0">{new Date(n.created_at).toLocaleString()}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}