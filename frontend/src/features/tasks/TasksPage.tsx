import { zodResolver } from '@hookform/resolvers/zod'
import { Check, Pencil, Play, Plus, Settings2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Field } from '../../components/Field'
import { api, errorMessage } from '../../lib/api'
import { statusLabels, taskBody, todayIn, useActiveSession, useChange, useSubjects, useTasks, type Task } from '../../lib/study'
import { useAuth } from '../auth/AuthContext'
import { VoicePlanner } from '../plan/PlanPage'
import './tasks.css'

const schema = z.object({
  title: z.string().trim().min(1, 'Give the task a title').max(160),
  subject_id: z.string(),
  topic: z.string().max(120),
  description: z.string().max(2000),
  planned_date: z.string().min(1, 'Pick a date'),
  priority: z.number().int().min(1).max(3),
  estimated_minutes: z.number('Enter minutes').int().min(5, 'At least 5 minutes').max(960),
  start_time: z.string(),
  end_time: z.string(),
  status: z.enum(['not_started', 'in_progress', 'completed', 'cancelled']),
}).refine((v) => !v.start_time || !v.end_time || v.end_time > v.start_time, { path: ['end_time'], message: 'Must be after start' })
type Values = z.infer<typeof schema>

function TaskForm({ task, today, onDone }: { task: Task | null; today: string; onDone: () => void }) {
  const subjects = useSubjects()
  const { register, handleSubmit, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: task
      ? { ...(taskBody(task) as unknown as Values), subject_id: task.subject_id ?? '', start_time: task.start_time?.slice(0, 5) ?? '', end_time: task.end_time?.slice(0, 5) ?? '' }
      : { title: '', subject_id: '', topic: '', description: '', planned_date: today, priority: 2, estimated_minutes: 30, start_time: '', end_time: '', status: 'not_started' },
  })
  const save = useChange((v: Values) => {
    const body = { ...v, subject_id: v.subject_id || null, start_time: v.start_time || null, end_time: v.end_time || null }
    return task ? api.put(`/tasks/${task.id}`, body) : api.post('/tasks', body)
  })

  return (
    <form className="card lav grid gap-3 sm:grid-cols-2" noValidate onSubmit={handleSubmit((v) => save.mutate(v, { onSuccess: onDone }))}>
      <h2 className="m-0 text-lg sm:col-span-2">{task ? 'Edit task' : 'New task'}</h2>
      <Field label="Title" error={errors.title?.message} {...register('title')} />
      <label className="flex flex-col gap-1 text-sm font-medium">Subject
        <select className="input" {...register('subject_id')}>
          <option value="">None</option>
          {subjects.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <Field label="Topic or chapter" {...register('topic')} />
      <Field label="Description" {...register('description')} />
      <Field label="Planned date" type="date" error={errors.planned_date?.message} {...register('planned_date')} />
      <label className="flex flex-col gap-1 text-sm font-medium">Priority
        <select className="input" {...register('priority', { valueAsNumber: true })}>
          <option value={3}>High</option><option value={2}>Medium</option><option value={1}>Low</option>
        </select>
      </label>
      <Field label="Estimated minutes" type="number" error={errors.estimated_minutes?.message} {...register('estimated_minutes', { valueAsNumber: true })} />
      <label className="flex flex-col gap-1 text-sm font-medium">Status
        <select className="input" {...register('status')}>
          {['not_started', 'in_progress', 'completed', 'cancelled'].map((s) => <option key={s} value={s}>{statusLabels[s]}</option>)}
        </select>
      </label>
      <Field label="Start time (optional)" type="time" {...register('start_time')} />
      <Field label="End time (optional)" type="time" error={errors.end_time?.message} {...register('end_time')} />
      {save.error && <p role="alert" className="m-0 text-sm text-(--danger) sm:col-span-2">{errorMessage(save.error)}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn btn-main" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save task'}</button>
        <button type="button" className="btn" onClick={onDone}>Cancel</button>
      </div>
    </form>
  )
}

const HUES = ['#6b54c6', '#137259', '#c2410c', '#be185d', '#1d4ed8', '#8a6d00']

/** Subject chips filter the list; "Edit subjects" lets you remove one. */
function Subjects({ chosen, onChoose }: { chosen: string; onChoose: (id: string) => void }) {
  const subjects = useSubjects()
  const [name, setName] = useState('')
  const [editing, setEditing] = useState(false)
  const add = useChange(() => api.post('/subjects', { name }))
  const remove = useChange((id: string) => api.delete(`/subjects/${id}`))
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {subjects.data?.map((s, i) => (
          <button key={s.id} className="tk-chip" style={{ borderColor: HUES[i % HUES.length] }} aria-pressed={chosen === s.id}
            aria-label={editing ? `Remove subject ${s.name}` : `Show only ${s.name}`}
            onClick={() => {
              if (!editing) { onChoose(chosen === s.id ? '' : s.id); return }
              if (confirm(`Remove ${s.name}? Its tasks and sessions stay, without a subject.`)) { onChoose(''); remove.mutate(s.id) }
            }}>
            <i style={{ background: HUES[i % HUES.length] }} />{s.name}{editing && ' ×'}
          </button>
        ))}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) add.mutate(undefined, { onSuccess: () => setName('') }) }}>
          <input className="input !w-36" aria-label="New subject" placeholder="+ subject" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          {name.trim() && <button className="btn" disabled={add.isPending}>Add</button>}
        </form>
        {!!subjects.data?.length && <button className="btn !px-3" aria-label="Edit subjects" aria-pressed={editing} onClick={() => setEditing(!editing)}><Settings2 size={16} /></button>}
      </div>
      {(add.error || remove.error) && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(add.error || remove.error)}</p>}
    </div>
  )
}

const VIEWS = ['Today', 'Upcoming', 'Done', 'All'] as const

export function TasksPage() {
  const { user } = useAuth()
  const tasks = useTasks()
  const subjects = useSubjects()
  const active = useActiveSession()
  const today = todayIn(user?.timezone ?? 'Asia/Kolkata')
  const [editing, setEditing] = useState<Task | 'new' | null>(null)
  const [view, setView] = useState<(typeof VIEWS)[number]>('Today')
  const [filter, setFilter] = useState({ subject: '', day: '', sort: 'deadline' })
  const change = useChange((t: Task) => api.put(`/tasks/${t.id}`, taskBody(t)))
  const remove = useChange((id: string) => api.delete(`/tasks/${id}`))
  const start = useChange((t: Task) => api.post('/sessions/start', { subject_id: t.subject_id, task_id: t.id, topic: t.topic }))

  const all = tasks.data ?? []
  const open = (t: Task) => !['completed', 'cancelled'].includes(t.status)
  // Unfinished work from earlier days stays in Today, so nothing slips out of sight.
  const inView = {
    Today: (t: Task) => (t.planned_date === today && t.status !== 'cancelled') || (t.planned_date < today && open(t)),
    Upcoming: (t: Task) => t.planned_date > today && open(t),
    Done: (t: Task) => t.status === 'completed',
    All: () => true,
  }
  const list = all
    .filter((t) => inView[view](t) && (!filter.subject || t.subject_id === filter.subject) && (view !== 'All' || !filter.day || t.planned_date === filter.day))
    .sort((a, b) => filter.sort === 'priority' ? b.priority - a.priority || a.planned_date.localeCompare(b.planned_date) : a.planned_date.localeCompare(b.planned_date) || b.priority - a.priority)
  const todays = all.filter((t) => t.planned_date === today && t.status !== 'cancelled')
  const done = todays.filter((t) => t.status === 'completed').length
  const share = todays.length ? Math.round((100 * done) / todays.length) : 0
  const error = tasks.error || change.error || remove.error || start.error

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="tk-ring" style={{ background: `conic-gradient(var(--partner) ${share}%, var(--soft) 0)` }} aria-hidden="true"><b>{share}%</b></span>
          <div>
            <h1 className="m-0 text-3xl">My Tasks</h1>
            <p className="muted m-0">{todays.length === 0 ? 'Nothing planned for today yet.' : done === todays.length ? 'All done for today. Proud of you 🎉' : `${done} of ${todays.length} done today. Keep going!`}</p>
          </div>
        </div>
        <button className="btn" onClick={() => setEditing('new')}><Plus size={16} /> Add manually</button>
      </div>
      <VoicePlanner />
      {editing && <TaskForm key={editing === 'new' ? 'new' : editing.id} task={editing === 'new' ? null : editing} today={today} onDone={() => setEditing(null)} />}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Which tasks">
        {VIEWS.map((v) => (
          <button key={v} role="tab" aria-selected={view === v} className={`btn ${view === v ? 'btn-main' : ''}`} onClick={() => setView(v)}>
            {v} <span className="tk-count">{all.filter(inView[v]).length}</span>
          </button>
        ))}
        {view === 'All' && <input className="input !w-auto" type="date" aria-label="Show one day" value={filter.day} onChange={(e) => setFilter({ ...filter, day: e.target.value })} />}
        <select className="input !ml-auto !w-auto" aria-label="Sort by" value={filter.sort} onChange={(e) => setFilter({ ...filter, sort: e.target.value })}>
          <option value="deadline">By date</option><option value="priority">By priority</option>
        </select>
      </div>
      <Subjects chosen={filter.subject} onChoose={(subject) => setFilter({ ...filter, subject })} />
      <section className="card lav flex flex-col gap-3">
        {tasks.isPending && <p className="muted m-0">Loading…</p>}
        {error && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(error)}</p>}
        {tasks.data && list.length === 0 && <p className="muted m-auto text-center">{view === 'Done' ? 'Finished tasks land here.' : 'Nothing here. Tap the mic and say your plan 🎙️'}</p>}
        {list.map((t) => {
          const index = subjects.data?.findIndex((s) => s.id === t.subject_id) ?? -1
          const colour = index < 0 ? 'var(--line)' : HUES[index % HUES.length]
          const finished = t.status === 'completed'
          return (
            <div key={t.id} className={`tk-row${finished ? ' done' : ''}`} style={{ borderLeftColor: colour }}>
              <button className="tk-check" aria-pressed={finished} aria-label={`Mark ${t.title} ${finished ? 'not done' : 'completed'}`}
                onClick={() => change.mutate({ ...t, status: finished ? 'not_started' : 'completed' })}>
                <Check size={18} />
              </button>
              <div className="min-w-40 flex-1">
                <p className="tk-title m-0">{t.title}</p>
                <p className="muted m-0">
                  {[index >= 0 && subjects.data![index].name !== t.title && subjects.data![index].name, t.topic, t.planned_date === today ? 'Today' : t.planned_date,
                    t.priority === 3 && '🔥 High', t.status !== 'not_started' && statusLabels[t.status], `${t.actual_minutes} of ${t.estimated_minutes} min`].filter(Boolean).join(' · ')}
                </p>
                <div className="tk-bar"><div style={{ width: `${Math.min(100, (100 * t.actual_minutes) / t.estimated_minutes)}%`, background: colour }} /></div>
              </div>
              {open(t) && !active.data && <button className="btn" aria-label={`Start ${t.title}`} disabled={start.isPending} onClick={() => start.mutate(t)}><Play size={16} /> Start</button>}
              {active.data?.task_id === t.id && <span className="muted">⏱ running</span>}
              <button className="btn !px-3" aria-label={`Edit ${t.title}`} onClick={() => { setEditing(t); window.scrollTo({ top: 0 }) }}><Pencil size={16} /></button>
              <button className="btn !px-3" aria-label={`Delete ${t.title}`} onClick={() => { if (confirm(`Delete "${t.title}"?`)) remove.mutate(t.id) }}><Trash2 size={16} /></button>
            </div>
          )
        })}
      </section>
    </div>
  )
}