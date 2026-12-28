import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './api'

export interface Subject { id: string; name: string }
export interface Task {
  id: string; title: string; subject_id: string | null; topic: string; description: string
  planned_date: string; priority: number; estimated_minutes: number; actual_minutes: number
  start_time: string | null; end_time: string | null; status: string; completed_at: string | null
}
export interface Session {
  id: string; subject_id: string | null; task_id: string | null; topic: string
  started_at: string; ended_at: string | null; seconds: number; running: boolean
}
export interface Summary {
  today_minutes: number; target_minutes: number; tasks_total: number; tasks_done: number; overdue: number
  score: number | null; score_parts: { label: string; percent: number }[]
  week: { day: string; hours: number }[]; subjects: { name: string; hours: number }[]
  today: Task[]; upcoming: Task[]
}

const get = <T,>(url: string) => async () => (await api.get<T>(url)).data

export const useSubjects = () => useQuery({ queryKey: ['subjects'], queryFn: get<Subject[]>('/subjects') })
export const useTasks = () => useQuery({ queryKey: ['tasks'], queryFn: get<Task[]>('/tasks') })
export const useSessions = () => useQuery({ queryKey: ['sessions'], queryFn: get<Session[]>('/sessions') })
export const useActiveSession = () => useQuery({ queryKey: ['active'], queryFn: get<Session | null>('/sessions/active') })
export const useSummary = () => useQuery({ queryKey: ['summary'], queryFn: get<Summary>('/dashboard'), refetchInterval: 60_000 })

/** Any change can affect several screens, so refresh all study data afterwards. */
export function useChange<V>(action: (value: V) => Promise<unknown>) {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: action,
    onSettled: () => Promise.all(['subjects', 'tasks', 'sessions', 'active', 'summary', 'rewards', 'journey'].map((key) => queries.invalidateQueries({ queryKey: [key] }))),
  })
}

export const statusLabels: Record<string, string> = {
  not_started: 'Not started', in_progress: 'In progress', completed: 'Completed', pending: 'Pending', cancelled: 'Cancelled',
}

export const hm = (minutes: number) => `${Math.floor(minutes / 60)}h ${minutes % 60}m`
export const clock = (seconds: number) =>
  [seconds / 3600, (seconds / 60) % 60, seconds % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':')
export const todayIn = (timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date())

/** What to send back when saving a task. */
export function taskBody(task: Task, changes: Partial<Task> = {}) {
  const next = { ...task, ...changes }
  // "pending" is worked out by the server from the date; store it as not started.
  return { ...next, status: next.status === 'pending' ? 'not_started' : next.status }
}