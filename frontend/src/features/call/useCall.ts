import { useCallback, useEffect, useRef, useState } from 'react'
import { api, errorMessage } from '../../lib/api'

// Public servers that only tell each browser its own address. Some networks also need a relay (TURN).
const ICE = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }] }
const RING_SECONDS = 45

type Kind = 'offer' | 'answer' | 'ice' | 'end' | 'decline' | 'busy' | 'handled'
interface Signal { kind: Kind; call_id: string; video: boolean; data: string }
export type Phase = 'idle' | 'calling' | 'ringing' | 'connecting' | 'live'
export interface Call { phase: Phase; video: boolean; muted: boolean; cameraOff: boolean; sharing: boolean }

const idle: Call = { phase: 'idle', video: false, muted: false, cameraOff: false, sharing: false }

export function useCall() {
  const [call, setCall] = useState<Call>(idle)
  const [notice, setNotice] = useState('')
  const [local, setLocal] = useState<MediaStream | null>(null)
  const [remote, setRemote] = useState<MediaStream | null>(null)
  const id = useRef('')
  const video = useRef(false)
  const peer = useRef<RTCPeerConnection | null>(null)
  const media = useRef<MediaStream | null>(null)
  const screen = useRef<MediaStream | null>(null)
  const offer = useRef('')
  const early = useRef<{ call: string; candidate: RTCIceCandidateInit }[]>([])
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const lost = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Sent one after another, so the partner gets them in order.
  const send = useCallback((kind: Kind, data = '') => {
    const body = { kind, call_id: id.current, video: video.current, data }
    const sent = queue.current.then(() => api.post('/chat/call/signal', body))
    queue.current = sent.catch(() => {})
    return sent
  }, [])

  const finish = useCallback((message = '') => {
    clearTimeout(lost.current)
    peer.current?.close()
    peer.current = null
    media.current?.getTracks().forEach((t) => t.stop())
    screen.current?.getTracks().forEach((t) => t.stop())
    media.current = screen.current = null
    id.current = ''
    offer.current = ''
    early.current = []
    setLocal(null)
    setRemote(null)
    setCall(idle)
    setNotice(message)
  }, [])

  const hangUp = useCallback((kind: 'end' | 'decline' = 'end', message = '') => {
    if (!id.current) return
    send(kind).catch(() => {})
    finish(message)
  }, [send, finish])

  async function open(wantVideo: boolean, callId: string) {
    if (!navigator.mediaDevices) throw new Error('Calls work only on localhost or a secure (https) address.')
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: wantVideo })
    } catch {
      throw new Error(`The ${wantVideo ? 'camera or microphone' : 'microphone'} is blocked or missing. Allow it from the address bar.`)
    }
    if (id.current !== callId) { // cancelled while the browser was asking
      stream.getTracks().forEach((t) => t.stop())
      return null
    }
    const pc = new RTCPeerConnection(ICE)
    stream.getTracks().forEach((t) => pc.addTrack(t, stream))
    pc.onicecandidate = (e) => { if (e.candidate && id.current === callId) send('ice', JSON.stringify(e.candidate)).catch(() => {}) }
    pc.ontrack = (e) => setRemote(e.streams[0])
    pc.onconnectionstatechange = () => {
      if (id.current !== callId) return
      clearTimeout(lost.current)
      if (pc.connectionState === 'connected') setCall((c) => ({ ...c, phase: 'live' }))
      if (pc.connectionState === 'failed') hangUp('end', 'Could not connect. This network may need a relay server.')
      if (pc.connectionState === 'disconnected') lost.current = setTimeout(() => hangUp('end', 'The call was lost.'), 8000)
    }
    media.current = stream
    peer.current = pc
    setLocal(stream)
    return pc
  }

  async function addEarly(pc: RTCPeerConnection) {
    const waiting = early.current.filter((e) => e.call === id.current)
    early.current = []
    for (const { candidate } of waiting) await pc.addIceCandidate(candidate).catch(() => {})
  }

  const start = useCallback(async (wantVideo: boolean) => {
    if (id.current) return
    const callId = crypto.randomUUID()
    id.current = callId
    video.current = wantVideo
    setNotice('')
    setCall({ ...idle, phase: 'calling', video: wantVideo })
    try {
      const pc = await open(wantVideo, callId)
      if (!pc) return
      const description = await pc.createOffer()
      // The offer is queued before setting it, so it goes ahead of the network addresses.
      const sent = send('offer', description.sdp)
      await pc.setLocalDescription(description)
      await sent
    } catch (problem) {
      if (id.current === callId) finish(errorMessage(problem))
    }
  }, [send, finish])

  const accept = useCallback(async () => {
    const callId = id.current
    if (!callId || peer.current) return
    setCall((c) => ({ ...c, phase: 'connecting' }))
    try {
      const pc = await open(video.current, callId)
      if (!pc) return
      await pc.setRemoteDescription({ type: 'offer', sdp: offer.current })
      await addEarly(pc)
      const description = await pc.createAnswer()
      const sent = send('answer', description.sdp)
      await pc.setLocalDescription(description)
      await sent
    } catch (problem) {
      if (id.current === callId) hangUp('decline', errorMessage(problem))
    }
  }, [send, hangUp])

  useEffect(() => {
    async function receive(event: Event) {
      const signal = (event as CustomEvent<Signal>).detail
      const mine = signal.call_id === id.current
      if (signal.kind === 'offer') {
        if (id.current) {
          if (!mine) api.post('/chat/call/signal', { kind: 'busy', call_id: signal.call_id }).catch(() => {})
          return
        }
        id.current = signal.call_id
        video.current = signal.video
        offer.current = signal.data
        setNotice('')
        setCall({ ...idle, phase: 'ringing', video: signal.video })
        return
      }
      if (signal.kind === 'ice') {
        const candidate = JSON.parse(signal.data) as RTCIceCandidateInit
        const pc = peer.current
        if (mine && pc?.remoteDescription) pc.addIceCandidate(candidate).catch(() => {})
        else early.current.push({ call: signal.call_id, candidate }) // arrived before the offer or answer
        return
      }
      if (!mine) return
      const pc = peer.current
      if (signal.kind === 'answer' && pc && !pc.currentRemoteDescription) {
        setCall((c) => ({ ...c, phase: c.phase === 'live' ? 'live' : 'connecting' }))
        await pc.setRemoteDescription({ type: 'answer', sdp: signal.data })
        await addEarly(pc)
      }
      if (signal.kind === 'end') finish('Call ended.')
      if (signal.kind === 'decline') finish('Call declined.')
      if (signal.kind === 'busy') finish('They are on another call.')
      if (signal.kind === 'handled' && !pc) finish() // answered or declined in another tab
    }
    window.addEventListener('st:signal', receive)
    return () => window.removeEventListener('st:signal', receive)
  }, [finish])

  useEffect(() => {
    if (call.phase !== 'calling' && call.phase !== 'ringing') return
    const timer = setTimeout(() => (call.phase === 'calling' ? hangUp('end', 'No answer.') : finish('Missed call.')), RING_SECONDS * 1000)
    return () => clearTimeout(timer)
  }, [call.phase, hangUp, finish])

  // Signing out in the middle of a call must release the camera.
  useEffect(() => () => hangUp(), [hangUp])

  function toggleMute() {
    media.current?.getAudioTracks().forEach((t) => { t.enabled = call.muted })
    setCall((c) => ({ ...c, muted: !c.muted }))
  }

  function toggleCamera() {
    media.current?.getVideoTracks().forEach((t) => { t.enabled = call.cameraOff })
    setCall((c) => ({ ...c, cameraOff: !c.cameraOff }))
  }

  const stopSharing = useCallback(async () => {
    screen.current?.getTracks().forEach((t) => t.stop())
    screen.current = null
    const camera = media.current?.getVideoTracks()[0]
    await peer.current?.getSenders().find((s) => s.track?.kind === 'video')?.replaceTrack(camera ?? null).catch(() => {})
    setLocal(media.current)
    setCall((c) => ({ ...c, sharing: false }))
  }, [])

  async function toggleShare() {
    if (screen.current) return stopSharing()
    const callId = id.current
    let display: MediaStream
    try { display = await navigator.mediaDevices.getDisplayMedia({ video: true }) } catch { return } // picker closed
    const sender = peer.current?.getSenders().find((s) => s.track?.kind === 'video')
    if (!sender || id.current !== callId) return display.getTracks().forEach((t) => t.stop())
    const track = display.getVideoTracks()[0]
    screen.current = display
    await sender.replaceTrack(track)
    track.onended = () => void stopSharing() // the browser's own "Stop sharing" button
    setLocal(display)
    setCall((c) => ({ ...c, sharing: true }))
  }

  const clearNotice = useCallback(() => setNotice(''), [])
  return { call, notice, clearNotice, local, remote, start, accept, hangUp, toggleMute, toggleCamera, toggleShare }
}