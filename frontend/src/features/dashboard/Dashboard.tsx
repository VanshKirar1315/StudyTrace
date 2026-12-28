import { Link } from 'react-router'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Skeleton } from '../../components/Skeleton'
import { api, errorMessage } from '../../lib/api'
import { hm, taskBody, useChange, useSummary, type Task } from '../../lib/study'
import { useAuth } from '../auth/AuthContext'
import { TimerCard } from '../sessions/TimerCard'

const card = 'card flex flex-col gap-3'

export function Dashboard() {
  const { user } = useAuth()
  const { data, error, isPending } = useSummary()
  const change = useChange((t: Task) => api.put(`/tasks/${t.id}`, taskBody(t)))
  if (!user) return null
  const now = new Date()
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: user.timezone }).format(now))
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const date = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: user.timezone }).format(now)
  const planned = data?.today.reduce((sum, t) => sum + t.estimated_minutes, 0) ?? 0
  const percent = data && planned ? Math.min(100, Math.round((100 * data.today_minutes) / planned)) : 0

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="m-0 text-3xl">{greeting}, {user.name.split(' ')[0]}</h1>
          <p className="muted m-0">{date}</p>
        </div>
        <Link className="btn btn-main" to="/tasks">Add a task</Link>
      </div>
      {isPending && <p className="sr-only" role="status">Loading your day…</p>}
      {(error || change.error) && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(error || change.error)}</p>}

      <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(280px,100%),1fr))]">
        <TimerCard />
        {isPending && <Skeleton cards={5} />}
        {data && (
          <>
            <section className={`${card} mint`}>
              <h2 className="m-0 text-lg">Today</h2>
              <p className="display m-0 text-4xl">{hm(data.today_minutes)}</p>
              <p className="muted m-0">{planned ? `${percent}% of the ${hm(planned)} you planned` : 'Plan your day in My Tasks'}</p>
              <div className="h-3 rounded-full bg-(--soft) overflow-hidden" role="progressbar" aria-label="Today's plan done" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-3 bg-(--me)" style={{ width: `${percent}%` }} />
              </div>
              <p className="m-0 text-sm">{data.tasks_done} done · {data.tasks_total - data.tasks_done} left · {data.overdue} overdue</p>
              <p className="m-0 text-sm font-medium">Productivity score: {data.score ?? 'no data yet'}</p>
              {data.score !== null && <p className="muted m-0">{data.score_parts.map((p) => `${p.label} ${p.percent}%`).join(' · ')}</p>}
            </section>
            <section className={`${card} peach`}>
              <h2 className="m-0 text-lg">Today's plan</h2>
              {data.today.length === 0 && <p className="muted m-0">Nothing planned yet. <Link className="underline" to="/tasks">Plan a task</Link>.</p>}
              {data.today.map((t) => (
                <label key={t.id} className="flex items-center gap-3 min-h-11 text-sm">
                  <input type="checkbox" className="size-5" checked={t.status === 'completed'}
                    onChange={() => change.mutate({ ...t, status: t.status === 'completed' ? 'not_started' : 'completed' })} />
                  <span className={`flex-1 ${t.status === 'completed' ? 'line-through' : ''}`}>{t.title}</span>
                  <span className="muted">{t.estimated_minutes}m</span>
                </label>
              ))}
            </section>
            <section className={`${card} lav`}>
              <h2 className="m-0 text-lg">Last 7 days (hours)</h2>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={data.week}>
                  <XAxis dataKey="day" stroke="var(--mute)" fontSize={12} tickLine={false} />
                  <YAxis stroke="var(--mute)" fontSize={12} width={32} tickLine={false} />
                  <Tooltip cursor={false} contentStyle={{ background: 'var(--card)', border: '1px solid var(--line)' }} />
                  <Bar dataKey="hours" fill="var(--me)" radius={6} />
                </BarChart>
              </ResponsiveContainer>
            </section>
            <section className={`${card} mint`}>
              <h2 className="m-0 text-lg">Subjects this week</h2>
              {data.subjects.length === 0 && <p className="muted m-0">Finish a study session to see your split.</p>}
              {data.subjects.map((s) => (
                <div key={s.name}>
                  <div className="flex justify-between text-sm"><span>{s.name}</span><span className="muted">{hm(Math.round(s.hours * 60))}</span></div>
                  <div className="h-2 rounded-full bg-(--me) mt-1" style={{ width: `${Math.max(3, (100 * s.hours) / data.subjects[0].hours)}%` }} />
                </div>
              ))}
            </section>
            <section className={`${card} peach`}>
              <h2 className="m-0 text-lg">Upcoming</h2>
              {data.upcoming.length === 0 && <p className="muted m-0">No upcoming tasks.</p>}
              {data.upcoming.map((t) => <p key={t.id} className="m-0 text-sm">{t.title} <span className="muted">· {t.planned_date}</span></p>)}
            </section>
          </>
        )}
      </div>
    </div>
  )
}