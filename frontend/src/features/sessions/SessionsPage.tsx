import { Trash2 } from 'lucide-react'
import { api, errorMessage } from '../../lib/api'
import { clock, useChange, useSessions, useSubjects } from '../../lib/study'
import { useAuth } from '../auth/AuthContext'
import { TimerCard } from './TimerCard'

export function SessionsPage() {
  const { user } = useAuth()
  const sessions = useSessions()
  const subjects = useSubjects()
  const remove = useChange((id: string) => api.delete(`/sessions/${id}`))
  const when = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: user?.timezone })

  return (
    <div className="flex flex-col gap-4">
      <h1 className="m-0 text-3xl">Study Sessions</h1>
      <div className="ses-split">
      <TimerCard watch />
      <section className="card mint flex flex-col gap-2">
        <h2 className="m-0 text-lg">History</h2>
        {sessions.isPending && <p className="muted m-0">Loading…</p>}
        {(sessions.error || remove.error) && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(sessions.error || remove.error)}</p>}
        {sessions.data?.length === 0 && <p className="muted m-0">No finished sessions yet. Start the stopwatch to begin.</p>}
        {sessions.data?.map((s) => (
          <div key={s.id} className="flex items-center gap-3 border-t border-(--line) pt-2">
            <div className="flex-1 min-w-0">
              <p className="m-0 text-sm font-medium truncate">
                {[subjects.data?.find((x) => x.id === s.subject_id)?.name, s.topic].filter(Boolean).join(' · ') || 'Study session'}
              </p>
              <p className="muted m-0">{when.format(new Date(s.started_at))}</p>
            </div>
            <span className="tabular-nums text-sm">{clock(s.seconds)}</span>
            <button className="btn" aria-label="Delete session" onClick={() => { if (confirm('Delete this session?')) remove.mutate(s.id) }}><Trash2 size={16} /></button>
          </div>
        ))}
      </section>
      </div>
    </div>
  )
}