import { clock } from '../../lib/study'
import './stopwatch.css'

const angle = (value: number, full: number) => (value / full) * 360

/** A stopwatch face. The long hand goes round once a minute, the small dial once every 30 minutes. */
export function Stopwatch({ seconds, running }: { seconds: number; running: boolean }) {
  const whole = Math.floor(seconds)
  return (
    <div className={`sw${running ? ' on' : ''}`} role="timer" aria-label={clock(whole)}>
      <svg viewBox="0 0 240 262" aria-hidden="true">
        <rect className="sw-metal" x="106" y="2" width="28" height="14" rx="4" />
        <rect className="sw-metal" x="113" y="14" width="14" height="14" />
        <rect className="sw-metal" x="188" y="42" width="20" height="12" rx="4" transform="rotate(45 198 48)" />
        <circle className="sw-case" cx="120" cy="140" r="114" />
        <circle className="sw-face" cx="120" cy="140" r="104" />
        {Array.from({ length: 60 }, (_, i) => (
          <line key={i} className={i % 5 ? 'sw-tick' : 'sw-tick big'} x1="120" y1="41" x2="120" y2={i % 5 ? 47 : 53} transform={`rotate(${i * 6} 120 140)`} />
        ))}
        {[60, 15, 30, 45].map((n, i) => (
          <text key={n} className="sw-num" x={[120, 185, 120, 55][i]} y={[70, 144, 220, 144][i]}>{n}</text>
        ))}
        <circle className="sw-sub" cx="120" cy="100" r="20" />
        <line className="sw-minute" x1="120" y1="100" x2="120" y2="84" transform={`rotate(${angle((seconds / 60) % 30, 30)} 120 100)`} />
        <text className="sw-time" x="120" y="180">{clock(whole)}</text>
        <g transform={`rotate(${angle(seconds % 60, 60)} 120 140)`}>
          <line className="sw-hand" x1="120" y1="164" x2="120" y2="48" />
        </g>
        <circle className="sw-pin" cx="120" cy="140" r="6" />
      </svg>
    </div>
  )
}