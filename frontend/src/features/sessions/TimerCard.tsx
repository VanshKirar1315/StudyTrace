import { useEffect, useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { Stopwatch } from './Stopwatch'
import { clock, useActiveSession, useChange, useSubjects, useTasks, type Session } from '../../lib/study'

/** `watch` draws the stopwatch face (Study Sessions); the dashboard keeps the small digits. */
export function TimerCard({ watch = false }: { watch?: boolean }) {
  const active = useActiveSession()
  const subjects = useSubjects()
  const tasks = useTasks()
  const [subject, setSubject] = useState('')
  const [task, setTask] = useState('')
  const [topic, setTopic] = useState('')
  const [now, setNow] = useState(Date.now())

  const session = active.data
  useEffect(() => {
    if (!session?.running) return
    const id = setInterval(() => setNow(Date.now()), watch ? 100 : 500)
    return () => clearInterval(id)
  }, [session?.running, watch])

  // The server owns the time; the browser only adds what passed since the last answer.
  const exact = session ? session.seconds + (session.running ? Math.max(0, (now - active.dataUpdatedAt) / 1000) : 0) : 0
  const seconds = Math.floor(exact)

  const start = useChange(() => api.post('/sessions/start', { subject_id: subject || null, task_id: task || null, topic }))
  const toggle = useChange((s: Session) => api.post(s.running ? '/sessions/pause' : '/sessions/resume'))
  const end = useChange((keep: number | null) => api.post('/sessions/end', { keep_minutes: keep }))
  const problem = start.error || toggle.error || end.error || active.error
  const busy = start.isPending || toggle.isPending || end.isPending

  function finish() {
    let keep: number | null = null
    if (seconds > 4 * 3600) {
      const answer = prompt('This session is over 4 hours. How many minutes did you really study?', String(Math.floor(seconds / 60)))
      if (answer === null) return
      keep = Math.max(1, Math.round(Number(answer))) || null
    }
    end.mutate(keep)
  }

  const open = tasks.data?.filter((t) => !['completed', 'cancelled'].includes(t.status)) ?? []

  return (
    <section className="card lav flex flex-col gap-3">
      <h2 className="m-0 text-lg">Focus session</h2>
      {watch
        ? <Stopwatch seconds={exact} running={!!session?.running} />
        : <p className="display m-0 text-5xl tabular-nums" role="timer">{clock(seconds)}</p>}
      {session ? (
        <>
          <p className="muted m-0">
            {[subjects.data?.find((s) => s.id === session.subject_id)?.name, session.topic].filter(Boolean).join(' · ') || 'Studying'}
            {!session.running && ' (paused)'}
          </p>
          <div className="flex gap-2">
            <button className="btn btn-main flex-1" disabled={busy} onClick={() => toggle.mutate(session)}>{session.running ? 'Pause' : 'Resume'}</button>
            <button className="btn" disabled={busy} onClick={finish}>End</button>
          </div>
        </>
      ) : (
        <>
          <select className="input" aria-label="Task" value={task} onChange={(e) => setTask(e.target.value)}>
            <option value="">No particular task</option>
            {open.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
          <select className="input" aria-label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="">{task ? "Use the task's subject" : 'No subject'}</option>
            {subjects.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <input className="input" aria-label="Topic" placeholder="Topic (optional)" maxLength={120} value={topic} onChange={(e) => setTopic(e.target.value)} />
          <button className="btn btn-main" disabled={busy || active.isPending} onClick={() => start.mutate(undefined)}>Start studying</button>
        </>
      )}
      {problem && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(problem)}</p>}
    </section>
  )
}