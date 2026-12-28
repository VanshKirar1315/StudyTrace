import { useEffect, useRef, useState } from 'react'

/** Records one voice message at a time. Leaving the page throws the recording away. */
export function useRecorder(onDone: (file: File) => void) {
  const [seconds, setSeconds] = useState<number | null>(null)
  const [error, setError] = useState('')
  const recorder = useRef<MediaRecorder | null>(null)
  const keep = useRef(false)
  const starting = useRef(false)
  const gone = useRef(false)
  const recording = seconds !== null

  useEffect(() => {
    gone.current = false
    return () => { gone.current = true; keep.current = false; recorder.current?.state === 'recording' && recorder.current.stop() }
  }, [])
  useEffect(() => {
    if (!recording) return
    const tick = setInterval(() => setSeconds((s) => (s === null ? s : s + 1)), 1000)
    return () => clearInterval(tick)
  }, [recording])
  // Five minutes is plenty, and keeps the file well under the limit.
  useEffect(() => { if (seconds !== null && seconds >= 300) stop(true) }, [seconds])

  async function start() {
    if (starting.current || recording) return
    starting.current = true
    setError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (gone.current) return stream.getTracks().forEach((t) => t.stop())
      const type = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4'
      const next = new MediaRecorder(stream, { mimeType: type })
      const parts: Blob[] = []
      next.ondataavailable = (e) => parts.push(e.data)
      next.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        if (keep.current) onDone(new File(parts, `voice-${Date.now()}.${type === 'audio/webm' ? 'webm' : 'm4a'}`, { type }))
      }
      recorder.current = next
      next.start()
      setSeconds(0)
    } catch {
      setError('The microphone is blocked or missing. Allow it from the address bar and try again.')
    } finally {
      starting.current = false
    }
  }

  function stop(send: boolean) {
    keep.current = send
    if (recorder.current?.state === 'recording') recorder.current.stop()
    setSeconds(null)
  }

  return { seconds, error, start, stop }
}