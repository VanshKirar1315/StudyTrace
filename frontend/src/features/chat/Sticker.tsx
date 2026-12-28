import { stickers } from './emoji'

export function Sticker({ id, small }: { id: string; small?: boolean }) {
  const sticker = stickers.find((s) => s.id === id)
  if (!sticker) return null
  return (
    <span className={`sticker ${small ? 'small' : ''}`} style={{ borderColor: sticker.colour }}>
      <span className="sticker-face" aria-hidden="true">{sticker.emoji}</span>
      <b style={{ background: sticker.colour }}>{sticker.text}</b>
    </span>
  )
}