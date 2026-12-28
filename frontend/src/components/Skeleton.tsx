/** Card shapes that hold the page's layout while its data is on the way. */
export function Skeleton({ cards = 3 }: { cards?: number }) {
  return Array.from({ length: cards }, (_, i) => (
    <div key={i} className="card flex min-h-44 animate-pulse flex-col gap-3 motion-reduce:animate-none" aria-hidden="true">
      <span className="h-4 w-1/3 rounded-full bg-(--soft)" />
      <span className="h-9 w-1/2 rounded-xl bg-(--soft)" />
      <span className="h-3 w-full rounded-full bg-(--soft)" />
      <span className="h-3 w-4/5 rounded-full bg-(--soft)" />
    </div>
  ))
}