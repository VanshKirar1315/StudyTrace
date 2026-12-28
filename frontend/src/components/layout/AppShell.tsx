import { useQuery } from '@tanstack/react-query'
import { LogOut, Menu, Moon, Sun } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { pages } from '../../app/pages'
import { useAuth } from '../../features/auth/AuthContext'
import { api, errorMessage } from '../../lib/api'
import { useLiveUpdates } from '../../lib/collab'
import { readSetting, saveSetting } from '../../lib/storage'
import { Avatar } from '../Avatar'
import { Logo } from '../Logo'
import { Notifications } from '../Notifications'

export function AppShell() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [dark, setDark] = useState(() => readSetting('theme') === 'dark')
  const [sideOpen, setSideOpen] = useState(() => window.innerWidth >= 768 && readSetting('sidebar') !== 'closed')
  const [query, setQuery] = useState('')
  const [problem, setProblem] = useState('')
  useLiveUpdates()
  const health = useQuery({
    queryKey: ['health'],
    queryFn: async () => (await api.get('/health')).data,
    refetchInterval: 60_000,
  })

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    saveSetting('theme', dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => {
    if (window.innerWidth < 768) setSideOpen(false)
  }, [pathname])

  function toggleSide() {
    saveSetting('sidebar', sideOpen ? 'closed' : 'open')
    setSideOpen(!sideOpen)
  }

  function search(event: FormEvent) {
    event.preventDefault()
    const match = pages.find((p) => p.label.toLowerCase().includes(query.trim().toLowerCase()))
    if (query.trim() && match) { navigate(match.path); setQuery('') }
  }

  if (!user) return null

  // The sidebar runs the full height, so every page starts at the top of its own column.
  return (
    <div className="min-h-screen flex items-start gap-5 p-4">
      {sideOpen && (
        <>
          <button className="fixed inset-0 z-20 border-0 bg-black/50 md:hidden" aria-label="Close menu" onClick={toggleSide} />
          <aside className="fixed inset-y-0 left-0 z-30 flex w-64 flex-col gap-3 overflow-y-auto border-2 border-(--sky-line) bg-(--sky) p-3 md:sticky md:top-4 md:z-auto md:h-[calc(100vh-2rem)] md:w-60 md:shrink-0 md:rounded-[18px]">
            <div className="px-2 py-2"><Logo /></div>
            <nav aria-label="Main" className="flex flex-col gap-1">
              {pages.map(({ path, label, icon: Icon }) => (
                <NavLink key={path} to={path} className={({ isActive }) =>
                  `min-h-11 flex items-center gap-3 rounded-xl px-3 text-sm font-medium ${isActive ? 'bg-(--active) shadow-sm' : 'text-(--mute)'}`}>
                  <Icon size={18} /> {label}
                </NavLink>
              ))}
            </nav>
            <span className="muted mt-auto border-t border-(--line) px-2 pt-3" role="status">
              <span className={health.isError ? 'text-(--danger)' : 'text-(--partner)'}>●</span>{' '}
              {health.isPending ? 'Connecting…' : health.isError ? 'Server unreachable' : 'Connected'}
            </span>
          </aside>
        </>
      )}

      <div className="flex min-h-[calc(100vh-2rem)] min-w-0 flex-1 flex-col gap-4">
        <header className="flex flex-wrap items-center gap-2">
          <button className="btn" aria-label="Toggle sidebar" aria-expanded={sideOpen} onClick={toggleSide}><Menu size={18} /></button>
          {!sideOpen && <Logo />}
          <form onSubmit={search} className="order-last basis-full md:order-none md:basis-0 md:flex-1 md:max-w-md">
            <input className="input" list="page-list" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump to a page, then press Enter" aria-label="Jump to a page" />
            <datalist id="page-list">{pages.map((p) => <option key={p.path} value={p.label} />)}</datalist>
          </form>
          <div className="ml-auto flex items-center gap-2">
            <Notifications />
            <button className="btn" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={() => setDark(!dark)}>
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button className="rounded-full border-0 bg-transparent p-0 cursor-pointer" aria-label="Your profile" onClick={() => navigate('/settings')}>
              <Avatar user={user} />
            </button>
            <button className="btn" aria-label="Sign out" onClick={() => signOut().catch((e) => setProblem(errorMessage(e)))}><LogOut size={18} /></button>
          </div>
        </header>
        {problem && <p role="alert" className="m-0 text-sm text-(--danger)">{problem}</p>}
        <main className="page w-full min-w-0 flex-1"><Outlet /></main>
        {/* As tall as the owl button, so it sits in this band and never covers a card. */}
        <footer className="flex min-h-[72px] items-center border-t border-(--line) pr-24">
          <span className="muted">Compete with your yesterday, collaborate with each other.</span>
        </footer>
      </div>
    </div>
  )
}