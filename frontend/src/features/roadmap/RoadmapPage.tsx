import { useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { projectLabels, skillLabels, useCareer, type Career, type Roadmap } from '../../lib/career'
import { firstName, useCollabChange } from '../../lib/collab'
import { SkillRow } from './SkillRow'

const Problem = ({ error }: { error: unknown }) =>
  error ? <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(error)}</p> : null

const stages = (roadmap: Roadmap) => [...new Set(roadmap.skills.map((s) => s.stage))]

function Bar({ roadmap }: { roadmap: Roadmap }) {
  return (
    <>
      <p className="m-0 text-sm"><b>{roadmap.percent}%</b> · {roadmap.completed} of {roadmap.total} skills completed
        {roadmap.target_date && ` · target ${roadmap.target_date}`}</p>
      <div className="h-3 overflow-hidden rounded-full bg-(--soft)" role="progressbar" aria-label={`${roadmap.title} progress`} aria-valuenow={roadmap.percent} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-(--me)" style={{ width: `${roadmap.percent}%` }} />
      </div>
    </>
  )
}

function NewRoadmap({ templates, onDone }: { templates: string[]; onDone: () => void }) {
  const [title, setTitle] = useState('')
  const [template, setTemplate] = useState('')
  const [date, setDate] = useState('')
  const save = useCollabChange(() => api.post('/roadmaps', { title: title.trim() || template, template: template || null, target_date: date || null }))
  return (
    <form className="card lav grid gap-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined, { onSuccess: onDone }) }}>
      <h2 className="m-0 text-lg sm:col-span-3">New roadmap</h2>
      <label className="flex flex-col gap-1 text-sm font-medium">Starter path
        <select className="input" value={template} onChange={(e) => setTemplate(e.target.value)}>
          <option value="">Start empty</option>
          {templates.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">Name
        <input className="input" maxLength={80} required={!template} placeholder={template || 'For example: Data Analyst'} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">Target date (optional)
        <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <p className="muted m-0 sm:col-span-3">Starter paths are only suggestions. Add or remove skills as you like.</p>
      <div className="flex gap-2 sm:col-span-3">
        <button className="btn btn-main" disabled={save.isPending}>Create</button>
        <button type="button" className="btn" onClick={onDone}>Cancel</button>
      </div>
      <Problem error={save.error} />
    </form>
  )
}

function Mine({ roadmap, partner }: { roadmap: Roadmap; partner: string | null }) {
  const [stage, setStage] = useState('')
  const [skill, setSkill] = useState('')
  const [project, setProject] = useState('')
  const [link, setLink] = useState('')
  const url = `/roadmaps/${roadmap.id}`
  const share = useCollabChange((shared: boolean) => api.put(`${url}/sharing`, { shared }))
  const remove = useCollabChange(() => api.delete(url))
  const addSkill = useCollabChange(() => api.post(`${url}/skills`, { stage, name: skill }))
  const addProject = useCollabChange(() => api.post(`${url}/projects`, { title: project, url: link }))
  const move = useCollabChange((v: { id: string; status: string }) => api.put(`/roadmaps/projects/${v.id}`, { status: v.status }))
  const drop = useCollabChange((id: string) => api.delete(`/roadmaps/projects/${id}`))

  return (
    <div className="flex flex-col gap-4">
      <section className="card lav flex flex-col gap-3">
        <h2 className="m-0 text-xl">{roadmap.title}</h2>
        <Bar roadmap={roadmap} />
        <div className="flex flex-wrap items-center gap-3">
          {partner && (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={roadmap.shared} disabled={share.isPending} onChange={(e) => share.mutate(e.target.checked)} />
              {partner} can see skill and project progress
            </label>
          )}
          <button className="btn ml-auto" onClick={() => { if (confirm(`Delete the roadmap "${roadmap.title}"?`)) remove.mutate(undefined) }}>Delete roadmap</button>
        </div>
        <Problem error={share.error || remove.error} />
      </section>

      {stages(roadmap).map((name, i) => (
        <section key={name} className={`card ${['mint', 'peach', 'lav'][i % 3]} flex flex-col gap-2`}>
          <h3 className="m-0 text-base">Stage {i + 1}: {name}</h3>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {roadmap.skills.filter((s) => s.stage === name).map((s) => <SkillRow key={s.id} skill={s} />)}
          </ul>
        </section>
      ))}

      <form className="card flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (stage.trim() && skill.trim()) addSkill.mutate(undefined, { onSuccess: () => setSkill('') }) }}>
        <h3 className="m-0 basis-full text-base">Add a skill</h3>
        <input className="input w-auto! flex-1" aria-label="Stage" list="stage-list" placeholder="Stage, for example Basics" maxLength={60} value={stage} onChange={(e) => setStage(e.target.value)} />
        <datalist id="stage-list">{stages(roadmap).map((s) => <option key={s} value={s} />)}</datalist>
        <input className="input w-auto! flex-1" aria-label="Skill" placeholder="Skill" maxLength={80} value={skill} onChange={(e) => setSkill(e.target.value)} />
        <button className="btn" disabled={addSkill.isPending}>Add skill</button>
        <Problem error={addSkill.error} />
      </form>

      <section className="card flex flex-col gap-2">
        <h3 className="m-0 text-base">Projects</h3>
        {roadmap.projects.length === 0 && <p className="muted m-0">Add a project that shows these skills.</p>}
        {roadmap.projects.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="min-w-40 flex-1">{p.url ? <a href={p.url} target="_blank" rel="noreferrer">{p.title}</a> : p.title}</span>
            <select className="input w-auto!" aria-label={`Status of ${p.title}`} value={p.status} onChange={(e) => move.mutate({ id: p.id, status: e.target.value })}>
              {Object.entries(projectLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button className="btn" aria-label={`Remove ${p.title}`} onClick={() => { if (confirm(`Remove "${p.title}"?`)) drop.mutate(p.id) }}>Remove</button>
          </div>
        ))}
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (project.trim()) addProject.mutate(undefined, { onSuccess: () => { setProject(''); setLink('') } }) }}>
          <input className="input w-auto! flex-1" aria-label="Project name" placeholder="Project name" maxLength={120} value={project} onChange={(e) => setProject(e.target.value)} />
          <input className="input w-auto! flex-1" aria-label="Project link" type="url" placeholder="https://… (optional)" maxLength={500} value={link} onChange={(e) => setLink(e.target.value)} />
          <button className="btn" disabled={addProject.isPending}>Add project</button>
        </form>
        <Problem error={addProject.error || move.error || drop.error} />
      </section>
    </div>
  )
}

function Theirs({ name, roadmaps }: { name: string; roadmaps: Career['partner'] }) {
  return (
    <section className="card mint flex flex-col gap-3">
      <h2 className="m-0 text-lg">{name}'s shared roadmaps</h2>
      {roadmaps.map((r) => (
        <div key={r.id} className="flex flex-col gap-2">
          <h3 className="m-0 text-base">{r.title}</h3>
          <Bar roadmap={r} />
          <p className="muted m-0">
            {r.skills.filter((s) => s.status !== 'not_started').map((s) => `${s.name} (${skillLabels[s.status]})`).join(' · ') || 'No skill started yet.'}
          </p>
          {r.projects.length > 0 && <p className="muted m-0">Projects: {r.projects.map((p) => `${p.title} (${projectLabels[p.status]})`).join(' · ')}</p>}
        </div>
      ))}
    </section>
  )
}

export function RoadmapPage() {
  const career = useCareer()
  const [adding, setAdding] = useState(false)
  const [chosen, setChosen] = useState('')
  const data = career.data
  const partner = data?.partner_name ? firstName(data.partner_name) : null
  const current = data?.mine.find((r) => r.id === chosen) ?? data?.mine[0]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="m-0 text-3xl">Career Roadmap</h1>
        <button className="btn btn-main" onClick={() => setAdding(true)}>New roadmap</button>
      </div>
      {career.isPending && <p className="muted m-0">Loading…</p>}
      <Problem error={career.error} />
      {data && adding && <NewRoadmap templates={data.templates} onDone={() => setAdding(false)} />}
      {data?.mine.length === 0 && !adding && <p className="muted m-0">No roadmap yet. Create one from a starter path or from scratch.</p>}
      {data && data.mine.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {data.mine.map((r) => <button key={r.id} className={`btn ${r.id === current?.id ? 'btn-main' : ''}`} aria-pressed={r.id === current?.id} onClick={() => setChosen(r.id)}>{r.title}</button>)}
        </div>
      )}
      {current && <Mine key={current.id} roadmap={current} partner={partner} />}
      {data && partner && data.partner.length > 0 && <Theirs name={partner} roadmaps={data.partner} />}
    </div>
  )
}