import { useEffect, useRef } from 'react'

export type Mood = 'idle' | 'listening' | 'thinking' | 'happy'

/** StudyTrace's owl. Its glasses are the two rings of the logo; its eyes follow the pointer. */
export function Owl({ size, mood = 'idle' }: { size: number; mood?: Mood }) {
  const svg = useRef<SVGSVGElement>(null)
  const pupils = useRef<SVGGElement>(null)
  useEffect(() => {
    if (mood === 'thinking') { pupils.current?.setAttribute('transform', 'translate(3 -4)'); return }
    pupils.current?.removeAttribute('transform')
    const look = (e: PointerEvent) => {
      const box = svg.current?.getBoundingClientRect()
      if (!box) return
      const dx = e.clientX - (box.left + box.width / 2), dy = e.clientY - (box.top + box.height / 2)
      const far = Math.hypot(dx, dy) || 1, k = Math.min(5, far / 30)
      pupils.current?.setAttribute('transform', `translate(${(dx / far) * k} ${(dy / far) * k})`)
    }
    addEventListener('pointermove', look)
    return () => removeEventListener('pointermove', look)
  }, [mood])

  return (
    <svg ref={svg} className={`owl ${mood}`} width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <g className="bob">
        <path d="M28 38L24 12l24 14M92 38l4-26-24 14" fill="#7c6bd6" />
        <ellipse cx="60" cy="68" rx="40" ry="44" fill="#8f7ee7" />
        <ellipse cx="60" cy="86" rx="24" ry="24" fill="#f3e9ff" />
        <path d="M50 80l4 4 4-4M62 80l4 4 4-4M56 92l4 4 4-4" fill="none" stroke="#c3b1ff" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M22 62q-12 22 8 38 6-20-8-38z" fill="#6c5bc4" />
        <path className="wing" d="M98 62q12 22-8 38-6-20 8-38z" fill="#6c5bc4" />
        <circle cx="46" cy="54" r="17" fill="#fff" />
        <circle cx="74" cy="54" r="17" fill="#fff" />
        {mood === 'happy' ? (
          <path d="M39 56q7-9 14 0M67 56q7-9 14 0" fill="none" stroke="#1d1830" strokeWidth="4" strokeLinecap="round" />
        ) : (
          <g ref={pupils}>
            <g className="blink">
              <circle cx="46" cy="54" r="7" fill="#1d1830" /><circle cx="74" cy="54" r="7" fill="#1d1830" />
              <circle cx="48.5" cy="51.5" r="2.4" fill="#fff" /><circle cx="76.5" cy="51.5" r="2.4" fill="#fff" />
            </g>
          </g>
        )}
        <circle cx="46" cy="54" r="17" fill="none" stroke="#2468dd" strokeWidth="4" />
        <circle cx="74" cy="54" r="17" fill="none" stroke="#199e70" strokeWidth="4" />
        <path d="M54 67h12l-6 10z" fill="#ffb26b" />
        <path d="M48 110v6M54 111v6M66 111v6M72 110v6" stroke="#ffb26b" strokeWidth="4" strokeLinecap="round" />
      </g>
      {mood === 'listening' && <path className="waves" d="M9 46q-5 10 0 20M111 46q5 10 0 20" fill="none" stroke="#2dd4a7" strokeWidth="3" strokeLinecap="round" />}
      {mood === 'thinking' && (
        <g className="dots" fill="#a795f0"><circle cx="96" cy="24" r="3" /><circle cx="105" cy="16" r="4" /><circle cx="114" cy="6" r="5" /></g>
      )}
    </svg>
  )
}