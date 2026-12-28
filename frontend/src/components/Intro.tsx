
import { useEffect, useState } from 'react'
import './intro.css'

const introLines = [
  "Nobody locks in alone.",
  "Lock in. Your duo's watching.",
  "Show up. Someone's counting on you.",
  "Race each other. Win together."
]

/** The opening: two rings come together. Plays on every page load; a click or key skips it. */
export function Intro() {
  const [open, setOpen] = useState(true)

  const [introLine] = useState(
    () => introLines[Math.floor(Math.random() * introLines.length)]
  )

  useEffect(() => {
    if (!open) return

    const close = () => setOpen(false)
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = setTimeout(close, calm ? 1500 : 4200)

    addEventListener('keydown', close)
    addEventListener('pointerdown', close)

    return () => {
      clearTimeout(timer)
      removeEventListener('keydown', close)
      removeEventListener('pointerdown', close)
    }
  }, [open])

  if (!open) return null

  return (
    <div className="intro" role="status" aria-label="StudyTrace is opening">
      <svg viewBox="0 0 300 150" width="300" aria-hidden="true">
        <circle className="intro-spark" cx="150" cy="75" r="30" />
        <circle className="intro-ring left" cx="122" cy="75" r="48" />
        <circle className="intro-ring right" cx="178" cy="75" r="48" />
      </svg>

      <p className="intro-name">StudyTrace</p>
      <p className="intro-words">STUDY · COMPETE · GROW</p>
      <p className="intro-line">{introLine}</p>
    </div>
  )
}
