import type { PointerEvent, ReactNode } from 'react'
import type { Card } from '../../lib/rewards'

const ART: Record<string, [string, string, ReactNode]> = {
  spark: ['#3a7bd5', '#7fe3bd', <><path d="M60 20l9 27 27 9-27 9-9 27-9-27-27-9 27-9z" fill="#fff" /><circle cx="92" cy="28" r="4" fill="#fff" /><circle cx="28" cy="86" r="3" fill="#fff" /></>],
  flame: ['#d9480f', '#ffba94', <><path d="M60 14c6 22 30 30 30 56a30 30 0 01-60 0c0-14 8-20 12-30 4 8 8 10 10 10-4-14 0-26 8-36z" fill="#fff" /><path d="M60 62c10 10 14 16 14 24a14 14 0 01-28 0c0-8 6-14 14-24z" fill="#ff8a4c" /></>],
  diver: ['#0b7285', '#5b93f3', <><circle cx="60" cy="56" r="40" fill="none" stroke="#fff" strokeWidth="3" opacity=".35" /><circle cx="60" cy="56" r="27" fill="none" stroke="#fff" strokeWidth="3" opacity=".6" /><circle cx="60" cy="56" r="14" fill="#fff" /><path d="M60 70v30" stroke="#fff" strokeWidth="3" /></>],
  bond: ['#5f3dc4', '#e599f7', <><circle cx="47" cy="56" r="25" fill="none" stroke="#fff" strokeWidth="8" /><circle cx="73" cy="56" r="25" fill="none" stroke="#ffe08a" strokeWidth="8" /><path d="M60 14l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#fff" /></>],
  summit: ['#7048e8', '#ffd43b', <><path d="M12 90l34-52 14 20 12-16 36 48z" fill="#fff" /><path d="M46 38l-9 14 9-5 7 8z" fill="#8f7ee7" /><path d="M72 42V16l20 7-20 8" fill="#ffe08a" stroke="#ffe08a" strokeWidth="3" /></>],
}

function tilt(e: PointerEvent<HTMLDivElement>) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const box = e.currentTarget.getBoundingClientRect()
  const x = (e.clientX - box.left) / box.width - 0.5, y = (e.clientY - box.top) / box.height - 0.5
  e.currentTarget.style.transform = `perspective(700px) rotateY(${x * 22}deg) rotateX(${-y * 22}deg) scale(1.05)`
}

export function CollectCard({ card }: { card: Card }) {
  const [from, to, art] = ART[card.key]
  return (
    <div className={`tc ${card.rarity.toLowerCase()}${card.earned ? '' : ' locked'}`} style={{ background: `linear-gradient(160deg, ${from}, ${to})` }}
      onPointerMove={card.earned ? tilt : undefined} onPointerLeave={(e) => { e.currentTarget.style.transform = '' }}>
      <div className="tcin">
        <span className="rare">{card.rarity}</span>
        <svg viewBox="0 0 120 112" width="100%" aria-hidden="true">{art}</svg>
        <b>{card.name}</b>
        <span className="how">{card.how}</span>
      </div>
      {!card.earned && <span className="lock">{card.need > 1 ? `${card.have} of ${card.need}` : 'Locked'}</span>}
      <i className="shine" />
    </div>
  )
}