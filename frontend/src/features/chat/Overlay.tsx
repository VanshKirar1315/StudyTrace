import { X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'

export function Overlay({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={label}>
      <button className="round overlay-close" aria-label="Close" onClick={onClose}><X /></button>
      {children}
    </div>
  )
}