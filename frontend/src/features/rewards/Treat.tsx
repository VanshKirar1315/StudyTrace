import { Owl } from '../trace/Owl'

export const MENU = ['Chai', 'Samosa', 'Momos', 'Maggi', 'Pizza', 'Ice cream', 'Sweets', 'Biryani']
const EMOJI: Record<string, string> = { Chai: '☕', Momos: '🥟', Maggi: '🍜', Pizza: '🍕', 'Ice cream': '🍦', Sweets: '🍨', Biryani: '🍛' }

/** Samosa has no emoji of its own, so it is drawn. */
export function Dish({ name, size = 28 }: { name: string; size?: number }) {
  if (name === 'Samosa') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <path d="M24 5L44 39q1 4-3 4H7q-4 0-3-4z" fill="#e8a44c" stroke="#b9712a" strokeWidth="2" strokeLinejoin="round" />
        <path d="M24 5L18 34l-12 8M18 34l24 7" fill="none" stroke="#b9712a" strokeWidth="2" strokeLinecap="round" />
      </svg>
    )
  }
  return <span aria-hidden="true" style={{ fontSize: size * 0.9, lineHeight: 1 }}>{EMOJI[name] ?? '🎁'}</span>
}

function Cup() {
  return (
    <svg width="150" height="150" viewBox="0 0 120 120" aria-hidden="true">
      <g className="steam" fill="none" stroke="var(--mute)" strokeWidth="4" strokeLinecap="round">
        <path d="M42 36q-8-9 0-18t0-16" /><path d="M58 36q-8-9 0-18t0-16" /><path d="M74 36q-8-9 0-18t0-16" />
      </g>
      <path d="M26 48h64v30a30 30 0 01-30 30h-4a30 30 0 01-30-30z" fill="#e8a44c" />
      <ellipse cx="58" cy="48" rx="32" ry="7" fill="#b5763a" />
      <path d="M90 58h6a13 13 0 010 26h-9" fill="none" stroke="#e8a44c" strokeWidth="7" />
      <path d="M18 112h82" stroke="#b9712a" strokeWidth="6" strokeLinecap="round" />
    </svg>
  )
}

export function WinnerPopup({ iWon, treat, partner, onClose }: { iWon: boolean; treat: string | null; partner: string; onClose: () => void }) {
  const title = iWon ? 'You won the week!' : `${partner} won the week`
  return (
    <div className="pop-back" role="dialog" aria-modal="true" aria-label={title} onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}>
      {iWon && <div className="confetti" aria-hidden="true">{Array.from({ length: 36 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 137) % 100}%`, animationDelay: `${(i % 9) * 0.25}s`, background: ['#5b93f3', '#2dd4a7', '#ffba94', '#ff9cc0', '#ffd43b'][i % 5] }} />
      ))}</div>}
      <div className="card pop flex flex-col items-center gap-3 text-center">
        {treat === 'Chai' ? <Cup /> : treat ? <span className="big"><Dish name={treat} size={110} /></span> : <Owl size={130} mood="happy" />}
        <h2 className="m-0 text-2xl">{title}</h2>
        <p className="m-0">
          {!treat ? 'No treat was agreed this time.' : iWon ? `${partner} owes you: ${treat}.` : `You owe ${partner}: ${treat}. Pay up happily!`}
        </p>
        <button className="btn btn-main" autoFocus onClick={onClose}>{iWon ? 'Yay!' : 'Fair enough'}</button>
      </div>
    </div>
  )
}