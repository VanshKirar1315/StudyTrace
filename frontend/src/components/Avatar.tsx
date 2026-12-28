import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api, type User } from '../lib/api'

export function Avatar({ user, size = 40 }: { user: User; size?: number }) {
  // The picture is private, so it is fetched with the token, not through an <img> URL.
  const { data } = useQuery({
    queryKey: ['avatar', user.id, user.avatar_version],
    queryFn: async () => (await api.get<Blob>('/users/me/avatar', { responseType: 'blob' })).data,
    enabled: user.avatar_version > 0,
    staleTime: Infinity,
  })
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!data) return
    const next = URL.createObjectURL(data)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [data])

  const style = { width: size, height: size }
  return url ? (
    <img src={url} alt={user.name} className="rounded-full object-cover" style={style} />
  ) : (
    <span role="img" aria-label={user.name} style={style}
      className="rounded-full bg-(--me) text-(--on) grid place-items-center font-semibold">
      {user.name.charAt(0).toUpperCase()}
    </span>
  )
}
