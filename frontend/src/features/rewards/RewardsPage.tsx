import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api, errorMessage } from '../../lib/api'
import { useCollabChange } from '../../lib/collab'
import { niceDate, useCards, useRace, type Race, type Racer } from '../../lib/rewards'
import { hm } from '../../lib/study'
import { useAuth } from '../auth/AuthContext'
import { CollectCard } from './Cards'
import { Dish, MENU, WinnerPopup } from './Treat'
import './rewards.css'

function Lane({ who, racer, colour }: { who: string; racer: Racer; colour: string }) {
  const share = racer.joined ? Math.min(100, Math.round((100 * racer.minutes!) / racer.target!)) : 0
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap justify-between gap-2">
        <b style={{ color: colour }}>{who}</b>
        <span className="muted">{racer.joined ? `${hm(racer.minutes!)} of ${hm(racer.target!)} · ${share}%` : 'Not joined yet'}</span>
      </div>
      <div className="lane" role="progressbar" aria-label={`${who}'s progress`} aria-valuenow={share} aria-valuemin={0} aria-valuemax={100}>
        <div style={{ width: `${share}%`, background: colour }} />
        <span style={{ left: `${share}%`, borderColor: colour }} />
      </div>
    </div>
  )
}

function Week({ race }: { race: Race }) {
  const [hours, setHours] = useState('10')
  const join = useCollabChange(() => api.post('/rewards/race', { minutes: Math.round(Number(hours) * 60) }))
  const name = race.partner.name
  function submit(e: FormEvent) {
    e.preventDefault()
    if (confirm(`Lock ${hours} hours for this week? It cannot be changed, and ${name} will see your progress on it.`)) join.mutate(undefined)
  }
  return (
    <section className="card peach flex flex-col gap-4">
      <div>
        <h2 className="m-0 text-lg">This week's race</h2>
        <p className="muted m-0">From {niceDate(race.week)}. Each lane is a share of your own target, so it stays fair. Only timer study after you join counts.</p>
      </div>
      <Lane who="You" racer={race.me} colour="var(--me)" />
      <Lane who={name} racer={race.partner} colour="var(--partner)" />
      {race.winner && <p className="m-0 font-medium">🏆 {race.winner === 'me' ? 'You crossed the line first.' : `${name} crossed the line first.`} {race.me.finished && race.partner.finished ? 'You both finished!' : 'Finish too and you both unlock Two Rings.'}</p>}
      {!race.me.joined && (
        <form className="flex flex-wrap items-end gap-2" onSubmit={submit}>
          <label className="flex flex-col gap-1 text-sm font-medium">My target this week (hours)
            <input className="input !w-32" type="number" min={1} max={100} step={0.5} required value={hours} onChange={(e) => setHours(e.target.value)} />
          </label>
          <button className="btn btn-main" disabled={join.isPending}>Join the race</button>
        </form>
      )}
      {(!race.me.joined || !race.partner.joined) && <p className="muted m-0">Someone can win only after you have both joined.</p>}
      {join.error && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(join.error)}</p>}
    </section>
  )
}

function Treats({ race }: { race: Race }) {
  const [custom, setCustom] = useState('')
  const propose = useCollabChange((treat: string) => api.put('/rewards/treat', { treat }))
  const agree = useCollabChange((treat: string) => api.post('/rewards/treat/agree', { treat }))
  const received = useCollabChange((week: string) => api.post(`/rewards/treat/received?week=${week}`))
  const remind = useCollabChange(() => api.post('/rewards/treat/remind'))
  const name = race.partner.name, now = race.treat
  const open = !race.winner && !now?.agreed
  const problem = propose.error || agree.error || received.error || remind.error
  return (
    <section className="card pink flex flex-col gap-3">
      <h2 className="m-0 text-lg">Winner's treat</h2>
      {now ? (
        <div className="flex flex-wrap items-center gap-3">
          <Dish name={now.treat} size={44} />
          <span><b>{now.treat}</b><br /><span className="muted">{now.agreed ? 'Agreed. It is on!' : now.mine ? `Waiting for ${name} to agree` : `${name} suggests this`}</span></span>
          {!now.agreed && !now.mine && !race.winner && <button className="btn btn-main" disabled={agree.isPending} onClick={() => agree.mutate(now.treat)}>Deal</button>}
        </div>
      ) : <p className="muted m-0">{race.winner ? 'No treat was set this week.' : 'What does the winner get? Pick one.'}</p>}
      {open && (
        <>
          <div className="menu">
            {MENU.map((dish) => (
              <button key={dish} className="btn" disabled={propose.isPending} aria-pressed={now?.treat === dish} onClick={() => propose.mutate(dish)}><Dish name={dish} />{dish}</button>
            ))}
          </div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (custom.trim()) propose.mutate(custom, { onSuccess: () => setCustom('') }) }}>
            <input className="input" aria-label="Your own treat" placeholder="Or name your own" maxLength={60} value={custom} onChange={(e) => setCustom(e.target.value)} />
            <button className="btn" disabled={propose.isPending || !custom.trim()}>Suggest</button>
          </form>
        </>
      )}
      {race.owed.length > 0 && <h3 className="m-0 mt-2 text-base">Treat tab</h3>}
      {race.owed.map((o) => (
        <div key={o.week} className="flex flex-wrap items-center gap-3 border-t border-(--line) pt-2">
          <Dish name={o.treat} />
          <span className="flex-1">{o.i_won ? `${name} owes you ${o.treat}` : `You owe ${name} ${o.treat}`}<br /><span className="muted">week of {niceDate(o.week)}</span></span>
          {o.received ? <span className="muted">Received ✓</span> : o.i_won ? (
            <>
              <button className="btn" disabled={remind.isPending || remind.isSuccess} onClick={() => remind.mutate(undefined)}>{remind.isSuccess ? 'Reminded' : 'Remind'}</button>
              <button className="btn btn-main" disabled={received.isPending} onClick={() => received.mutate(o.week)}>Mark as received</button>
            </>
          ) : <span className="muted">Waiting to be served</span>}
        </div>
      ))}
      {problem && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(problem)}</p>}
    </section>
  )
}

/** Shown once for each result, on this device. */
function Celebrate({ race }: { race: Race }) {
  const { user } = useAuth()
  const latest = race.owed.find((o) => !o.received)
  const result = race.winner
    ? { week: race.week, iWon: race.winner === 'me', treat: race.treat?.agreed ? race.treat.treat : null }
    : latest ? { week: latest.week, iWon: latest.i_won, treat: latest.treat } : null
  const key = result ? `st:win:${user!.id}:${result.week}` : ''
  const [closed, setClosed] = useState('')
  let seen = false
  try { seen = !!key && localStorage.getItem(key) === '1' } catch { /* storage blocked */ }
  if (!result || seen || closed === key) return null
  return <WinnerPopup {...result} partner={race.partner.name} onClose={() => {
    try { localStorage.setItem(key, '1') } catch { /* storage blocked */ }
    setClosed(key)
  }} />
}

export function RacePanel() {
  const race = useRace()
  if (race.data) return <div className="rw-split"><Week race={race.data} /><Treats race={race.data} /></div>
  if (race.isPending) return <p role="status">Loading…</p>
  return (
    <section className="card peach flex flex-col items-start gap-3">
      <p className="m-0">{errorMessage(race.error)}</p>
      <p className="muted m-0">The race and treats need a study partner. Goals and cards work on your own.</p>
      <Link className="btn" to="/workspace">Open Shared Workspace</Link>
    </section>
  )
}

/** The winner pop-up, whichever tab is open. */
export function WinnerNews() {
  const race = useRace()
  return race.data ? <Celebrate race={race.data} /> : null
}

export function CardsPanel() {
  const cards = useCards()
  const earned = cards.data?.filter((c) => c.earned).length ?? 0
  return (
    <section className="card lav flex flex-col gap-3">
      <h2 className="m-0 text-lg">Your collection{cards.data && `: ${earned} of ${cards.data.length}`}</h2>
      {cards.error && <p role="alert" className="m-0 text-(--danger)">{errorMessage(cards.error)}</p>}
      <div className="shelf">{cards.data?.map((card) => <CollectCard key={card.key} card={card} />)}</div>
    </section>
  )
}