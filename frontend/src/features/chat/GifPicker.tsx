import { useEffect, useState } from 'react'

// GIPHY requires searches to come straight from the browser, so this key is visible there by design.
const key = import.meta.env.VITE_GIPHY_KEY as string | undefined
export const gifsEnabled = !!key

interface Gif { id: string; title: string; images: { fixed_width: { url: string }; fixed_height: { url: string } } }

export function GifPicker({ onPick }: { onPick: (url: string) => void }) {
  const [search, setSearch] = useState('')
  const [gifs, setGifs] = useState<Gif[] | null>(null)
  const [error, setError] = useState('')

  // Results are not saved anywhere: GIPHY's rules do not allow caching them.
  useEffect(() => {
    const stop = new AbortController()
    const wait = setTimeout(async () => {
      const query = search.trim()
      const params = new URLSearchParams({ api_key: key!, limit: '20', rating: 'g', ...(query && { q: query }) })
      try {
        const reply = await fetch(`https://api.giphy.com/v1/gifs/${query ? 'search' : 'trending'}?${params}`, { signal: stop.signal })
        if (!reply.ok) throw new Error(reply.status === 429 ? 'GIF limit for this hour reached. Try again later.' : 'GIFs could not be loaded. Check the GIPHY key.')
        setGifs((await reply.json()).data)
        setError('')
      } catch (problem) {
        if (!stop.signal.aborted) setError(problem instanceof TypeError ? 'GIFs could not be loaded. Check your connection.' : (problem as Error).message)
      }
    }, search ? 600 : 0) // waiting a moment keeps the hourly limit from running out
    return () => { stop.abort(); clearTimeout(wait) }
  }, [search])

  return (
    <>
      <input className="input" aria-label="Search GIPHY" placeholder="Search GIPHY" maxLength={50} value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="picker-scroll">
        {error && <p role="alert" className="m-0 text-sm text-(--danger)">{error}</p>}
        {!error && gifs === null && <span className="muted">Loading…</span>}
        {gifs?.length === 0 && <span className="muted">No GIFs found.</span>}
        <div className="gif-grid">
          {gifs?.map((g) => (
            <button key={g.id} type="button" aria-label={g.title || 'GIF'} onClick={() => onPick(g.images.fixed_height.url)}>
              <img src={g.images.fixed_width.url} alt="" loading="lazy" referrerPolicy="no-referrer" />
            </button>
          ))}
        </div>
      </div>
      <span className="muted self-end text-xs font-semibold">Powered By GIPHY</span>
    </>
  )
}