import { BookOpen, Check, Gem, Lock, Shield, Sprout, Star, Target } from 'lucide-react'
import { Link } from 'react-router'
import { errorMessage } from '../../lib/api'
import { niceDate, useJourney, type Journey } from '../../lib/rewards'
import { KnowCards } from './KnowCards'
import './journey.css'

const LOOK = [
  { icon: Sprout, colour: '#2a9d77' }, { icon: BookOpen, colour: '#3f7de0' }, { icon: Target, colour: '#8a6fe8' },
  { icon: Shield, colour: '#d97b45' }, { icon: Star, colour: '#d4558a' }, { icon: Gem, colour: '#b98a00' },
]

function saveCard(j: Journey) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1080
  const ink = canvas.getContext('2d')
  if (!ink) return
  const back = ink.createLinearGradient(0, 0, 1080, 1080)
  back.addColorStop(0, '#2b2250'); back.addColorStop(1, '#14332c')
  ink.fillStyle = back
  ink.fillRect(0, 0, 1080, 1080)
  ink.lineWidth = 26
  for (const [x, colour] of [[475, '#5b93f3'], [605, '#2dd4a7']] as const) {
    ink.strokeStyle = colour
    ink.beginPath(); ink.arc(x, 210, 100, 0, Math.PI * 2); ink.stroke()
  }
  ink.textAlign = 'center'
  const line = (text: string, y: number, size: number, colour = '#ffffff') => {
    ink.fillStyle = colour
    ink.font = `700 ${size}px "Space Grotesk", Inter, system-ui, sans-serif`
    ink.fillText(text, 540, y, 960)
  }
  line(`${j.names[0]} & ${j.names[1]}`, 440, 64)
  line(j.levels[j.level].name, 570, 84, '#ffd43b')
  line(`Day ${j.days} together`, 690, 56)
  if (j.sharing) line(`${j.weeks} weeks studied together · ${Math.floor(j.minutes! / 60)} hours`, 770, 40, '#c9c3dd')
  line(`since ${niceDate(j.since)}`, 850, 36, '#c9c3dd')
  line('StudyTrace', 1000, 40, '#7fe3bd')
  canvas.toBlob((blob) => {
    if (!blob) return
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'our-studytrace-journey.png'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  })
}

function Bar({ label, have, need }: { label: string; have: number; need: number }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between gap-2"><span>{label}</span><span className="muted">{Math.min(have, need)} of {need}</span></div>
      <progress className="jr-bar" value={Math.min(have, need)} max={need} aria-label={label} />
    </div>
  )
}

export function JourneyPage() {
  const query = useJourney()
  const j = query.data
  if (!j) {
    return (
      <section className="card lav flex flex-col items-start gap-3">
        <h1 className="m-0 text-3xl">Our journey</h1>
        {query.isPending ? <p role="status">Loading…</p> : (
          <>
            <p className="m-0">{errorMessage(query.error)}</p>
            <p className="muted m-0">Your journey starts the day you connect with a study partner.</p>
            <Link className="btn" to="/workspace">Open Shared Workspace</Link>
          </>
        )}
      </section>
    )
  }
  const next = j.levels[j.level + 1]
  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="m-0 text-3xl">Our journey</h1>
        <p className="muted m-0">{j.names[0]} and {j.names[1]}, connected since {niceDate(j.since)}</p>
      </header>
      <section className="card peach flex flex-wrap items-center gap-8">
        <div><p className="display m-0 text-4xl">Day {j.days}</p><p className="muted m-0">together on StudyTrace</p></div>
        {j.sharing && <>
          <div><p className="display m-0 text-4xl">{j.weeks}</p><p className="muted m-0">weeks you both studied</p></div>
          <div><p className="display m-0 text-4xl">{Math.floor(j.minutes! / 60)} h</p><p className="muted m-0">studied between you</p></div>
        </>}
        <button className="btn ml-auto" onClick={() => saveCard(j)}>Save as a card</button>
      </section>
      {!j.sharing && (
        <p className="card sky m-0">Levels need study weeks, and those are only counted when you have <b>both</b> turned on study time sharing. <Link to="/workspace">Turn it on in Shared Workspace</Link>.</p>
      )}
      <KnowCards />
      <section className="card lav flex flex-col gap-3">
        <h2 className="m-0 text-lg">The path</h2>
        <ol className="jr-path">
          {j.levels.map((level, i) => {
            const { icon: Icon, colour } = LOOK[i]
            const done = i <= j.level
            return (
              <li key={level.name} className={done ? 'done' : ''} aria-current={i === j.level ? 'step' : undefined}>
                <span className="jr-node" style={done ? { borderColor: colour, color: colour, boxShadow: i === j.level ? `0 0 22px ${colour}` : undefined } : undefined}><Icon size={38} /></span>
                <b style={done ? { color: colour } : undefined}>{level.name}</b>
                <span className="muted">{i === 0 ? 'Day 1' : `${level.days} days, ${level.weeks} ${level.weeks === 1 ? 'week' : 'weeks'} together`}</span>
                <span className="jr-chip">{done ? <Check size={12} /> : <Lock size={12} />}{i === j.level ? 'You are here' : done ? 'Unlocked' : 'Locked'}</span>
              </li>
            )
          })}
        </ol>
      </section>
      <div className="jr-split">
        <section className="card mint flex flex-col gap-2">
          <h2 className="m-0 text-lg">Moments</h2>
          {j.moments.map((m) => (
            <div key={m.date + m.text} className="flex gap-4 border-t border-(--line) pt-2">
              <span className="muted w-28 shrink-0">{niceDate(m.date)}</span><span>{m.text}</span>
            </div>
          ))}
        </section>
        <section className="card peach flex flex-col gap-3">
          <h2 className="m-0 text-lg">{next ? `Next: ${next.name}` : 'You have reached the top'}</h2>
          {next && <Bar label="Days together" have={j.days} need={next.days} />}
          {next && j.sharing && <Bar label="Weeks you both studied" have={j.weeks!} need={next.weeks} />}
          <p className="muted m-0">A week counts when you each study at least 10 minutes on the timer. A break never takes a level away.</p>
        </section>
      </div>
    </div>
  )
}