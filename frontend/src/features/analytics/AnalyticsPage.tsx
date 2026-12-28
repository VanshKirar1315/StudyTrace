import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { api, errorMessage } from '../../lib/api'
import { hm } from '../../lib/study'
import { DailyChart, HourChart, Heatmap, SubjectChart, WeekChart, series } from './charts'
import './analytics.css'

export interface Analytics {
  days: number; total_minutes: number; average_minutes: number; target_minutes: number
  tasks_planned: number; tasks_done: number; streak: number; best_streak: number
  daily: { date: string; minutes: number }[]
  subjects: { name: string; slot: number | null; minutes: number }[]
  heatmap: { date: string; minutes: number }[]
  weeks: { start: string; planned: number; done: number }[]
  hours: number[]
}

const Tile = ({ label, value, note, colour }: { label: string; value: string; note: string; colour: string }) => (
  <section className="an-panel an-tile" style={{ borderTopColor: colour }}>
    <span className="muted">{label}</span>
    <span className="display text-3xl">{value}</span>
    <span className="muted">{note}</span>
  </section>
)

const Panel = ({ title, note, span, children }: { title: string; note?: ReactNode; span: string; children: ReactNode }) => (
  <section className={`an-panel ${span}`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="m-0 text-lg">{title}</h2>
      {note && <span className="muted">{note}</span>}
    </div>
    {children}
  </section>
)

const Empty = ({ children }: { children: ReactNode }) => <p className="muted m-0 py-10 text-center">{children}</p>

export function AnalyticsPage() {
  const [days, setDays] = useState(30)
  const { data, error, isPending } = useQuery({
    // Starts with 'summary' so that saving a task or a session refreshes this page too.
    queryKey: ['summary', 'analytics', days],
    queryFn: async () => (await api.get<Analytics>(`/analytics?days=${days}`)).data,
    placeholderData: keepPreviousData,
  })
  const finished = data && data.tasks_planned ? `${Math.round((100 * data.tasks_done) / data.tasks_planned)}%` : '–'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="m-0 text-3xl">Your study story</h1>
          <p className="muted m-0">Only your own numbers. Your partner cannot see this page's data.</p>
        </div>
        <div className="an-range" role="group" aria-label="Time range">
          {[7, 30, 90].map((n) => <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}>{n} days</button>)}
        </div>
      </div>
      {isPending && <p className="muted m-0" role="status">Loading…</p>}
      {error && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(error)}</p>}
      {data && (
        <>
          <div className="an-tiles">
            <Tile label="Focus time" value={hm(data.total_minutes)} note={`last ${data.days} days`} colour={series[2]} />
            <Tile label="Daily average" value={hm(data.average_minutes)} note="per day" colour={series[0]} />
            <Tile label="Tasks finished" value={finished} note={`${data.tasks_done} of ${data.tasks_planned} planned`} colour={series[1]} />
            <Tile label="Current streak" value={`${data.streak} ${data.streak === 1 ? 'day' : 'days'}`} note={`best ${data.best_streak}`} colour={series[3]} />
          </div>
          <div className="an-bento">
            <Panel title="Focus time, day by day" span="an-8">
              {data.total_minutes ? <DailyChart daily={data.daily} /> : <Empty>Finish a study session and your line starts here.</Empty>}
            </Panel>
            <Panel title="Where the time went" span="an-4">
              {data.subjects.length ? <SubjectChart subjects={data.subjects} total={data.total_minutes} /> : <Empty>No study time in this range.</Empty>}
            </Panel>
            <Panel title="Consistency" note="Last 16 weeks. Brighter means more study." span="an-12">
              <Heatmap cells={data.heatmap} target={data.target_minutes} />
            </Panel>
            <Panel title="Planned and finished tasks" note="Last 6 weeks" span="an-6">
              {data.weeks.some((w) => w.planned) ? <WeekChart weeks={data.weeks} /> : <Empty>Plan a few tasks to compare.</Empty>}
            </Panel>
            <Panel title="When you focus best" note={`Last ${data.days} days`} span="an-6">
              {data.hours.some(Boolean) ? <HourChart hours={data.hours} /> : <Empty>No study time in this range.</Empty>}
            </Panel>
          </div>
        </>
      )}
    </div>
  )
}