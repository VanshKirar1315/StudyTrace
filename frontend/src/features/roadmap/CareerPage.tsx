import { Link, useSearchParams } from 'react-router'
import { Skeleton } from '../../components/Skeleton'
import { errorMessage } from '../../lib/api'
import { firstName } from '../../lib/collab'
import { colours, usePaths } from '../../lib/paths'
import { RoadmapPage } from './RoadmapPage'

function Paths() {
  const paths = usePaths()
  const partner = paths.data?.partner_name ? firstName(paths.data.partner_name) : null
  return (
    <>
      <h1 className="m-0 text-3xl">Career Roadmap</h1>
      <p className="muted m-0">Pick a path to open its mind map. The topics are our own outline; the list of paths is inspired by underratedcoder.com.</p>
      {paths.isPending && <p className="sr-only" role="status">Loading…</p>}
      {paths.error && <p role="alert" className="m-0 text-sm text-(--danger)">{errorMessage(paths.error)}</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {paths.isPending && <Skeleton cards={6} />}
        {paths.data?.paths.map((p, i) => (
          <Link key={p.slug} to={`/roadmap/${p.slug}`} className="card flex items-stretch gap-4 text-(--ink) no-underline hover:border-(--me)">
            <span className="w-3 shrink-0 rounded-full" style={{ background: colours[i % colours.length] }} />
            <span className="min-w-0 flex-1">
              <b className="block">{p.name}</b>
              <span className="muted block">{p.line}</span>
              <span className="muted mt-2 block">{p.done} of {p.total} done
                {partner && p.partner_done !== null && ` · ${partner}: ${p.partner_done}`}</span>
              <span className="mt-1 block h-2 overflow-hidden rounded-full bg-(--soft)">
                <span className="block h-full bg-(--me)" style={{ width: `${(100 * p.done) / p.total}%` }} />
              </span>
            </span>
          </Link>
        ))}
      </div>
    </>
  )
}

export function CareerPage() {
  const [params, setParams] = useSearchParams()
  const mine = params.get('tab') === 'mine'
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        <button className={`btn ${mine ? '' : 'btn-main'}`} aria-pressed={!mine} onClick={() => setParams({})}>Career paths</button>
        <button className={`btn ${mine ? 'btn-main' : ''}`} aria-pressed={mine} onClick={() => setParams({ tab: 'mine' })}>My roadmaps</button>
      </div>
      {mine ? <RoadmapPage /> : <Paths />}
    </div>
  )
}