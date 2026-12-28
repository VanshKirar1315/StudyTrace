import { useQuery } from '@tanstack/react-query'
import { api } from './api'

export interface Resource {
  id: string; kind: 'note' | 'link' | 'file'; title: string; body: string; url: string; tags: string[]
  shared: boolean; mine: boolean; file_name: string; file_size: number; created_at: string
}
export interface Library { partner_name: string | null; items: Resource[] }
export interface ChatMessage {
  id: string; kind: 'text' | 'gif' | 'sticker' | 'image' | 'video' | 'audio' | 'document'
  body: string; file_name: string; file_size: number; mine: boolean; seen: boolean; at: string
}
export interface Partner { id: string; name: string; bio: string; avatar_version: number; online: boolean }
export interface SharedItems {
  media: ChatMessage[]; documents: ChatMessage[]; links: ChatMessage[]
  resource_files: { id: string; title: string; file_name: string }[]
  resource_links: { id: string; title: string; url: string }[]
}
export interface Chat {
  partner: Partner | null
  messages: ChatMessage[]; has_more: boolean; unread: number
}

export const useLibrary = () => useQuery({
  queryKey: ['resources'], queryFn: async () => (await api.get<Library>('/resources')).data, refetchInterval: 30_000,
})

export const useChat = (limit: number) => useQuery({
  queryKey: ['chat', limit], queryFn: async () => (await api.get<Chat>(`/chat?limit=${limit}`)).data,
  placeholderData: (previous) => previous, refetchInterval: 15_000,
})

export const useShared = (enabled: boolean) => useQuery({
  queryKey: ['chat', 'shared'], queryFn: async () => (await api.get<SharedItems>('/chat/shared')).data, enabled,
})

export const host = (url: string) => {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url }
}

export const fileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`

/** Files are private, so they are fetched with the token and then saved. */
export const downloadFile = (item: { id: string; file_name: string }) => saveAs(`/resources/${item.id}/file`, item.file_name)

export async function saveAs(path: string, name: string) {
  const { data } = await api.get<Blob>(path, { responseType: 'blob' })
  const url = URL.createObjectURL(data)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}