import { useMutation } from '@tanstack/react-query'
import { Mic, Square, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { todayIn, useChange, type Subject, type Task } from '../../lib/study'
import { useAuth } from '../auth/AuthContext'
import { SpeechMaker, type Recognition } from '../trace/speech'
import { FocusRun } from './FocusRun'
import { loadRun, storeRun, type Run, type Step } from './queue'

interface Item { title: string; minutes: number }
const MIC_OK = 'st:mic-explained'

/** Speak or type the day; it sits at the top of My Tasks. */
export function VoicePlanner() {
  const { user } = useAuth()
  const today = todayIn(user!.timezone)
  const [text, setText] = useState('')
  const [items, setItems] = useState<Item[]>([])
  const [note, setNote] = useState('')
  const [lang, setLang] = useState('en-IN')
  const [listening, setListening] = useState(false)
  const [run, setRun] = useState<Run | null>(() => loadRun(user!.id, today))
  const recognition = useRef<Recognition | null>(null)
  const explained = useRef(false)
  useEffect(() => () => recognition.current?.abort(), [])

  const keep = (next: Run | null) => { setRun(next); storeRun(user!.id, next) }

  const read = useMutation({
    mutationFn: async (sentence: string) =>
      (await api.post<{ items: Item[]; note: string }>('/planner/parse', {
        text: sentence.slice(0, 500), current: items.filter((i) => i.title.trim() && i.minutes >= 5),
      })).data,
    onSuccess: (reply) => {
      // Nothing understood must not wipe a plan already on screen.
      if (reply.items.length || /^Removed/.test(reply.note)) setItems(reply.items)
      setNote(reply.note)
    },
  })

  function listen() {
    if (!SpeechMaker) { setNote('This browser cannot turn speech into text. Use Chrome or Edge, or type below.'); return }
    if (recognition.current) { recognition.current.abort(); return }
    let seen = explained.current
    try { seen ||= localStorage.getItem(MIC_OK) === '1'; localStorage.setItem(MIC_OK, '1') } catch { /* explain once per visit */ }
    explained.current = true
    if (!seen) {
      setNote('Your browser turns speech into text and may send the audio to its maker (for example Google or Microsoft). Tap the mic again to continue.')
      return
    }
    setNote('')
    const ear = new SpeechMaker()
    ear.lang = lang
    ear.interimResults = false
    ear.onresult = (e) => {
      const heard = e.results[0]?.[0]?.transcript
      if (heard) { setText(heard); read.mutate(heard) }
    }
    ear.onerror = (e) => {
      if (e.error !== 'aborted') setNote(e.error === 'not-allowed' ? 'Microphone access is blocked for this site.' : 'I could not hear that. Try again or type.')
    }
    ear.onend = () => { recognition.current = null; setListening(false) }
    recognition.current = ear
    ear.start()
    setListening(true)
  }

  const save = useChange(async () => {
    const subjects = (await api.get<Subject[]>('/subjects')).data
    const tasks = (await api.get<Task[]>('/tasks')).data
    const at = new Date()
    let minute = at.getHours() * 60 + at.getMinutes()
    const time = (m: number) => (m < 1440 ? `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` : null)
    const steps: Step[] = []
    for (const item of items) {
      const title = item.title.trim()
      let subject = subjects.find((s) => s.name.toLowerCase() === title.toLowerCase())
      if (!subject) {
        subject = (await api.post<Subject>('/subjects', { name: title })).data
        subjects.push(subject)
      }
      // Saving again after a hiccup must not make the same task twice.
      let task = tasks.find((t) => t.planned_date === today && t.subject_id === subject.id && t.title === title
        && t.estimated_minutes === item.minutes && !['completed', 'cancelled'].includes(t.status)
        && !steps.some((s) => s.taskId === t.id))
      task ??= (await api.post<Task>('/tasks', {
        title, subject_id: subject.id, planned_date: today, estimated_minutes: item.minutes, start_time: time(minute),
      })).data
      steps.push({ taskId: task.id, subjectId: subject.id, title, minutes: item.minutes, done: false })
      minute += item.minutes + 5
    }
    keep({ date: today, steps })
    setItems([]); setText(''); setNote('Saved to My Tasks.')
    const active = (await api.get('/sessions/active')).data
    if (!active) await api.post('/sessions/start', { subject_id: steps[0].subjectId, task_id: steps[0].taskId, topic: '' })
  })

  const edit = (index: number, change: Partial<Item>) => setItems(items.map((item, i) => (i === index ? { ...item, ...change } : item)))
  const valid = items.length > 0 && items.every((i) => i.title.trim() && i.minutes >= 5 && i.minutes <= 480)
  const total = items.reduce((sum, i) => sum + (i.minutes || 0), 0)

  return (
    <>
      <section className="card peach flex flex-col gap-3">
        <h2 className="m-0 text-lg">What are you studying today?</h2>
        <form className="flex flex-wrap items-center gap-3" onSubmit={(e) => { e.preventDefault(); if (text.trim()) read.mutate(text) }}>
          <button type="button" className={`btn btn-main vp-mic${listening ? ' on' : ''}`} aria-label={listening ? 'Stop listening' : 'Speak your plan'} onClick={listen}>
            {listening ? <Square size={24} /> : <Mic size={28} />}
          </button>
          <input className="input !w-auto min-w-48 flex-1" aria-label="Type or speak your plan" maxLength={500} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={listening ? 'Listening…' : 'Say or type: 1 ghanta probability, phir 45 minute DSA'} />
          <select className="input !w-auto" aria-label="Speech language" value={lang} onChange={(e) => setLang(e.target.value)}>
            <option value="en-IN">English / Hinglish</option>
            <option value="hi-IN">हिन्दी</option>
          </select>
          <button className="btn" disabled={read.isPending || !text.trim()}>Make plan</button>
        </form>
        {note && <p className="muted m-0" role="status">{note}</p>}
        {read.error && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(read.error)}</p>}
        {items.length > 0 && (
          <div className="flex flex-col gap-3">
            <b>Your plan · {total} min</b>
            {items.map((item, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-full border-2 border-(--me) text-sm">{i + 1}</span>
                <input className="input !w-auto min-w-0 flex-1" aria-label={`Subject ${i + 1}`} maxLength={60} value={item.title} onChange={(e) => edit(i, { title: e.target.value })} />
                <input className="input !w-24" aria-label={`Minutes for ${item.title}`} type="number" min={5} max={480} value={item.minutes || ''} onChange={(e) => edit(i, { minutes: Math.round(Number(e.target.value)) })} />
                <span className="muted">min</span>
                <button type="button" className="btn !px-3" aria-label={`Remove ${item.title}`} onClick={() => setItems(items.filter((_, j) => j !== i))}><X size={16} /></button>
              </div>
            ))}
            <p className="muted m-0">To change it by voice, say “DSA ko 30 minute karo” or “DBMS hata do”.{run && ' Saving replaces the plan you are running.'}</p>
            <button className="btn btn-main self-start" disabled={!valid || save.isPending} onClick={() => save.mutate(undefined)}>{save.isPending ? 'Saving…' : 'Save and start'}</button>
            {!valid && <p className="muted m-0">Each line needs a subject and 5 to 480 minutes.</p>}
          </div>
        )}
        {save.error && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(save.error)}</p>}
      </section>
      {run && <FocusRun run={run} onChange={keep} />}
    </>
  )
}