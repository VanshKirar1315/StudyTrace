import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { hm } from '../../lib/study'
import type { Analytics } from './AnalyticsPage'

// Checked for colour-blind separation and contrast on both themes' cards.
export const series = ['#199e70', '#c98500', '#9085e9', '#d55181']
const OTHER = '#8a8a8a'

const axis = { tick: { fill: 'var(--mute)', fontSize: 12 }, tickLine: false, axisLine: false }
const tip = {
  contentStyle: { background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 10, color: 'var(--ink)' },
  itemStyle: { color: 'var(--ink)' },
}
// Dates arrive as plain days, so format them in UTC to stop them shifting.
const day = (date: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(date))

export function DailyChart({ daily }: { daily: Analytics['daily'] }) {
  return (
    <>
      <div className="h-60" role="img" aria-label="Line chart of study time for each day. The table below has the same numbers.">
        <ResponsiveContainer>
          <AreaChart data={daily.map((d) => ({ label: day(d.date), hours: Math.round((d.minutes / 60) * 100) / 100 }))}>
            <CartesianGrid stroke="var(--line)" strokeOpacity={0.5} vertical={false} />
            <XAxis dataKey="label" {...axis} minTickGap={32} />
            <YAxis {...axis} width={34} unit="h" allowDecimals={false} />
            <Tooltip {...tip} formatter={(v) => [`${v}h`, 'Studied']} />
            <Area dataKey="hours" type="linear" stroke={series[2]} strokeWidth={2} fill={series[2]} fillOpacity={0.16} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <details className="text-sm">
        <summary className="muted cursor-pointer">Show as table</summary>
        <div className="max-h-48 overflow-auto">
          <table className="w-full">
            <thead><tr><th className="text-left">Day</th><th className="text-right">Studied</th></tr></thead>
            <tbody>{daily.map((d) => <tr key={d.date}><td>{day(d.date)}</td><td className="text-right">{hm(d.minutes)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </>
  )
}

export function SubjectChart({ subjects, total }: { subjects: Analytics['subjects']; total: number }) {
  const colour = (slot: number | null) => (slot === null ? OTHER : series[slot])
  return (
    <>
      <div className="relative h-48">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={subjects} dataKey="minutes" nameKey="name" innerRadius="68%" outerRadius="92%" paddingAngle={2} stroke="none">
              {subjects.map((s) => <Cell key={s.name} fill={colour(s.slot)} />)}
            </Pie>
            <Tooltip {...tip} formatter={(v) => hm(Number(v))} />
          </PieChart>
        </ResponsiveContainer>
        <span className="display pointer-events-none absolute inset-0 grid place-items-center text-xl">{hm(total)}</span>
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
        {subjects.map((s) => (
          <li key={s.name} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: colour(s.slot) }} />
            <span className="flex-1">{s.name}</span>
            <b>{hm(s.minutes)}</b>
          </li>
        ))}
      </ul>
    </>
  )
}

export function Heatmap({ cells, target }: { cells: Analytics['heatmap']; target: number }) {
  // Four steps of one colour, measured against your own daily target.
  const level = (m: number) => (m === 0 ? 0 : Math.min(4, Math.ceil((4 * m) / target)))
  const shade = (n: number) => (n === 0 ? 'var(--soft)' : `color-mix(in srgb, ${series[0]} ${n * 25}%, var(--soft))`)
  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto">
        <div className="an-heat">
          {['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((n, i) => <span key={i} className="an-day">{n}</span>)}
          {cells.map((c) => (
            <span key={c.date} role="img" aria-label={`${day(c.date)}: ${hm(c.minutes)}`} title={`${day(c.date)}: ${hm(c.minutes)}`}
              className="an-cell" style={{ background: shade(level(c.minutes)) }} />
          ))}
        </div>
      </div>
      <span className="muted flex items-center gap-1">Less {[0, 1, 2, 3, 4].map((n) => <span key={n} className="an-key" style={{ background: shade(n) }} />)} More · brightest means you met your target</span>
    </div>
  )
}

export function WeekChart({ weeks }: { weeks: Analytics['weeks'] }) {
  return (
    <>
      <div className="h-52">
        <ResponsiveContainer>
          <BarChart data={weeks.map((w) => ({ label: day(w.start), Planned: w.planned, Done: w.done }))} barGap={3}>
            <XAxis dataKey="label" {...axis} />
            <YAxis {...axis} width={28} allowDecimals={false} />
            <Tooltip {...tip} cursor={false} />
            <Bar dataKey="Planned" fill={OTHER} fillOpacity={0.45} radius={[4, 4, 0, 0]} maxBarSize={22} />
            <Bar dataKey="Done" fill={series[1]} radius={[4, 4, 0, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <span className="muted flex gap-4">
        <span><span className="an-key mr-1" style={{ background: OTHER, opacity: 0.45 }} />Planned</span>
        <span><span className="an-key mr-1" style={{ background: series[1] }} />Done</span>
      </span>
    </>
  )
}

export function HourChart({ hours }: { hours: number[] }) {
  const name = (i: number) => `${(i * 2) % 12 || 12}${i < 6 ? 'a' : 'p'}`
  const peak = Math.max(...hours)
  return (
    <>
      <div className="h-52">
        <ResponsiveContainer>
          <BarChart data={hours.map((minutes, i) => ({ label: name(i), minutes }))}>
            <XAxis dataKey="label" {...axis} interval={0} tick={{ fill: 'var(--mute)', fontSize: 11 }} />
            <Tooltip {...tip} cursor={false} formatter={(v) => [hm(Number(v)), 'Studied']} />
            <Bar dataKey="minutes" radius={[6, 6, 0, 0]}>
              {hours.map((m, i) => <Cell key={i} fill={series[3]} fillOpacity={m === peak ? 1 : 0.45} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <span className="muted">Your strongest 2-hour block starts at {name(hours.indexOf(peak))}.</span>
    </>
  )
}