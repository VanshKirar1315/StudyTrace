import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { taskBody, useTasks } from '../../lib/study'
import '../reports/reports.css'

interface Insights {
  sessions: number
  focus: { score: number | null; longest_minutes: number | null; pauses_per_hour: number | null; days: { day: string; score: number }[] }
  time: { slots: { name: string; hours: string; sessions: number; focus: number | null }[]; suggestion: string | null; little_data: boolean }
  styles: { ready: boolean; have?: number; need?: number; same?: boolean; styles?: { name: string; percent: number; minutes: number; pauses_per_hour: number }[] }
  model: {
    ready: boolean; have: number; need: number; finished: number; missed: number; class_need: number
    tested_on?: number; accuracy?: number; forest?: number; baseline?: number; useful?: boolean
  }
  predictions: { id: string; title: string; minutes: number; percent: number; effects: { name: string; points: number }[] }[]
}

const Waiting = ({ have, need, what }: { have: number; need: number; what: string }) => (
  <div className="flex flex-col gap-2">
    <p className="muted m-0">Needs {need} {what}. You have {have}.</p>
    <div className="rp-track" role="progressbar" aria-valuenow={have} aria-valuemin={0} aria-valuemax={need} aria-label={what}>
      <div style={{ width: `${Math.min(100, (100 * have) / need)}%` }} />
    </div>
  </div>
)

const Stat = ({ value, label }: { value: string | number; label: string }) => (
  <div><div className="display text-3xl">{value}</div><span className="muted">{label}</span></div>
)

export function InsightsPage() {
  const queries = useQueryClient()
  const tasks = useTasks()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState('')
  const { data, error, isPending } = useQuery({
    queryKey: ['summary', 'insights'],
    queryFn: async () => (await api.get<Insights>('/insights')).data,
  })

  /** Halves a long task: the original is shortened and a second one is made. */
  const split = async (id: string) => {
    const task = tasks.data?.find((t) => t.id === id)
    if (!task) return
    const half = Math.ceil(task.estimated_minutes / 2)
    setBusy(true)
    setFailed('')
    try {
      const body = taskBody(task, { estimated_minutes: half })
      await api.post('/tasks', { ...body, title: `${task.title.slice(0, 150)} (part 2)`, status: 'not_started' })
      await api.put(`/tasks/${id}`, body)
    } catch (problem) {
      setFailed(errorMessage(problem))
    } finally {
      setBusy(false)
      await Promise.all(['summary', 'tasks'].map((key) => queries.invalidateQueries({ queryKey: [key] })))
    }
  }

  const model = data?.model
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="m-0 text-3xl">Smart Insights</h1>
        <p className="muted m-0">Learned from your own study records only</p>
      </div>
      {isPending && <p className="muted m-0" role="status">Loading…</p>}
      {(error || failed) && <p role="alert" className="m-0 text-sm text-(--danger)">{failed || errorMessage(error)}</p>}
      {data && model && (
        <>
          <div className="rp-split">
            <section className="card lav flex flex-col gap-3">
              <h2 className="m-0 text-lg">Will you finish it today?</h2>
              <span className="muted">Logistic regression on your past tasks</span>
              {!model.ready && (
                <>
                  <Waiting have={model.have} need={model.need} what="finished or missed tasks" />
                  <p className="muted m-0">It also needs at least {model.class_need} of each: you have {model.finished} finished and {model.missed} missed.</p>
                </>
              )}
              {model.ready && !model.useful && <p className="m-0">The model does not yet beat simply guessing your usual outcome, so no predictions are shown.</p>}
              {model.useful && !data.predictions.length && <p className="m-0">Nothing left open for today.</p>}
              {data.predictions.map((p) => (
                <div key={p.id} className="rp-row flex flex-col gap-2">
                  <div className="flex flex-wrap items-baseline gap-3"><span className="display text-3xl">{p.percent}%</span><span>{p.title} ({p.minutes} min)</span></div>
                  {p.effects.map((e) => (
                    <div key={e.name} className="muted flex justify-between gap-2">
                      <span>{e.name}</span><span className="whitespace-nowrap">{e.points > 0 ? '▲ raises' : '▼ lowers'} {Math.abs(e.points)} pts</span>
                    </div>
                  ))}
                  {p.minutes >= 60 && p.percent < 60 && (
                    <button className="btn self-start" disabled={busy || !tasks.data} onClick={() => split(p.id)}>Split into two tasks</button>
                  )}
                </div>
              ))}
            </section>
            <section className="card mint flex flex-col gap-3">
              <h2 className="m-0 text-lg">Best time to study</h2>
              <span className="muted">Thompson sampling over your sessions</span>
              {data.time.slots.map((s) => (
                <div key={s.name} className="flex flex-col gap-1">
                  <div className="flex justify-between gap-2">
                    <span title={s.hours}>{s.name}</span>
                    <span className="muted">{s.focus === null ? 'not tried' : `focus ${s.focus}, ${s.sessions}×`}</span>
                  </div>
                  <div className="rp-track"><div style={{ width: `${s.focus ?? 0}%` }} /></div>
                </div>
              ))}
              <p className="m-0">
                {data.time.suggestion
                  ? `Try ${data.time.suggestion.toLowerCase()} next.${data.time.little_data ? ' There is little data for it yet.' : ''}`
                  : 'Finish a study session of 5 minutes or more to start.'}
              </p>
            </section>
          </div>
          <div className="rp-split">
            <section className="card peach flex flex-col gap-3">
              <h2 className="m-0 text-lg">Focus score</h2>
              <span className="muted">A fixed formula using unbroken stretches and pauses, not only hours</span>
              {data.focus.score === null ? <p className="muted m-0">No finished sessions this week.</p> : (
                <>
                  <div className="flex flex-wrap gap-6">
                    <Stat value={data.focus.score} label="this week, out of 100" />
                    <Stat value={`${data.focus.longest_minutes} min`} label="typical longest stretch" />
                    <Stat value={data.focus.pauses_per_hour ?? 0} label="pauses per hour" />
                  </div>
                  {data.focus.days.map((d) => (
                    <div key={d.day} className="flex flex-col gap-1">
                      <div className="flex justify-between"><span>{d.day}</span><span className="muted">{d.score}</span></div>
                      <div className="rp-track"><div style={{ width: `${d.score}%` }} /></div>
                    </div>
                  ))}
                </>
              )}
            </section>
            <section className="card pink flex flex-col gap-3">
              <h2 className="m-0 text-lg">Your study styles</h2>
              <span className="muted">K-means clusters of your sessions</span>
              {data.styles.styles?.map((s) => (
                <div key={s.name} className="rp-row">
                  <div className="flex justify-between gap-2"><strong>{s.name}</strong><span className="muted">{s.percent}%</span></div>
                  <span className="muted">about {s.minutes} min, {s.pauses_per_hour} pauses per hour</span>
                </div>
              ))}
              {!data.styles.ready && (data.styles.same
                ? <p className="muted m-0">Your sessions are too alike to split into styles yet.</p>
                : <Waiting have={data.styles.have ?? 0} need={data.styles.need ?? 30} what="sessions of 5 minutes or more" />)}
            </section>
          </div>
          {model.ready && (
            <section className="card lav flex flex-col gap-3">
              <h2 className="m-0 text-lg">Model lab</h2>
              <div className="flex flex-wrap gap-8">
                <Stat value={model.have} label="training examples" />
                <Stat value={`${model.accuracy}%`} label={`accuracy on ${model.tested_on} later examples`} />
                <Stat value={`${model.baseline}%`} label="guessing the usual outcome" />
                <Stat value={`${model.forest}%`} label="random forest, for comparison" />
              </div>
              <p className="muted m-0">Features: estimated minutes, priority, subject, weekday, planned time, times moved, tasks on that day, study in the 3 days before and streak. Trained on earlier days, tested on later ones. With this little data the figures can swing a lot.</p>
            </section>
          )}
        </>
      )}
    </div>
  )
}