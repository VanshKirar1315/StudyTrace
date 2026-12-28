import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Camera, ChevronDown, KeyRound, MonitorSmartphone, Pencil } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Avatar } from '../../components/Avatar'
import { Field } from '../../components/Field'
import { api, errorMessage, type User } from '../../lib/api'
import { useAuth } from '../auth/AuthContext'
import './settings.css'

const profile = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(80),
  bio: z.string().max(280, 'Keep it under 280 characters'),
})
const passwords = z.object({
  current_password: z.string().min(1, 'Enter your current password'),
  new_password: z.string().min(8, 'Use at least 8 characters').max(128),
})

function Result({ state, done }: { state: { isSuccess: boolean; error: unknown }; done: string }) {
  if (state.error) return <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(state.error)}</p>
  return state.isSuccess ? <p role="status" className="m-0 text-sm text-(--partner)">{done}</p> : null
}

export function Settings() {
  const { user, setUser } = useAuth()
  const [editing, setEditing] = useState(false)
  const [keyOpen, setKeyOpen] = useState(false)

  const details = useForm<z.infer<typeof profile>>({ resolver: zodResolver(profile), values: user ?? undefined })
  const secret = useForm<z.infer<typeof passwords>>({ resolver: zodResolver(passwords) })

  const save = useMutation({
    mutationFn: async (values: z.infer<typeof profile>) => (await api.put<User>('/users/me', {
      // StudyTrace is used in India; the daily target is no longer asked for.
      ...values, timezone: 'Asia/Kolkata', daily_target_minutes: user!.daily_target_minutes,
    })).data,
    onSuccess: (saved) => { setUser(saved); setEditing(false) },
  })
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData()
      form.append('file', file)
      return (await api.put<User>('/users/me/avatar', form)).data
    },
    onSuccess: setUser,
  })
  const password = useMutation({
    mutationFn: (values: z.infer<typeof passwords>) => api.put('/users/me/password', values),
    onSuccess: () => secret.reset(),
  })
  const others = useMutation({ mutationFn: () => api.post('/auth/logout-others') })

  if (!user) return null
  const errors = details.formState.errors

  return (
    <div className="flex flex-col gap-4">
      <h1 className="m-0 text-3xl">Settings</h1>

      <div className="st-split">
      <section className="card lav flex flex-col items-center justify-center gap-3 text-center">
        <label className="st-photo" title="Change picture">
          <Avatar user={user} size={104} />
          <i className="st-cam"><Camera size={18} /></i>
          <input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Change profile picture (PNG, JPEG or WebP, under 2 MB)"
            onChange={(e) => { const file = e.target.files?.[0]; if (file) upload.mutate(file); e.target.value = '' }} />
        </label>
        {upload.isPending && <p className="muted m-0">Uploading…</p>}
        <Result state={upload} done="Looking good! Picture updated." />
        {editing ? (
          <form className="flex w-full max-w-md flex-col gap-3 text-left" noValidate onSubmit={details.handleSubmit((v) => save.mutate(v))}>
            <Field label="Name" error={errors.name?.message} {...details.register('name')} />
            <Field label="About you" error={errors.bio?.message} {...details.register('bio')} />
            <div className="flex justify-center gap-2">
              <button className="btn btn-main" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</button>
              <button type="button" className="btn" onClick={() => { details.reset(); setEditing(false) }}>Cancel</button>
            </div>
          </form>
        ) : (
          <>
            <h2 className="m-0 text-2xl">{user.name}</h2>
            <p className="muted m-0">{user.bio || 'Add a line about you ✨'}</p>
            <button className="btn" onClick={() => setEditing(true)}><Pencil size={16} /> Edit profile</button>
          </>
        )}
        <Result state={save} done="Profile saved." />
      </section>

      <div className="flex flex-col gap-4">
      <section className="card peach flex flex-col gap-3">
        <button className="st-row" aria-expanded={keyOpen} onClick={() => setKeyOpen(!keyOpen)}>
          <span className="st-icon"><KeyRound size={20} /></span>
          <span className="flex-1"><b>Password</b><br /><span className="muted">Tap to change it</span></span>
          <ChevronDown size={20} className={keyOpen ? 'rotate-180' : ''} />
        </button>
        {keyOpen && (
          <form className="flex max-w-md flex-col gap-3" noValidate onSubmit={secret.handleSubmit((v) => password.mutate(v))}>
            <Field label="Current password" type="password" autoComplete="current-password"
              error={secret.formState.errors.current_password?.message} {...secret.register('current_password')} />
            <Field label="New password" type="password" autoComplete="new-password"
              error={secret.formState.errors.new_password?.message} {...secret.register('new_password')} />
            <Result state={password} done="Password changed. Other devices are signed out." />
            <button className="btn btn-main self-start" disabled={password.isPending}>Change password</button>
          </form>
        )}
      </section>

      <section className="card mint flex flex-1 flex-col justify-center gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="st-icon"><MonitorSmartphone size={20} /></span>
          <span className="flex-1"><b>Other devices</b><br /><span className="muted">Sign out everywhere except this browser.</span></span>
          <button className="btn" disabled={others.isPending} onClick={() => others.mutate()}>Sign them out</button>
        </div>
        <Result state={others} done="Other devices are signed out." />
      </section>
      </div>
      </div>
    </div>
  )
}