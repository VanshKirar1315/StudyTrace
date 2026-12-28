import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation } from 'react-router'
import { z } from 'zod'
import { Field } from '../../components/Field'
import { Logo } from '../../components/Logo'
import { errorMessage } from '../../lib/api'
import { useAuth } from './AuthContext'

const login = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
  name: z.string().optional(),
  code: z.string().optional(),
})
const register = login.extend({
  name: z.string().trim().min(1, 'Enter your name').max(80),
  password: z.string().min(8, 'Use at least 8 characters').max(128),
})
type Values = z.infer<typeof login>

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { user, signIn } = useAuth()
  const location = useLocation()
  const [problem, setProblem] = useState('')
  const isRegister = mode === 'register'
  const { register: field, handleSubmit, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(isRegister ? register : login),
  })

  if (user) return <Navigate to={location.state?.from ?? '/'} replace />

  const submit = handleSubmit(async (values) => {
    setProblem('')
    try {
      await signIn(mode, values)
    } catch (error) {
      setProblem(errorMessage(error))
    }
  })

  return (
    <main className="min-h-screen grid place-items-center p-4">
      <form onSubmit={submit} noValidate className="card lav w-full max-w-sm flex flex-col gap-4">
        <Logo />
        <h1 className="text-2xl m-0">{isRegister ? 'Create your account' : 'Welcome back'}</h1>
        {isRegister && <Field label="Name" error={errors.name?.message} autoComplete="name" {...field('name')} />}
        <Field label="Email" type="email" error={errors.email?.message} autoComplete="email" {...field('email')} />
        <Field label="Password" type="password" error={errors.password?.message}
          autoComplete={isRegister ? 'new-password' : 'current-password'} {...field('password')} />
        {isRegister && <Field label="Invite code (if you were given one)" {...field('code')} />}
        {problem && <p role="alert" className="m-0 text-sm text-(--danger)">{problem}</p>}
        <button className="btn btn-main" disabled={isSubmitting}>
          {isSubmitting ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
        </button>
        <p className="muted m-0">
          {isRegister ? 'Already have an account? ' : 'New here? '}
          <Link className="text-(--me) underline" to={isRegister ? '/login' : '/register'}>
            {isRegister ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
      </form>
    </main>
  )
}
