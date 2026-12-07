import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import type { NavSection } from '@/layout/types'

export const appRoutes = {
  home: () => '/',
  studio: () => '/studio',
  marathons: () => '/marathons',
  category: (name: string, isMarathon = false) =>
    `/${isMarathon ? 'marathon' : 'category'}/${encodeURIComponent(name)}`,
  challenge: (categoryName: string, problemId: number, isMarathon = false) =>
    `/${isMarathon ? 'marathon' : 'category'}/${encodeURIComponent(categoryName)}/challenge/${problemId}`,
  favorites: () => '/favorites',
  todos: () => '/todos',
  settings: () => '/settings',
  profile: () => '/profile',
  section: (nav: NavSection) => {
    switch (nav) {
      case 'favorites':
        return '/favorites'
      case 'todos':
        return '/todos'
      case 'settings':
        return '/settings'
      case 'profile':
        return '/profile'
      case 'home':
      default:
        return '/'
    }
  },
} as const

export function getNavSectionFromPath(pathname: string): NavSection {
  if (pathname.startsWith('/favorites')) return 'favorites'
  if (pathname.startsWith('/todos')) return 'todos'
  if (pathname.startsWith('/settings')) return 'settings'
  if (pathname.startsWith('/profile')) return 'profile'
  return 'home'
}

function readHistoryIdx(): number {
  const state = window.history.state as { idx?: unknown } | null
  return typeof state?.idx === 'number' ? state.idx : 0
}

let highestVisitedIdx = typeof window !== 'undefined' ? readHistoryIdx() : 0
const historyListeners = new Set<() => void>()

function notifyHistoryListeners() {
  historyListeners.forEach((fn) => fn())
}

/**
 * Tracks session navigation bounds (`canGoBack`, `canGoForward`) for React Router
 * and exposes `goBack()` / `goForward()` backed by `useNavigate()`.
 */
export function useRouterHistory() {
  const location = useLocation()
  const navigate = useNavigate()
  const navigationType = useNavigationType()
  const [, setTick] = useState(0)

  useEffect(() => {
    const listener = () => setTick((t) => t + 1)
    historyListeners.add(listener)
    return () => {
      historyListeners.delete(listener)
    }
  }, [])

  useEffect(() => {
    const currentIdx = readHistoryIdx()
    if (navigationType === 'PUSH') {
      highestVisitedIdx = currentIdx
    } else if (currentIdx > highestVisitedIdx) {
      highestVisitedIdx = currentIdx
    }
    notifyHistoryListeners()
  }, [location.key, location.pathname, location.search, navigationType])

  const currentIdx = readHistoryIdx()
  const canGoBack = currentIdx > 0
  const canGoForward = currentIdx < highestVisitedIdx

  const goBack = useCallback(() => {
    if (readHistoryIdx() > 0) {
      navigate(-1)
    }
  }, [navigate])

  const goForward = useCallback(() => {
    if (readHistoryIdx() < highestVisitedIdx) {
      navigate(1)
    }
  }, [navigate])

  return {
    canGoBack,
    canGoForward,
    goBack,
    goForward,
  }
}
