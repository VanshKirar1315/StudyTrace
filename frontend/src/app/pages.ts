import { BarChart3, BookOpen, CheckSquare, FileText, Home, Map, MessageCircle, Route, Settings, Sparkles, Target, Timer, Users } from 'lucide-react'

// One list drives the sidebar, the search box and the routes.
export const pages = [
  { path: '/dashboard', label: 'Dashboard', icon: Home, phase: 0 },
  { path: '/tasks', label: 'My Tasks', icon: CheckSquare, phase: 0 },
  { path: '/sessions', label: 'Study Sessions', icon: Timer, phase: 0 },
  { path: '/workspace', label: 'Shared Workspace', icon: Users, phase: 0 },
  { path: '/journey', label: 'Our Journey', icon: Route, phase: 0 },
  { path: '/goals', label: 'Goals & Rewards', icon: Target, phase: 0 },
  { path: '/roadmap', label: 'Career Roadmap', icon: Map, phase: 0 },
  { path: '/analytics', label: 'Analytics', icon: BarChart3, phase: 0 },
  { path: '/insights', label: 'Smart Insights', icon: Sparkles, phase: 0 },
  { path: '/resources', label: 'Notes & Resources', icon: BookOpen, phase: 0 },
  { path: '/chat', label: 'Chat', icon: MessageCircle, phase: 0 },
  { path: '/reports', label: 'Reports', icon: FileText, phase: 0 },
  { path: '/settings', label: 'Settings', icon: Settings, phase: 0 },
]