import { useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { firstName, useCollabChange, useWorkspace, type Person, type Workspace } from '../../lib/collab'
import { hm, useTasks } from '../../lib/study'
import { ActivityFeed } from './ActivityFeed'

const cheers = ['You can do this!', 'Study together now?', 'Proud of you!']
const Problem = ({ error }: { error: unknown }) =>
  error ? <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(error)}</p> : null

function Setup() {
  const [code, setCode] = useState('')
  const [invite, setInvite] = useState('')
  const [copied, setCopied] = useState(false)
  const create = useCollabChange(async () => {
    setInvite((await api.post<{ code: string }>('/workspace/invite')).data.code)
    setCopied(false)
  })
  const join = useCollabChange(() => api.post('/workspace/join', { code }))
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="card lav flex flex-col items-start gap-3">
        <h2 className="m-0 text-lg">Invite your study partner</h2>
        <p className="muted m-0">The code works once and expires in 24 hours.</p>
        {invite && <p className="display m-0 text-4xl tracking-widest">{invite}</p>}
        <div className="flex gap-2">
          <button className="btn btn-main" disabled={create.isPending} onClick={() => create.mutate(undefined)}>{invite ? 'New code' : 'Create invite code'}</button>
          {invite && <button className="btn" onClick={() => navigator.clipboard.writeText(invite).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy'}</button>}
        </div>
        <Problem error={create.error} />
      </section>
      <form className="card mint flex flex-col items-start gap-3" onSubmit={(e) => { e.preventDefault(); if (code.trim()) join.mutate(undefined) }}>
        <h2 className="m-0 text-lg">Have a code?</h2>
        <input className="input" aria-label="Invite code" placeholder="XXXX-XXXX" maxLength={20} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
        <button className="btn btn-main" disabled={join.isPending}>Join workspace</button>
        <Problem error={join.error} />
      </form>
    </div>
  )
}

function Progress({ name, person, tone, note }: { name: string; person: Person; tone: string; note: string }) {
  const percent = person.minutes !== null && person.target_minutes ? Math.min(100, Math.round((person.minutes / person.target_minutes) * 100)) : null
  return (
    <section className={`card ${tone} flex flex-col gap-2`}>
      <h2 className="m-0 text-lg">{name}</h2>
      {percent === null ? (
        <p className="muted m-0">Study time is private.</p>
      ) : (
        <>
          <p className="display m-0 text-3xl">{hm(person.minutes!)}</p>
          <div className="h-3 overflow-hidden rounded-full bg-(--soft)" role="progressbar" aria-label={`${name}: daily target`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-(--me)" style={{ width: `${percent}%` }} />
          </div>
        </>
      )}
      <p className="muted m-0">{person.tasks_done} of {person.tasks_total} {note} done today</p>
    </section>
  )
}

function Together({ data }: { data: Workspace & { partner: NonNullable<Workspace['partner']> } }) {
  const name = firstName(data.partner.name)
  const tasks = useTasks()
  const [message, setMessage] = useState('')
  const [sent, setSent] = useState('')
  const cheer = useCollabChange(async (text: string) => {
    await api.post('/workspace/cheer', { text })
    setSent(text)
  })
  const sharing = useCollabChange((on: boolean) => api.put('/workspace/sharing', { share_study_time: on }))
  const share = useCollabChange((v: { id: string; shared: boolean }) => api.put(`/workspace/tasks/${v.id}`, { shared: v.shared }))
  const leave = useCollabChange(() => api.post('/workspace/leave'))
  const todayIds = new Set(data.you.tasks.map((t) => t.id))
  const shareable = (tasks.data ?? []).filter((t) => t.status !== 'cancelled' && (todayIds.has(t.id) || data.shared_task_ids.includes(t.id) || t.status !== 'completed'))

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        <Progress name="You" person={data.you} tone="lav" note="tasks" />
        <Progress name={name} person={data.partner} tone="mint" note="shared tasks" />
      </div>

      <section className="card flex flex-col gap-3">
        <h2 className="m-0 text-lg">Encourage {name}</h2>
        <div className="flex flex-wrap gap-2">
          {cheers.map((c) => <button key={c} className="btn" disabled={cheer.isPending} onClick={() => cheer.mutate(c)}>{c}</button>)}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (message.trim()) cheer.mutate(message, { onSuccess: () => setMessage('') }) }}>
          <input className="input" aria-label={`Message to ${name}`} placeholder={`Your own message to ${name}`} maxLength={280} value={message} onChange={(e) => setMessage(e.target.value)} />
          <button className="btn" disabled={cheer.isPending}>Send</button>
        </form>
        {sent && <p className="muted m-0" role="status">Sent to {name}: “{sent}”</p>}
        <Problem error={cheer.error} />
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card flex flex-col gap-2">
          <h2 className="m-0 text-lg">What {name} can see</h2>
          <p className="muted m-0">Everything is private until you tick it.</p>
          <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={data.share_study_time} disabled={sharing.isPending} onChange={(e) => sharing.mutate(e.target.checked)} />
            My study time
          </label>
          <div className="flex max-h-72 flex-col overflow-auto">
            {shareable.length === 0 && <p className="muted m-0">No tasks to share yet.</p>}
            {shareable.map((t) => (
              <label key={t.id} className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" checked={data.shared_task_ids.includes(t.id)} disabled={share.isPending}
                  onChange={(e) => share.mutate({ id: t.id, shared: e.target.checked })} />
                {t.title}
              </label>
            ))}
          </div>
          <Problem error={sharing.error || share.error} />
        </section>
        <section className="card flex flex-col gap-2">
          <h2 className="m-0 text-lg">{name}'s shared tasks today</h2>
          {data.partner.tasks.length === 0 && <p className="muted m-0">{name} has not shared a task for today.</p>}
          {data.partner.tasks.map((t) => (
            <p key={t.id} className="m-0 text-sm"><span className={t.done ? 'line-through' : ''}>{t.title}</span>{t.done && ' · done'}</p>
          ))}
        </section>
      </div>

      <ActivityFeed partnerName={name} />

      <button className="btn self-start" disabled={leave.isPending}
        onClick={() => { if (confirm(`Leave the workspace with ${name}? Everything you shared becomes private again.`)) leave.mutate(undefined) }}>
        Leave workspace
      </button>
      <Problem error={leave.error} />
    </>
  )
}

export function WorkspacePage() {
  const workspace = useWorkspace()
  const data = workspace.data
  return (
    <div className="flex flex-col gap-4">
      <h1 className="m-0 text-3xl">{data?.partner ? `You & ${firstName(data.partner.name)}` : 'Shared Workspace'}</h1>
      {workspace.isPending && <p className="muted m-0">Loading…</p>}
      <Problem error={workspace.error} />
      {data && (data.partner ? <Together data={{ ...data, partner: data.partner }} /> : <Setup />)}
    </div>
  )
}