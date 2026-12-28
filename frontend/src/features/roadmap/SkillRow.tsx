import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { skillLabels, type Skill } from '../../lib/career'
import { useCollabChange } from '../../lib/collab'
import { hm, useTasks } from '../../lib/study'

export function SkillRow({ skill }: { skill: Skill }) {
  const tasks = useTasks()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const base = `/roadmaps/skills/${skill.id}`
  const status = useCollabChange((value: string) => api.put(base, { status: value }))
  const remove = useCollabChange(() => api.delete(base))
  const addLink = useCollabChange(() => api.post(`${base}/resources`, { title, url }))
  const removeLink = useCollabChange((id: string) => api.delete(`/roadmaps/resources/${id}`))
  const linkTask = useCollabChange((v: { id: string; linked: boolean }) => api.put(`${base}/tasks/${v.id}`, { linked: v.linked }))
  const problem = status.error || remove.error || addLink.error || removeLink.error || linkTask.error
  const linked = new Set(skill.tasks?.map((t) => t.id))
  const free = tasks.data?.filter((t) => !linked.has(t.id) && t.status !== 'cancelled') ?? []

  return (
    <li className="rounded-xl border border-(--line) bg-(--card) p-3">
      <div className="flex flex-wrap items-center gap-2">
        <button className="flex min-h-11 min-w-40 flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left text-(--ink)"
          aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          <span className="text-sm font-medium">{skill.name}
            <span className="muted block font-normal">{skill.tasks_done} of {skill.tasks?.length} linked tasks done · {hm(skill.minutes ?? 0)} studied</span>
          </span>
        </button>
        <select className="input w-auto!" aria-label={`Status of ${skill.name}`} value={skill.status} disabled={status.isPending}
          onChange={(e) => status.mutate(e.target.value)}>
          {Object.entries(skillLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      {open && (
        <div className="mt-3 flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <h4 className="m-0 text-sm">Practice tasks</h4>
            {skill.tasks?.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-2 text-sm">
                <span>{t.title}{t.done && ' · done'}</span>
                <button className="btn" aria-label={`Unlink ${t.title}`} onClick={() => linkTask.mutate({ id: t.id, linked: false })}>Unlink</button>
              </div>
            ))}
            <select className="input" aria-label={`Link a task to ${skill.name}`} value="" disabled={linkTask.isPending}
              onChange={(e) => e.target.value && linkTask.mutate({ id: e.target.value, linked: true })}>
              <option value="">{free.length ? 'Link one of your tasks…' : 'Add a task in My Tasks first'}</option>
              {free.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <h4 className="m-0 text-sm">Resources</h4>
            {skill.resources?.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 text-sm">
                <a href={r.url} target="_blank" rel="noreferrer">{r.title}</a>
                <button className="btn" aria-label={`Remove ${r.title}`} onClick={() => removeLink.mutate(r.id)}>Remove</button>
              </div>
            ))}
            <form className="flex flex-wrap gap-2" onSubmit={(e) => {
              e.preventDefault()
              if (title.trim() && url.trim()) addLink.mutate(undefined, { onSuccess: () => { setTitle(''); setUrl('') } })
            }}>
              <input className="input w-auto! flex-1" aria-label="Resource name" placeholder="Name" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
              <input className="input w-auto! flex-1" aria-label="Resource link" type="url" placeholder="https://…" maxLength={500} value={url} onChange={(e) => setUrl(e.target.value)} />
              <button className="btn" disabled={addLink.isPending}>Add link</button>
            </form>
          </div>
          <button className="btn self-start" onClick={() => { if (confirm(`Remove the skill "${skill.name}"?`)) remove.mutate(undefined) }}>Remove skill</button>
        </div>
      )}
      {problem && <p role="alert" className="m-0 mt-2 text-sm text-(--danger)">{errorMessage(problem)}</p>}
    </li>
  )
}