import { zodResolver } from '@hookform/resolvers/zod'
import { Gift, Layers, Plus, Target, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useSearchParams } from 'react-router'
import { z } from 'zod'
import { CardsPanel, RacePanel, WinnerNews } from '../rewards/RewardsPage'
import { Field } from '../../components/Field'
import { api, errorMessage } from '../../lib/api'
import { firstName, useCollabChange, useGoals, useWorkspace, type Goal } from '../../lib/collab'

const schema = z.object({
  title: z.string().trim().min(1, 'Name the goal').max(120),
  target: z.number('Enter a number').int().min(1, 'At least 1').max(100000),
  unit: z.string().trim().min(1, 'For example: problems').max(30),
  due_date: z.string(),
  kind: z.enum(['private', 'shared', 'together']),
})
type Values = z.infer<typeof schema>

function GoalForm({ partner, onDone }: { partner: string | null; onDone: () => void }) {
  const { register, handleSubmit, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { title: '', target: 10, unit: '', due_date: '', kind: 'private' },
  })
  const save = useCollabChange((v: Values) => api.post('/goals', {
    title: v.title, target: v.target, unit: v.unit, due_date: v.due_date || null,
    together: v.kind === 'together', shared: v.kind === 'shared',
  }))
  return (
    <form className="card lav grid gap-3 sm:grid-cols-2" noValidate onSubmit={handleSubmit((v) => save.mutate(v, { onSuccess: onDone }))}>
      <h2 className="m-0 text-lg sm:col-span-2">New goal</h2>
      <Field label="Goal" error={errors.title?.message} {...register('title')} />
      <label className="flex flex-col gap-1 text-sm font-medium">Who is it for?
        <select className="input" {...register('kind')}>
          <option value="private">Only me (private)</option>
          {partner && <option value="shared">Mine, {partner} can see it</option>}
          {partner && <option value="together">Together with {partner}</option>}
        </select>
      </label>
      <Field label="Target" type="number" error={errors.target?.message} {...register('target', { valueAsNumber: true })} />
      <Field label="Unit" placeholder="problems, chapters, hours" error={errors.unit?.message} {...register('unit')} />
      <Field label="Due date (optional)" type="date" {...register('due_date')} />
      {save.error && <p role="alert" className="m-0 text-sm text-(--danger) sm:col-span-2">{errorMessage(save.error)}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn btn-main" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save goal'}</button>
        <button type="button" className="btn" onClick={onDone}>Cancel</button>
      </div>
    </form>
  )
}

function GoalCard({ goal, partner }: { goal: Goal; partner: string | null }) {
  const [amount, setAmount] = useState('1')
  const [milestone, setMilestone] = useState('')
  const url = `/goals/${goal.id}`
  const add = useCollabChange(() => api.post(`${url}/progress`, { amount: Number(amount) }))
  const undo = useCollabChange(() => api.delete(`${url}/progress/last`))
  const addStep = useCollabChange(() => api.post(`${url}/milestones`, { title: milestone }))
  const tick = useCollabChange((v: { id: string; done: boolean }) => api.put(`${url}/milestones/${v.id}`, { done: v.done }))
  const visibility = useCollabChange((shared: boolean) => api.put(`${url}/sharing`, { shared }))
  const remove = useCollabChange(() => api.delete(url))
  const problem = add.error || undo.error || addStep.error || tick.error || visibility.error || remove.error

  const percent = (value: number) => Math.min(100, (value / goal.target) * 100)
  const mine = percent(goal.your_total)
  const theirs = Math.min(100 - mine, percent(goal.total - goal.your_total))

  return (
    <section className={`card ${goal.together ? 'peach' : goal.mine ? 'lav' : 'mint'} flex flex-col gap-3`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="m-0 text-lg">{goal.title}</h2>
          <p className="muted m-0">
            {goal.together ? `Together with ${partner ?? 'your partner'}` : goal.mine ? (goal.shared ? `Visible to ${partner}` : 'Private') : `${firstName(goal.owner_name)}'s goal`}
            {goal.due_date && ` · due ${goal.due_date}`}
          </p>
        </div>
        {goal.editable && (
          <button className="btn" aria-label={`Delete ${goal.title}`} onClick={() => { if (confirm(`Delete "${goal.title}"?`)) remove.mutate(undefined) }}><Trash2 size={16} /></button>
        )}
      </div>
      <p className="m-0 text-sm"><b>{goal.total}</b> of {goal.target} {goal.unit}
        {goal.together && ` · ${goal.your_total} by you, ${goal.total - goal.your_total} by ${partner ?? 'partner'}`}</p>
      <div className="flex h-3 overflow-hidden rounded-full bg-(--soft)" role="progressbar" aria-label={goal.title} aria-valuenow={goal.total} aria-valuemin={0} aria-valuemax={goal.target}>
        {goal.mine || goal.together ? (
          <><div className="bg-(--me)" style={{ width: `${mine}%` }} /><div className="bg-(--partner)" style={{ width: `${theirs}%` }} /></>
        ) : (
          <div className="bg-(--partner)" style={{ width: `${percent(goal.total)}%` }} />
        )}
      </div>
      {goal.editable && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (Number(amount) >= 1) add.mutate(undefined) }}>
          <input className="input w-24!" type="number" min={1} aria-label={`Amount of ${goal.unit}`} value={amount} onChange={(e) => setAmount(e.target.value)} />
          <button className="btn btn-main" disabled={add.isPending}>Add progress</button>
          {goal.your_total > 0 && <button type="button" className="btn" disabled={undo.isPending} onClick={() => undo.mutate(undefined)}>Undo</button>}
        </form>
      )}
      <div className="flex flex-col">
        {goal.milestones.map((m) => (
          <label key={m.id} className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={m.done} disabled={!goal.editable || tick.isPending} onChange={(e) => tick.mutate({ id: m.id, done: e.target.checked })} />
            <span className={m.done ? 'line-through' : ''}>{m.title}</span>
          </label>
        ))}
      </div>
      {goal.editable && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (milestone.trim()) addStep.mutate(undefined, { onSuccess: () => setMilestone('') }) }}>
          <input className="input" aria-label="New milestone" placeholder="Add a milestone" maxLength={120} value={milestone} onChange={(e) => setMilestone(e.target.value)} />
          <button className="btn" disabled={addStep.isPending}>Add</button>
        </form>
      )}
      {goal.mine && !goal.together && partner && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={goal.shared} disabled={visibility.isPending} onChange={(e) => visibility.mutate(e.target.checked)} />
          {partner} can see this goal
        </label>
      )}
      {problem && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(problem)}</p>}
    </section>
  )
}

const TABS = [
  { key: 'goals', label: 'My goals', icon: Target },
  { key: 'race', label: 'Weekly race', icon: Gift },
  { key: 'cards', label: 'Card collection', icon: Layers },
]

export function GoalsPage() {
  const goals = useGoals()
  const workspace = useWorkspace()
  const [adding, setAdding] = useState(false)
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((t) => t.key === params.get('tab')) ? params.get('tab')! : 'goals'
  const partner = workspace.data?.partner ? firstName(workspace.data.partner.name) : null
  const streak = workspace.data?.streak

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="m-0 text-3xl">Goals &amp; Rewards</h1>
        {streak !== undefined && <span className="btn !cursor-default" title="Days in a row with study time or a finished task. Only you see it.">🔥 {streak} day streak</span>}
      </div>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Goals and rewards">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button key={key} role="tab" aria-selected={tab === key} className={`btn ${tab === key ? 'btn-main' : ''}`} onClick={() => setParams({ tab: key }, { replace: true })}>
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>
      <WinnerNews />
      {tab === 'race' && <RacePanel />}
      {tab === 'cards' && <CardsPanel />}
      {tab === 'goals' && (
        <>
          {adding && <GoalForm partner={partner} onDone={() => setAdding(false)} />}
          {goals.isPending && <p className="muted m-0">Loading…</p>}
          {goals.error && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(goals.error)}</p>}
          {!!goals.data?.length && (
            <div className="grid content-start gap-4 lg:grid-cols-2">
              {goals.data.map((g) => <GoalCard key={g.id} goal={g} partner={partner} />)}
            </div>
          )}
          <section className="add-tile">
            <button className="btn btn-main" onClick={() => { setAdding(true); window.scrollTo(0, 0) }}><Plus size={16} /> New goal</button>
            <span className="muted">{goals.data?.length ? 'Add one more when you are ready.' : 'Start with a small one, like 20 SQL problems.'}</span>
          </section>
        </>
      )}
    </div>
  )
}