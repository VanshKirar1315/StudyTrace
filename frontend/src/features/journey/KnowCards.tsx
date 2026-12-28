import { useQuery } from '@tanstack/react-query'
import { Shuffle } from 'lucide-react'
import { useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { useCollabChange } from '../../lib/collab'

interface Question {
  key: string; group: string; emoji: string; text: string; choices: string[]
  mine: string | null; theirs: string | null; partner_answered: boolean
}
interface Deck { partner: string; questions: Question[] }

const GROUPS = ['All', 'Foodie', 'Daily life', 'Vibes', 'Hobbies', 'Study']
const same = (q: Question) => !!q.mine && q.mine.toLowerCase() === q.theirs?.toLowerCase()

/** One card at a time. Answer to unlock what your partner picked. Skipping is always fine. */
export function KnowCards() {
  const deck = useQuery({ queryKey: ['know'], retry: false, queryFn: async () => (await api.get<Deck>('/know')).data })
  const [group, setGroup] = useState('All')
  const [current, setCurrent] = useState('')
  const [own, setOwn] = useState('')
  const answer = useCollabChange(async (v: { key: string; answer: string }) => {
    await api.put(`/know/${v.key}`, { answer: v.answer })
    await deck.refetch()
  })
  const forget = useCollabChange(async (key: string) => { await api.delete(`/know/${key}`); await deck.refetch() })
  if (!deck.data) return deck.error ? <p role="alert" className="card pink m-0">{errorMessage(deck.error)}</p> : null

  const { partner, questions } = deck.data
  const pool = questions.filter((q) => group === 'All' || q.group === group)
  // Cards your partner already answered come first: they are waiting to be revealed.
  const fresh = pool.filter((q) => !q.mine).sort((a, b) => Number(b.partner_answered) - Number(a.partner_answered))
  const card = pool.find((q) => q.key === current) ?? fresh[0]
  const answered = questions.filter((q) => q.mine)
  const both = answered.filter((q) => q.theirs)
  const waiting = questions.filter((q) => !q.mine && q.partner_answered).length

  function next() {
    const list = fresh.filter((q) => q.key !== card?.key)
    const at = card ? fresh.findIndex((q) => q.key === card.key) : -1
    setCurrent((fresh.slice(at + 1).find((q) => q.key !== card?.key) ?? list[0])?.key ?? '')
    setOwn('')
  }
  const pick = (value: string) => { if (card) { setCurrent(card.key); answer.mutate({ key: card.key, answer: value }) } }

  return (
    <section className="card pink flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-lg">Know me, know you 👀</h2>
        <span className="muted">{both.length ? `Same pick on ${both.filter(same).length} of ${both.length}` : 'Optional. Skip anything you like.'}</span>
      </div>
      {waiting > 0 && <p className="m-0 font-medium">🤫 {partner} has {waiting} secret {waiting === 1 ? 'answer' : 'answers'} for you. Answer to unlock.</p>}
      <div className="flex flex-wrap gap-2">
        {GROUPS.map((g) => <button key={g} className={`btn ${group === g ? 'btn-main' : ''}`} aria-pressed={group === g} onClick={() => { setGroup(g); setCurrent('') }}>{g}</button>)}
      </div>

      {card ? (
        <div key={card.key} className="kn-card">
          <span className="kn-emoji" aria-hidden="true">{card.emoji}</span>
          <p className="display m-0 text-2xl">{card.text}</p>
          {card.mine ? (
            <>
              <div className="kn-reveal">
                <div><span className="muted">You</span><b>{card.mine}</b></div>
                <div><span className="muted">{partner}</span><b>{card.theirs ?? 'not yet ⏳'}</b></div>
              </div>
              {card.theirs && <p className="m-0 font-medium" role="status">{same(card) ? 'Same pinch! 🤝' : 'Different picks. Something to talk about 💬'}</p>}
              <div className="flex flex-wrap justify-center gap-2">
                <button className="btn btn-main" onClick={next}>Next card</button>
                <button className="btn" disabled={forget.isPending} onClick={() => forget.mutate(card.key)}>Change my answer</button>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap justify-center gap-2">
                {card.choices.map((c) => <button key={c} className="kn-pick" disabled={answer.isPending} onClick={() => pick(c)}>{c}</button>)}
              </div>
              <form className="flex w-full max-w-sm gap-2" onSubmit={(e) => { e.preventDefault(); if (own.trim()) pick(own) }}>
                <input className="input" aria-label="Your own answer" placeholder="or say it your way" maxLength={80} value={own} onChange={(e) => setOwn(e.target.value)} />
                {own.trim() && <button className="btn" disabled={answer.isPending}>Send</button>}
              </form>
              <button className="btn" onClick={next}><Shuffle size={16} /> Skip</button>
            </>
          )}
        </div>
      ) : <p className="m-0 text-center">You have seen every card here 🎉</p>}
      {(answer.error || forget.error) && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(answer.error || forget.error)}</p>}

      {answered.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Cards you answered">
          {answered.map((q) => (
            <button key={q.key} className={`kn-memory${same(q) ? ' match' : ''}`} onClick={() => { setGroup('All'); setCurrent(q.key) }} aria-label={q.text}>
              <span aria-hidden="true">{q.emoji}</span> {q.theirs ? (same(q) ? q.mine : `${q.mine} / ${q.theirs}`) : q.mine}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}