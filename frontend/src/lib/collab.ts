import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { api } from './api'

export interface Person {
  minutes: number | null; target_minutes: number | null; tasks_done: number; tasks_total: number
  tasks: { id: string; title: string; done: boolean }[]
}
export interface Workspace {
  partner: (Person & { id: string; name: string }) | null
  share_study_time: boolean; shared_task_ids: string[]; streak: number; you: Person
}
export interface Activity {
  key: string; actor_id: string; kind: string; text: string; at: string
  reactions: { kind: string; user_id: string }[]; replies: { text: string; user_id: string }[]
}
export interface Goal {
  id: string; title: string; together: boolean; shared: boolean; mine: boolean; editable: boolean; owner_name: string
  target: number; unit: string; due_date: string | null; total: number; your_total: number
  milestones: { id: string; title: string; done: boolean }[]
}
export interface Notice { id: string; text: string; created_at: string; read: boolean }

const keys = ['workspace', 'feed', 'goals', 'notifications', 'roadmaps', 'paths', 'resources', 'chat', 'rewards', 'journey', 'know']
const get = <T,>(url: string) => async () => (await api.get<T>(url)).data
// Polling is the fallback for when the live connection is not available.
const poll = { refetchInterval: 30_000 }

export const useWorkspace = () => useQuery({ queryKey: ['workspace'], queryFn: get<Workspace>('/workspace'), ...poll })
export const useFeed = () => useQuery({ queryKey: ['feed'], queryFn: get<Activity[]>('/workspace/feed'), ...poll })
export const useGoals = () => useQuery({ queryKey: ['goals'], queryFn: get<Goal[]>('/goals'), ...poll })
export const useNotices = () => useQuery({ queryKey: ['notifications'], queryFn: get<Notice[]>('/notifications'), ...poll })

export function useCollabChange<V>(action: (value: V) => Promise<unknown>) {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: action,
    onSettled: () => Promise.all(keys.map((key) => queries.invalidateQueries({ queryKey: [key] }))),
  })
}

export const firstName = (name: string) => name.split(' ')[0]

/** The server only says "something changed"; the data is then fetched again normally. */
export function useLiveUpdates() {
  const queries = useQueryClient()
  useEffect(() => {
    let socket: WebSocket | undefined
    let retry: ReturnType<typeof setTimeout>
    let beat: ReturnType<typeof setInterval>
    let wait = 1000
    let stopped = false
    const refresh = () => keys.forEach((key) => queries.invalidateQueries({ queryKey: [key] }))
    const again = () => {
      if (stopped) return
      retry = setTimeout(connect, wait)
      wait = Math.min(wait * 2, 30_000)
    }
    async function connect() {
      try {
        const { ticket } = (await api.post<{ ticket: string }>('/workspace/ticket')).data
        if (stopped) return
        // Set VITE_WS_URL in production: static hosts do not forward WebSockets.
        const base = import.meta.env.VITE_WS_URL ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`
        socket = new WebSocket(`${base}/api/v1/workspace/ws?ticket=${encodeURIComponent(ticket)}`)
        socket.onopen = () => {
          wait = 1000
          refresh() // catch up on anything missed while disconnected
          beat = setInterval(() => socket?.send('ping'), 25_000)
        }
        socket.onmessage = (event: MessageEvent<string>) => {
          const message = JSON.parse(event.data) as { type: string }
          if (message.type === 'typing') window.dispatchEvent(new Event('st:typing'))
          else if (message.type === 'signal') window.dispatchEvent(new CustomEvent('st:signal', { detail: message }))
          else refresh()
        }
        socket.onclose = () => { clearInterval(beat); again() }
      } catch {
        again()
      }
    }
    connect()
    return () => {
      stopped = true
      clearTimeout(retry)
      clearInterval(beat)
      socket?.close()
    }
  }, [queries])
}