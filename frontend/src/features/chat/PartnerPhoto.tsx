import type { Partner } from '../../lib/library'
import { useBlobUrl } from './attachment'

export function PartnerPhoto({ partner, size }: { partner: Partner; size: number }) {
  const { url } = useBlobUrl('/chat/avatar', 'photo.webp', ['partner-avatar', partner.id, partner.avatar_version],
    partner.avatar_version > 0)
  const style = { width: size, height: size, fontSize: size * 0.36 }
  return url
    ? <img src={url} alt="" className="shrink-0 rounded-full object-cover" style={style} />
    : <span aria-hidden="true" className="dp" style={style}>{partner.name.charAt(0).toUpperCase()}</span>
}