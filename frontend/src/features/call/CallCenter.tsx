import { Mic, MicOff, MonitorUp, Phone, PhoneOff, Video, VideoOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { firstName, useWorkspace } from '../../lib/collab'
import { useCall } from './useCall'
import './call.css'

function Screen({ stream, className, muted }: { stream: MediaStream | null; className: string; muted?: boolean }) {
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    if (video.current) video.current.srcObject = stream
  }, [stream])
  return <video ref={video} className={className} autoPlay playsInline muted={muted} />
}

/** A soft double beep while ringing. Browsers may keep it silent until you have clicked on the page. */
function useRingtone(on: boolean) {
  useEffect(() => {
    if (!on) return
    const audio = new AudioContext()
    const beep = () => [0, 0.3].forEach((at) => {
      const tone = audio.createOscillator()
      const volume = audio.createGain()
      tone.frequency.value = 660
      volume.gain.value = 0.05
      tone.connect(volume).connect(audio.destination)
      tone.start(audio.currentTime + at)
      tone.stop(audio.currentTime + at + 0.2)
    })
    beep()
    const again = setInterval(beep, 2000)
    return () => { clearInterval(again); audio.close() }
  }, [on])
}

function useClock(running: boolean) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    if (!running) return
    const began = Date.now()
    setSeconds(0)
    const tick = setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 500)
    return () => clearInterval(tick)
  }, [running])
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

export function CallCenter() {
  const { call, notice, clearNotice, local, remote, start, accept, hangUp, toggleMute, toggleCamera, toggleShare } = useCall()
  const partner = useWorkspace().data?.partner
  const name = partner ? firstName(partner.name) : 'Your partner'
  const time = useClock(call.phase === 'live')
  useRingtone(call.phase === 'ringing')

  useEffect(() => {
    const ask = (event: Event) => start((event as CustomEvent<{ video: boolean }>).detail.video)
    window.addEventListener('st:call', ask)
    return () => window.removeEventListener('st:call', ask)
  }, [start])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(clearNotice, 6000)
    return () => clearTimeout(timer)
  }, [notice, clearNotice])

  if (call.phase === 'idle') return notice ? <div className="call-notice" role="status">{notice}</div> : null

  const kind = call.video ? 'Video call' : 'Voice call'
  const status = { calling: 'Calling…', ringing: `Incoming ${kind.toLowerCase()}`, connecting: 'Connecting…', live: `${kind} · ${time}` }[call.phase]
  const showingVideo = call.video && call.phase === 'live'
  const canShare = !!navigator.mediaDevices?.getDisplayMedia

  return (
    <div className="call" role="dialog" aria-modal="true" aria-label={`${kind} with ${name}`}>
      <div className="call-top">
        <b className="display text-lg">{name}</b>
        <span role="status">{status}</span>
      </div>
      {/* Always present, because it also plays the other person's voice. */}
      <Screen stream={remote} className={showingVideo ? 'call-remote' : 'sr-only'} />
      {!showingVideo && <span className="call-face" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>}
      {call.video && local && !call.cameraOff && <Screen stream={local} muted className={`call-self ${call.sharing ? '' : 'mirror'}`} />}
      <div className="call-controls">
        {call.phase === 'ringing' ? (
          <>
            <button className="call-btn end" aria-label="Decline" onClick={() => hangUp('decline')}><PhoneOff /></button>
            <button className="call-btn answer" aria-label="Accept" onClick={accept}>{call.video ? <Video /> : <Phone />}</button>
          </>
        ) : (
          <>
            <button className={`call-btn ${call.muted ? 'off' : ''}`} aria-label={call.muted ? 'Unmute' : 'Mute'} aria-pressed={call.muted} onClick={toggleMute}>
              {call.muted ? <MicOff /> : <Mic />}
            </button>
            {call.video && (
              <button className={`call-btn ${call.cameraOff ? 'off' : ''}`} aria-label={call.cameraOff ? 'Camera on' : 'Camera off'} aria-pressed={call.cameraOff}
                disabled={call.sharing} onClick={toggleCamera}>
                {call.cameraOff ? <VideoOff /> : <Video />}
              </button>
            )}
            {call.video && canShare && (
              <button className={`call-btn ${call.sharing ? 'off' : ''}`} aria-label={call.sharing ? 'Stop sharing' : 'Share screen'} aria-pressed={call.sharing}
                disabled={call.phase !== 'live'} onClick={toggleShare}>
                <MonitorUp />
              </button>
            )}
            <button className="call-btn end" aria-label="End call" onClick={() => hangUp('end', 'Call ended.')}><PhoneOff /></button>
          </>
        )}
      </div>
    </div>
  )
}