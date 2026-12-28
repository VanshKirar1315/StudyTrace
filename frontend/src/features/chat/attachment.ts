import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api } from '../../lib/api'

const types: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4a: 'audio/mp4', ogg: 'audio/ogg',
}

/** Attachments are private: fetched with the token, then shown from memory. */
export function useBlobUrl(path: string, name: string, key: unknown[], enabled = true) {
  const { data, isError } = useQuery({
    queryKey: key,
    queryFn: async () => (await api.get<Blob>(path, { responseType: 'blob' })).data,
    enabled, staleTime: Infinity, gcTime: 5 * 60_000, retry: false,
  })
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!data) return
    const type = types[name.split('.').pop()?.toLowerCase() ?? '']
    const next = URL.createObjectURL(type ? new Blob([data], { type }) : data)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [data, name])
  return { url, failed: isError }
}

export const useAttachment = (id: string, name: string, enabled = true) =>
  useBlobUrl(`/chat/${id}/file`, name, ['attachment', id], enabled)