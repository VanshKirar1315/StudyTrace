import { useQuery } from '@tanstack/react-query'
import { api } from './api'

export interface PathSummary {
  slug: string; name: string; line: string; total: number; done: number; partner_done: number | null
}
export interface Item { key: string; name: string }
export interface PathDetail {
  slug: string; name: string
  phases: { name: string; topics: { name: string; items: Item[] }[] }[]
  done: string[]; shared: boolean
  links: Record<string, { id: string; title: string; done: boolean }[]>
  partner_name: string | null; partner_done: string[] | null
}

export const usePaths = () => useQuery({
  queryKey: ['paths'],
  queryFn: async () => (await api.get<{ partner_name: string | null; paths: PathSummary[] }>('/paths')).data,
  refetchInterval: 30_000,
})
export const usePath = (slug: string) => useQuery({
  queryKey: ['paths', slug],
  queryFn: async () => (await api.get<PathDetail>(`/paths/${slug}`)).data,
  refetchInterval: 30_000,
})

export const colours = ['#6b54c6', '#b4399a', '#2a6fc9', '#14735a', '#b56a0f', '#c23a5c']