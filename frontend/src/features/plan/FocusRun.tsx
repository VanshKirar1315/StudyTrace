import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, errorMessage } from '../../lib/api'
import { clock, taskBody, useActiveSession, useChange, useTasks } from '../../lib/study'
import { Owl } from '../trace/Owl'
import type { Run, Step } from './queue'

export function FocusRun({ run, onChange }: { run: Run; onChange: (run: Run | null) => void }) {
  const active = useActiveSession()
  const tasks = useTasks()
  const [now, setNow] = useState(Date.now())
  const session = active.data
  useEffect(() => {
    if (!session?.running) return
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [session?.running])

  const index = run.steps.findIndex((s) => !s.done)
  const step: Step | undefined = run.steps[index]
  const next = run.steps.slice(index + 1).find((s) => !s.done)
  const mine = !!session && !!step && session.task_id === step.taskId
  const seconds = mine ? session.seconds + (session.running ? Math.max(0, Math.floor((now - active.dataUpdatedAt) / 1000)) : 0) : 0
  const left = step ? step.minutes * 60 - seconds : 0

  const start = useChange((s: Step) => api.post('/sessions/start', { subject_id: s.subjectId, task_id: s.taskId, topic: '' }))
  const toggle = useChange(() => api.post(session?.running ? '/sessions/pause' : '/sessions/resume'))
  const move = useChange(async (finished: boolean) => {
    if (!step) return
    if (mine) await api.post('/sessions/end', { keep_minutes: null })
    const task = tasks.data?.find((t) => t.id === step.taskId)
    if (finished && task) await api.put(`/tasks/${task.id}`, taskBody(task, { status: 'completed' }))
    const steps = run.steps.map((s, i) => (i === index ? { ...s, done: true } : s))
    onChange({ ...run, steps })
    const following = steps.find((s) => !s.done)
    // Carry straight on only if the timer was going; otherwise wait to be asked.
    if (following && mine) await api.post('/sessions/start', { subject_id: following.subjectId, task_id: following.taskId, topic: '' })
  })
  const problem = start.error || toggle.error || move.error
  const busy = start.isPending || toggle.isPending || move.isPending || active.isPending || tasks.isPending

  if (!step) {
    return (
      <section className="card mint flex flex-col items-center gap-3 text-center">
        <Owl size={110} mood="happy" />
        <h2 className="m-0 text-xl">Plan complete</h2>
        <p className="muted m-0">You reached the end of today's plan. Well done.</p>
        <button className="btn" onClick={() => onChange(null)}>Clear the plan</button>
      </section>
    )
  }
  return (
    <section className="card lav flex flex-col items-center gap-3 text-center">
      <h2 className="m-0 text-lg">Focus run</h2>
      <p className="muted m-0">{index + 1} of {run.steps.length} · {step.title} · {step.minutes} min</p>
      <p className="display m-0 text-5xl tabular-nums" role="timer">{clock(Math.abs(left))}</p>
      {left < 0 && <p className="muted m-0">over your planned time</p>}
      <Owl size={90} mood={mine && left <= 0 ? 'happy' : 'idle'} />
      <p className="m-0" aria-live="polite">
        {mine && left <= 0
          ? `Time for ${step.title} is up. ${next ? `Ready to move on to ${next.title}?` : 'That was the last one.'}`
          : next ? `After this comes ${next.title}.` : 'This is the last one.'}
      </p>
      {session && !mine ? (
        <p className="muted m-0">Another study session is running. <Link to="/sessions">End it first</Link> to continue this plan.</p>
      ) : (
        <div className="flex flex-wrap justify-center gap-2">
          {mine
            ? <button className="btn" disabled={busy} onClick={() => toggle.mutate(undefined)}>{session.running ? 'Pause' : 'Resume'}</button>
            : <button className="btn btn-main" disabled={busy} onClick={() => start.mutate(step)}>Start {step.title}</button>}
          <button className={mine && left <= 0 ? 'btn btn-main' : 'btn'} disabled={busy} onClick={() => move.mutate(true)}>Done, next</button>
          <button className="btn" disabled={busy} onClick={() => move.mutate(false)}>Skip</button>
        </div>
      )}
      <button className="muted cursor-pointer border-0 bg-transparent underline" onClick={() => onChange(null)}>Stop this plan (your tasks stay)</button>
      {problem && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(problem)}</p>}
    </section>
  )
}