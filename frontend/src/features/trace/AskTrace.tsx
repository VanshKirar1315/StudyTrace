import { useQueryClient } from '@tanstack/react-query'
import { ArrowUp, Mic, RotateCcw, Square, Volume2, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router'
import { api, errorMessage } from '../../lib/api'
import { Owl, type Mood } from './Owl'
import { SpeechMaker, type Recognition } from './speech'
import './trace.css'

type Role = 'ml' | 'da' | 'sde'
interface Reply {
  text: string; role: Role | null; source?: string; step?: string; quiz?: boolean
  roles?: { key: Role; name: string }[]; ask?: string
  tasks?: { title: string; minutes: number }[]
}
interface Question { step: string; question: number; text: string; options: string[] }
type Item =
  | { id: number; from: 'me'; text: string }
  | { id: number; from: 'bot'; reply: Reply }
  | { id: number; from: 'quiz'; q: Question; done?: string }

const popular = ['Where do I start with ML?', 'How do I become a data analyst?', 'DSA or projects first for SDE?', 'What should I study this week?']
const MIC_OK = 'st:mic-explained'

export function AskTrace() {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Item[]>([])
  const [text, setText] = useState('')
  const [role, setRole] = useState<Role | null>(null)
  const [mood, setMood] = useState<Mood>('idle')
  const [lang, setLang] = useState('en-IN')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const next = useRef(0)
  const explained = useRef(false)
  const listening = useRef<Recognition | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const queries = useQueryClient()
  const { pathname } = useLocation()

  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [items, note])
  useEffect(() => () => listening.current?.abort(), [])
  useEffect(() => {
    if (mood !== 'happy') return
    const timer = setTimeout(() => setMood('idle'), 1600)
    return () => clearTimeout(timer)
  }, [mood])

  // The chat page has its own message box in this corner.
  if (pathname === '/chat') return null

  const add = (item: Omit<Extract<Item, { from: 'me' }>, 'id'> | Omit<Extract<Item, { from: 'bot' }>, 'id'> | Omit<Extract<Item, { from: 'quiz' }>, 'id'>) =>
    setItems((list) => [...list, { ...item, id: next.current++ } as Item])
  const say = (textToShow: string) => add({ from: 'bot', reply: { text: textToShow, role } })

  const run = async (work: () => Promise<Mood | void>) => {
    setBusy(true)
    setNote('')
    setMood('thinking')
    try {
      setMood((await work()) ?? 'idle')
    } catch (problem) {
      setMood('idle')
      setNote(errorMessage(problem))
    } finally {
      setBusy(false)
    }
  }

  const ask = (question: string, chosen: Role | null = role, echo = true) => {
    const clean = question.trim().slice(0, 300)
    if (!clean || busy) return
    if (echo) add({ from: 'me', text: clean })
    setText('')
    void run(async () => {
      const reply = (await api.post<Reply>('/guide/ask', { text: clean, role: chosen })).data
      if (reply.role) setRole(reply.role)
      add({ from: 'bot', reply })
    })
  }

  const check = (step: string) => void run(async () => {
    add({ from: 'quiz', q: (await api.get<Question>('/guide/check', { params: { step } })).data })
  })

  const answer = (item: Extract<Item, { from: 'quiz' }>, choice: number) => void run(async () => {
    const result = (await api.post<{ correct: boolean; right: string; percent: number; mastered: boolean }>(
      '/guide/answer', { step: item.q.step, question: item.q.question, choice })).data
    const verdict = result.correct ? 'Correct.' : `Not quite. The answer is: ${result.right}`
    const level = result.mastered ? ' This step looks mastered.' : ` Estimated mastery: ${result.percent}%.`
    setItems((list) => list.map((i) => (i.id === item.id ? { ...item, done: verdict + level } : i)))
    return result.correct ? 'happy' : 'idle'
  })

  const addTasks = (step: string) => void run(async () => {
    const { added } = (await api.post<{ added: number }>('/guide/tasks', { step })).data
    say(added ? `Added ${added} to My Tasks.` : 'Those are already in My Tasks.')
    await Promise.all(['tasks', 'summary'].map((key) => queries.invalidateQueries({ queryKey: [key] })))
    return 'happy'
  })

  const stop = () => { listening.current?.abort(); listening.current = null; setMood('idle') }

  const listen = () => {
    if (!SpeechMaker) { setNote('This browser cannot turn speech into text. Use Chrome or Edge, or type.'); return }
    if (listening.current) { stop(); return }
    if (!explained.current) {
      explained.current = true
      try {
        if (localStorage.getItem(MIC_OK) !== '1') {
          localStorage.setItem(MIC_OK, '1')
          setNote('Your browser turns speech into text and may send the audio to its maker (for example Google or Microsoft). Tap the mic again to continue.')
          return
        }
      } catch { /* storage blocked: explain once per visit */
        setNote('Your browser may send the audio to its maker. Tap the mic again to continue.')
        return
      }
    }
    setNote('')
    const recognition = new SpeechMaker()
    recognition.lang = lang
    recognition.interimResults = false
    recognition.onresult = (e) => { const heard = e.results[0]?.[0]?.transcript; if (heard) ask(heard) }
    recognition.onerror = (e) => {
      if (e.error !== 'aborted') setNote(e.error === 'not-allowed' ? 'Microphone access is blocked for this site.' : 'I could not hear that. Try again or type.')
    }
    recognition.onend = () => { listening.current = null; setMood((m) => (m === 'listening' ? 'idle' : m)) }
    listening.current = recognition
    recognition.start()
    setMood('listening')
  }

  const readAloud = (textToRead: string) => {
    speechSynthesis.cancel()
    const voice = new SpeechSynthesisUtterance(textToRead.replaceAll('→', ', then '))
    voice.lang = lang
    speechSynthesis.speak(voice)
  }

  const reset = () => { stop(); speechSynthesis.cancel(); setItems([]); setRole(null); setNote(''); setText('') }
  const close = () => { stop(); speechSynthesis.cancel(); setOpen(false) }
  const submit = (e: FormEvent) => { e.preventDefault(); ask(text) }

  return (
    <>
      {open && (
        <section className="tr-panel" aria-label="Ask Trace" onKeyDown={(e) => e.key === 'Escape' && close()}>
          <div className="tr-head">
            <Owl size={48} mood={mood} />
            <div className="flex-1"><h2 className="m-0 text-base">Ask Trace</h2><span className="muted">Your study guide</span></div>
            <button className="btn" aria-label="Start over" onClick={reset}><RotateCcw size={16} /></button>
            <button className="btn" aria-label="Close" onClick={close}><X size={16} /></button>
          </div>
          <div className="tr-body" aria-live="polite">
            {!items.length && (
              <>
                <div className="flex flex-col items-center gap-2 text-center">
                  <Owl size={88} mood={mood} />
                  <h2 className="m-0 text-2xl">Hi, I'm Trace!</h2>
                  <span className="muted">Not sure where to start? Ask me about roles, roadmaps or what to study next.</span>
                </div>
                <span className="muted">POPULAR QUESTIONS</span>
                {popular.map((q) => <button key={q} className="btn text-left" disabled={busy} onClick={() => ask(q)}>{q}</button>)}
              </>
            )}
            {items.map((item) => item.from === 'me' ? <div key={item.id} className="tr-me">{item.text}</div>
              : item.from === 'quiz' ? (
                <div key={item.id} className="tr-bot">
                  <strong>{item.q.text}</strong>
                  {item.done
                    ? <><span>{item.done}</span>{item === items[items.length - 1] && <button className="btn" disabled={busy} onClick={() => check(item.q.step)}>Next question</button>}</>
                    : item.q.options.map((o, i) => <button key={o} className="btn text-left" disabled={busy} onClick={() => answer(item, i)}>{o}</button>)}
                </div>
              ) : (
                <div key={item.id} className="tr-bot">
                  <span>{item.reply.text}</span>
                  {item.reply.tasks && <ol className="m-0 pl-5">{item.reply.tasks.map((t) => <li key={t.title}>{t.title} ({t.minutes} min)</li>)}</ol>}
                  <div className="flex flex-wrap gap-2">
                    {item.reply.roles?.map((r) => <button key={r.key} className="btn" disabled={busy}
                      onClick={() => { setRole(r.key); add({ from: 'me', text: r.name }); ask(item.reply.ask!, r.key, false) }}>{r.name}</button>)}
                    {item.reply.tasks && <button className="btn btn-main" disabled={busy} onClick={() => addTasks(item.reply.step!)}>Add to My Tasks</button>}
                    {item.reply.quiz && <button className="btn" disabled={busy} onClick={() => check(item.reply.step!)}>Check my level</button>}
                    {'speechSynthesis' in window && <button className="btn" aria-label="Read aloud" onClick={() => readAloud(item.reply.text)}><Volume2 size={16} /></button>}
                  </div>
                  {item.reply.source && <span className="muted">From: {item.reply.source}</span>}
                </div>
              ))}
            {note && <p role="alert" className="muted m-0">{note}</p>}
            <div ref={end} />
          </div>
          <div className="tr-foot">
            <form className="flex gap-2" onSubmit={submit}>
              <button type="button" className="btn" aria-label={mood === 'listening' ? 'Stop listening' : 'Speak'} onClick={listen}>
                {mood === 'listening' ? <Square size={16} /> : <Mic size={16} />}
              </button>
              <input className="tr-input" aria-label="Your question" placeholder="Ask Trace anything..." maxLength={300} value={text} onChange={(e) => setText(e.target.value)} />
              <button className="btn btn-main" aria-label="Send" disabled={busy || !text.trim()}><ArrowUp size={16} /></button>
            </form>
            <div className="muted flex items-center justify-between gap-2">
              <span>Trace answers from the built-in paths and can be wrong.</span>
              <select className="tr-input !flex-none" aria-label="Speech language" value={lang} onChange={(e) => setLang(e.target.value)}>
                <option value="en-IN">Hinglish</option><option value="hi-IN">Hindi</option>
              </select>
            </div>
          </div>
        </section>
      )}
      <div className="tr-launch">
        {!open && pathname === '/dashboard' && <div className="tr-tag" aria-hidden="true">NEED HELP?<b>ASK TRACE</b></div>}
        <button className="tr-face" aria-label={open ? 'Close Ask Trace' : 'Open Ask Trace'} aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
          <Owl size={64} />
        </button>
      </div>
    </>
  )
}