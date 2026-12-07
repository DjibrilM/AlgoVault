import { useCallback, useEffect, useMemo } from 'react'
import { useLocation, useMatch, useNavigate } from 'react-router-dom'
import { useAtom, useSetAtom } from 'jotai'
import { NavSection } from '@layout'
import { type AppMenuAction, useAppMenuAction, useKeyboardShortcut } from '@shared'
import { useWorkspaceQuery } from '@/shared/hooks/useWorkspaceQueries'
import {
  activeNavAtom,
  problemsAtom,
  categoriesAtom,
  submissionsAtom,
  workspaceLoadedAtom,
  marathonStepsAtom,
  marathonsAtom,
  isSolvingChallengeAtom,
  activeCategoryAtom,
  selectedProblemIdAtom,
  isSidebarOpenAtom,
  toggleSidebarAtom,
  solveProblemAtom,
  generateCategoryAtom,
  getCategoryProblemsList,
  type ActiveCategoryState,
} from '@/shared/store'
import { appRoutes, getNavSectionFromPath, useRouterHistory } from './routes'

function decodeParam(value?: string): string {
  if (!value) return ''
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/**
 * Top-level workspace state orchestrator backed by React Router + Jotai workspace data.
 * Coordinates routing, categories, problems, Electron menu sync, and keyboard shortcuts.
 */
export function useAppWorkspace() {
  const location = useLocation()
  const navigate = useNavigate()
  const { canGoBack, canGoForward, goBack, goForward } = useRouterHistory()

  const categoryMatch = useMatch('/category/:categoryName')
  const marathonMatch = useMatch('/marathon/:categoryName')
  const categoryChallengeMatch = useMatch('/category/:categoryName/challenge/:problemId')
  const marathonChallengeMatch = useMatch('/marathon/:categoryName/challenge/:problemId')

  const [problems, setProblems] = useAtom(problemsAtom)
  const [categories, setCategories] = useAtom(categoriesAtom)
  const [marathonSteps] = useAtom(marathonStepsAtom)
  const [marathons] = useAtom(marathonsAtom)
  const [selectedProblemId, setSelectedProblemId] = useAtom(selectedProblemIdAtom)
  const [isSidebarOpen, setIsSidebarOpen] = useAtom(isSidebarOpenAtom)

  const setActiveNav = useSetAtom(activeNavAtom)
  const setActiveCategory = useSetAtom(activeCategoryAtom)
  const setIsSolvingChallenge = useSetAtom(isSolvingChallengeAtom)
  const toggleSidebarAction = useSetAtom(toggleSidebarAtom)
  const solveProblem = useSetAtom(solveProblemAtom)
  const generateCategory = useSetAtom(generateCategoryAtom)
  const setSubmissions = useSetAtom(submissionsAtom)
  const setWorkspaceLoaded = useSetAtom(workspaceLoadedAtom)
  const { data: workspaceData } = useWorkspaceQuery()

  const activeNav: NavSection = useMemo(
    () => getNavSectionFromPath(location.pathname),
    [location.pathname]
  )

  const activeCategory: ActiveCategoryState | null = useMemo(() => {
    if (categoryChallengeMatch?.params.categoryName) {
      return {
        name: decodeParam(categoryChallengeMatch.params.categoryName),
        isMarathon: false,
      }
    }
    if (marathonChallengeMatch?.params.categoryName) {
      return {
        name: decodeParam(marathonChallengeMatch.params.categoryName),
        isMarathon: true,
      }
    }
    if (categoryMatch?.params.categoryName) {
      return {
        name: decodeParam(categoryMatch.params.categoryName),
        isMarathon: false,
      }
    }
    if (marathonMatch?.params.categoryName) {
      return {
        name: decodeParam(marathonMatch.params.categoryName),
        isMarathon: true,
      }
    }
    return null
  }, [categoryChallengeMatch, marathonChallengeMatch, categoryMatch, marathonMatch])

  const routeProblemId = useMemo(() => {
    const raw =
      categoryChallengeMatch?.params.problemId ?? marathonChallengeMatch?.params.problemId
    if (!raw) return null
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? parsed : null
  }, [categoryChallengeMatch, marathonChallengeMatch])

  const isSolvingChallenge = routeProblemId !== null && activeCategory !== null

  const activeProblems = useMemo(() => {
    if (!activeCategory) return []
    return getCategoryProblemsList(
      problems,
      categories,
      marathonSteps,
      activeCategory.name,
      activeCategory.isMarathon
    )
  }, [activeCategory, problems, categories, marathonSteps])

  const effectiveProblemId = routeProblemId ?? selectedProblemId

  // Keep shared Jotai state mirrored to the active route for downstream consumers
  useEffect(() => {
    setActiveNav(activeNav)
  }, [activeNav, setActiveNav])

  useEffect(() => {
    setActiveCategory(activeCategory)
    setIsSolvingChallenge(isSolvingChallenge)
  }, [activeCategory, isSolvingChallenge, setActiveCategory, setIsSolvingChallenge])

  useEffect(() => {
    if (routeProblemId !== null && routeProblemId !== selectedProblemId) {
      setSelectedProblemId(routeProblemId)
    }
  }, [routeProblemId, selectedProblemId, setSelectedProblemId])

  useEffect(() => {
    if (!workspaceData) return
    setCategories(workspaceData.categories)
    setProblems(workspaceData.problems)
    setSubmissions(workspaceData.submissions)
    setWorkspaceLoaded(true)

    if (
      workspaceData.problems.length > 0 &&
      !workspaceData.problems.some((p) => p.id === selectedProblemId)
    ) {
      setSelectedProblemId(workspaceData.problems[0].id)
    }
  }, [
    workspaceData,
    selectedProblemId,
    setCategories,
    setProblems,
    setSubmissions,
    setWorkspaceLoaded,
    setSelectedProblemId,
  ])

  const toggleSidebar = useCallback(() => {
    toggleSidebarAction()
  }, [toggleSidebarAction])

  const hasNativeMenu = typeof window !== 'undefined' && Boolean(window.appMenu)
  useKeyboardShortcut('b', toggleSidebar, !hasNativeMenu)

  const activeProblemIndex = activeProblems.findIndex((p) => p.id === effectiveProblemId)
  const canPrevChallenge = isSolvingChallenge && activeProblemIndex > 0
  const canNextChallenge =
    isSolvingChallenge &&
    activeProblemIndex !== -1 &&
    activeProblemIndex < activeProblems.length - 1

  useEffect(() => {
    window.appMenu?.syncState({
      canGoBack,
      canGoForward,
      isSolvingChallenge,
      canPrevChallenge,
      canNextChallenge,
      ...(isSolvingChallenge ? {} : { isRunning: false }),
    })
  }, [canGoBack, canGoForward, isSolvingChallenge, canPrevChallenge, canNextChallenge])

  const handleNavChange = useCallback(
    (nav: NavSection) => {
      navigate(appRoutes.section(nav))
    },
    [navigate]
  )

  const returnHome = useCallback(() => {
    navigate(appRoutes.home())
  }, [navigate])

  const handleViewAllMarathons = useCallback(() => {
    navigate(appRoutes.marathons())
  }, [navigate])

  const handleOpenAiStudio = useCallback(() => {
    navigate(appRoutes.studio())
  }, [navigate])

  const handleSelectCategory = useCallback(
    (catName: string, isMarathon = false) => {
      navigate(appRoutes.category(catName, isMarathon))
    },
    [navigate]
  )

  const handleOpenChallenge = useCallback(
    (problemId: number, overrideCategory?: { name: string; isMarathon: boolean }) => {
      const targetCategory =
        overrideCategory ??
        activeCategory ?? {
          name: problems.find((p) => p.id === problemId)?.category ?? 'General',
          isMarathon: false,
        }
      setSelectedProblemId(problemId)
      navigate(appRoutes.challenge(targetCategory.name, problemId, targetCategory.isMarathon))
    },
    [activeCategory, navigate, problems, setSelectedProblemId]
  )

  const handleBackToCategoryList = useCallback(() => {
    if (activeCategory) {
      navigate(appRoutes.category(activeCategory.name, activeCategory.isMarathon))
    } else {
      navigate(appRoutes.home())
    }
  }, [activeCategory, navigate])

  const closeCategory = useCallback(() => {
    navigate(appRoutes.home())
  }, [navigate])

  useAppMenuAction((action) => {
    const handlers: Partial<Record<AppMenuAction, () => void>> = {
      'nav-home': returnHome,
      'open-questions-factory': handleOpenAiStudio,
      'new-questions-studio': handleOpenAiStudio,
      'open-marathons': handleViewAllMarathons,
      'nav-favorites': () => handleNavChange('favorites'),
      'nav-todos': () => handleNavChange('todos'),
      'open-settings': () => handleNavChange('settings'),
      'nav-back': goBack,
      'nav-forward': goForward,
      'toggle-sidebar': toggleSidebarAction,
    }
    handlers[action]?.()
  })

  const handleSolveProblem = useCallback(
    (problemId: number) => {
      solveProblem(problemId)
    },
    [solveProblem]
  )

  const handleGenerateCategory = useCallback(
    (prompt: string) => {
      generateCategory(prompt)
    },
    [generateCategory]
  )

  return {
    activeNav,
    problems,
    categories,
    marathonSteps,
    marathons,
    isSolvingChallenge,
    activeCategory,
    activeProblems,
    selectedProblemId: effectiveProblemId,
    isSidebarOpen,
    setSelectedProblemId: handleOpenChallenge,
    setIsSidebarOpen,
    toggleSidebar,
    handleSolveProblem,
    handleSelectCategory,
    handleOpenChallenge,
    handleBackToCategoryList,
    handleViewAllMarathons,
    handleOpenAiStudio,
    handleGenerateCategory,
    handleNavChange,
    returnHome,
    closeCategory,
  }
}
