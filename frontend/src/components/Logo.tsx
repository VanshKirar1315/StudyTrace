export function Logo() {
  return (
    <div className="flex items-center gap-2">
      <svg width="36" height="24" viewBox="0 0 36 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="var(--me)" strokeWidth="4" />
        <circle cx="24" cy="12" r="9" fill="none" stroke="var(--partner)" strokeWidth="4" />
      </svg>
      <span className="display text-xl">StudyTrace</span>
    </div>
  )
}
