import { Link, Navigate, Route, Routes, useLocation } from 'react-router'
import { useEffect } from 'react'
import { Intro } from '../components/Intro'
import { Skeleton } from '../components/Skeleton'
import { AppShell } from '../components/layout/AppShell'
import { AnalyticsPage } from '../features/analytics/AnalyticsPage'
import { useAuth } from '../features/auth/AuthContext'
import { AuthPage } from '../features/auth/AuthPage'
import { CallCenter } from '../features/call/CallCenter'
import { ChatPage } from '../features/chat/ChatPage'
import { GoalsPage } from '../features/goals/GoalsPage'
import { InsightsPage } from '../features/insights/InsightsPage'
import { ReportsPage } from '../features/reports/ReportsPage'
import { AskTrace } from '../features/trace/AskTrace'
import { Dashboard } from '../features/dashboard/Dashboard'
import { ResourcesPage } from '../features/resources/ResourcesPage'
import { CareerPage } from '../features/roadmap/CareerPage'
import { JourneyPage } from '../features/journey/JourneyPage'
import { PathPage } from '../features/roadmap/PathPage'
import { SessionsPage } from '../features/sessions/SessionsPage'
import { TasksPage } from '../features/tasks/TasksPage'
import { WorkspacePage } from '../features/workspace/WorkspacePage'
import { Settings } from '../features/settings/Settings'
import { pages } from './pages'

function Protected() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return (
    <div className="p-4">
      <p className="muted text-center" role="status">Signing you in…</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"><Skeleton cards={6} /></div>
    </div>
  )
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return (
    <>
      <AppShell />
      {/* Outside the pages, so a call rings and stays up wherever you are. */}
      <CallCenter />
      <AskTrace />
    </>
  )
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <section className="card lav flex flex-col gap-3 items-start">
      <h1 className="m-0 text-2xl">{title}</h1>
      <p className="muted m-0">{text}</p>
      <Link className="btn" to="/dashboard">Back to dashboard</Link>
    </section>
  )
}

/** Each page has its own name in the browser tab and history. */
function useTitle() {
  const { pathname } = useLocation()
  useEffect(() => {
    const name = pages.find((p) => pathname === p.path || pathname.startsWith(`${p.path}/`))?.label
    document.title = name ? `${name} · StudyTrace` : 'StudyTrace'
  }, [pathname])
}

export function App() {
  useTitle()
  return (
    <>
    <Intro />
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route element={<Protected />}>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/home" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/tasks" element={<TasksPage />} />
        <Route path="/sessions" element={<SessionsPage />} />
        <Route path="/workspace" element={<WorkspacePage />} />
        <Route path="/goals" element={<GoalsPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/insights" element={<InsightsPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/resources" element={<ResourcesPage />} />
        <Route path="/plan" element={<Navigate to="/tasks" replace />} />
        <Route path="/rewards" element={<Navigate to="/goals?tab=race" replace />} />
        <Route path="/journey" element={<JourneyPage />} />
        <Route path="/chat" element={<ChatPage />} />
        <Route path="/roadmap" element={<CareerPage />} />
        <Route path="/roadmap/:slug" element={<PathPage />} />
        {pages.filter((p) => p.phase > 0).map((p) => (
          <Route key={p.path} path={p.path}
            element={<Message title={p.label} text={`This module is planned for Phase ${p.phase}.`} />} />
        ))}
        <Route path="*" element={<Message title="Page not found" text="That address does not exist." />} />
      </Route>
    </Routes>
    </>
  )
}