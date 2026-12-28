import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { api, errorMessage } from '../../lib/api'
import { hm } from '../../lib/study'
import './reports.css'

interface Report {
  period: 'week' | 'month'; offset: number; label: string
  minutes: number; planned_minutes: number; tasks_done: number; tasks_total: number; carried: number
  days_studied: number; days_total: number; streak: number; score: number | null
  bars: { label: string; planned: number; studied: number }[]
  subjects: { name: string; minutes: number }[]
  findings: { title: string; text: string }[]
  earlier: { offset: number; label: string; minutes: number; tasks_done: number }[]
  partner_name: string | null
}

const Tile = ({ label, value, note }: { label: string; value: string; note: string }) => (
  <section className="card lav flex flex-col gap-1">
    <span className="muted">{label}</span>
    <span className="display text-3xl">{value}</span>
    <span className="muted">{note}</span>
  </section>
)

export function ReportsPage() {
  const [period, setPeriod] = useState<'week' | 'month'>('week')
  const [offset, setOffset] = useState(0)
  const [include, setInclude] = useState({ totals: true, tasks: true, goals: true, partner: false })
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState('')
  const { data, error, isPending } = useQuery({
    // Starts with 'summary' so that saving a task or a session refreshes this page too.
    queryKey: ['summary', 'report', period, offset],
    queryFn: async () => (await api.get<Report>('/reports', { params: { period, offset } })).data,
    placeholderData: keepPreviousData,
  })

  const download = async (back: number) => {
    setBusy(true)
    setFailed('')
    try {
      const reply = await api.get<Blob>('/reports/pdf', { params: { period, offset: back, ...include }, responseType: 'blob' })
      const url = URL.createObjectURL(reply.data)
      const link = document.createElement('a')
      link.href = url
      link.download = `studytrace-${period}-report.pdf`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch (problem) {
      setFailed(errorMessage(problem))
    } finally {
      setBusy(false)
    }
  }

  const top = data ? Math.max(60, ...data.bars.flatMap((b) => [b.planned, b.studied])) : 60
  const longest = data?.subjects[0]?.minutes || 1
  const options = [
    ['totals', 'Totals and charts'],
    ['tasks', 'Finished and pending tasks'],
    ['goals', 'Goals and roadmap progress'],
    ...(data?.partner_name ? [['partner', `${data.partner_name}'s shared items`]] : []),
  ] as [keyof typeof include, string][]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="m-0 text-3xl">Reports</h1>
          <p className="muted m-0">Your {period} in one page, ready to save as PDF</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['week', 'month'] as const).map((p) => (
            <button key={p} className={period === p ? 'btn btn-main' : 'btn'} aria-pressed={period === p}
              onClick={() => { setPeriod(p); setOffset(0) }}>{p === 'week' ? 'Weekly' : 'Monthly'}</button>
          ))}
          <button className="btn" aria-label={`Previous ${period}`} disabled={offset >= 120} onClick={() => setOffset(offset + 1)}><ChevronLeft size={18} /></button>
          <span>{data?.label}</span>
          <button className="btn" aria-label={`Next ${period}`} disabled={offset === 0} onClick={() => setOffset(offset - 1)}><ChevronRight size={18} /></button>
          <button className="btn btn-main" disabled={busy} onClick={() => download(offset)}><Download size={16} /> {busy ? 'Preparing…' : 'Download PDF'}</button>
        </div>
      </div>
      {isPending && <p className="muted m-0" role="status">Loading…</p>}
      {(error || failed) && <p role="alert" className="m-0 text-sm text-(--danger)">{failed || errorMessage(error)}</p>}
      {data && (
        <>
          <div className="rp-tiles">
            <Tile label="Time studied" value={hm(data.minutes)} note={`of ${hm(data.planned_minutes)} planned in tasks`} />
            <Tile label="Tasks finished" value={`${data.tasks_done} / ${data.tasks_total}`} note={`${data.carried} moved to a later day`} />
            <Tile label="Days studied" value={`${data.days_studied} / ${data.days_total}`} note={`Current streak: ${data.streak}`} />
            <Tile label="Score" value={data.score === null ? '–' : String(data.score)} note="tasks, time against target, active days" />
          </div>
          <div className="rp-split">
            <section className="card lav flex flex-col gap-3">
              <h2 className="m-0 text-lg">Planned and studied</h2>
              <div className="muted flex gap-4">
                <span className="flex items-center gap-1"><span className="rp-planned inline-block h-3" /> Planned</span>
                <span className="flex items-center gap-1"><span className="rp-studied inline-block h-3" /> Studied</span>
              </div>
              <div className="rp-bars">
                {data.bars.map((b) => (
                  <div key={b.label} className="rp-col" title={`${b.label}: planned ${hm(b.planned)}, studied ${hm(b.studied)}`}>
                    <div className="rp-pair">
                      <div className="rp-planned" style={{ height: (b.planned / top) * 150 }} />
                      <div className="rp-studied" style={{ height: (b.studied / top) * 150 }} />
                    </div>
                    <span className="muted">{b.label}</span>
                    <span className="sr-only">planned {hm(b.planned)}, studied {hm(b.studied)}</span>
                  </div>
                ))}
              </div>
            </section>
            <section className="card mint flex flex-col gap-3">
              <h2 className="m-0 text-lg">By subject</h2>
              {data.subjects.map((s) => (
                <div key={s.name} className="flex flex-col gap-1">
                  <div className="flex justify-between gap-2"><span>{s.name}</span><span className="muted">{hm(s.minutes)}</span></div>
                  <div className="rp-track"><div style={{ width: `${(100 * s.minutes) / longest}%` }} /></div>
                </div>
              ))}
              {!data.subjects.length && <p className="muted m-0">No study time in this {period}.</p>}
            </section>
          </div>
          <div className="rp-split">
            <section className="card peach flex flex-col gap-3">
              <h2 className="m-0 text-lg">What the numbers say</h2>
              {data.findings.map((f) => (
                <div key={f.title} className="rp-row"><strong>{f.title}</strong><div className="muted">{f.text}</div></div>
              ))}
              {!data.findings.length && <p className="muted m-0">Finish a study session and this fills in.</p>}
              <p className="muted m-0">These are plain calculations. For predictions, open <Link to="/insights">Smart Insights</Link>.</p>
            </section>
            <section className="card pink flex flex-col gap-2">
              <h2 className="m-0 text-lg">In the PDF</h2>
              {options.map(([key, text]) => (
                <label key={key} className="flex min-h-11 items-center gap-2">
                  <input type="checkbox" checked={include[key]} onChange={(e) => setInclude({ ...include, [key]: e.target.checked })} /> {text}
                </label>
              ))}
              <p className="muted m-0">Private notes and chat are never included.</p>
            </section>
          </div>
          {data.earlier.length > 0 && (
            <section className="card lav flex flex-col gap-2">
              <h2 className="m-0 text-lg">Earlier {period}s</h2>
              {data.earlier.map((e) => (
                <div key={e.offset} className="rp-row flex items-center justify-between gap-2">
                  <div>{e.label}<div className="muted">{hm(e.minutes)}, {e.tasks_done} tasks finished</div></div>
                  <button className="btn" disabled={busy} aria-label={`PDF for ${e.label}`} onClick={() => download(e.offset)}>PDF</button>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  )
}