import { useEffect, useRef, useState } from 'react'
import { Overlay } from './Overlay'

export function CameraDialog({ onPhoto, onClose }: { onPhoto: (file: File) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let stream: MediaStream | undefined
    let closed = false
    if (!navigator.mediaDevices) {
      setError('The camera only works on localhost or a secure (https) address.')
      return
    }
    navigator.mediaDevices.getUserMedia({ video: true }).then((found) => {
      if (closed) return found.getTracks().forEach((t) => t.stop())
      stream = found
      if (video.current) video.current.srcObject = found
    }).catch(() => setError('The camera is blocked or missing. Allow it from the address bar and try again.'))
    return () => { closed = true; stream?.getTracks().forEach((t) => t.stop()) }
  }, [])

  function take() {
    const source = video.current!
    const canvas = document.createElement('canvas')
    canvas.width = source.videoWidth
    canvas.height = source.videoHeight
    canvas.getContext('2d')!.drawImage(source, 0, 0)
    canvas.toBlob((blob) => blob && onPhoto(new File([blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' })), 'image/jpeg', 0.9)
  }

  return (
    <Overlay label="Camera" onClose={onClose}>
      <div className="flex flex-col items-center gap-3">
        {error
          ? <p role="alert" className="card m-0">{error}</p>
          : <video ref={video} className="full" autoPlay playsInline muted onLoadedData={() => setReady(true)} />}
        {!error && <button className="btn btn-main" disabled={!ready} onClick={take}>Take photo</button>}
      </div>
    </Overlay>
  )
}