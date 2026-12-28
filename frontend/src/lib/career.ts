import { useQuery } from '@tanstack/react-query'
import { api } from './api'

export interface Skill {
  id: string; stage: string; name: string; status: 'not_started' | 'learning' | 'completed'
  // Only present on your own roadmaps.
  resources?: { id: string; title: string; url: string }[]
  tasks?: { id: string; title: string; done: boolean }[]
  tasks_done?: number; minutes?: number
}
export interface Roadmap {
  id: string; title: string; target_date: string | null; shared: boolean
  percent: number; completed: number; total: number; skills: Skill[]
  projects: { id: string; title: string; url: string; status: 'planned' | 'building' | 'done' }[]
}
export interface Career { mine: Roadmap[]; partner_name: string | null; partner: Roadmap[]; templates: string[] }

export const useCareer = () => useQuery({
  queryKey: ['roadmaps'],
  queryFn: async () => (await api.get<Career>('/roadmaps')).data,
  refetchInterval: 30_000,
})

export const skillLabels = { not_started: 'Not started', learning: 'Learning', completed: 'Completed' }
export const projectLabels = { planned: 'Planned', building: 'Building', done: 'Done' }