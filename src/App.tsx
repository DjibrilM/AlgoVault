import { Navigate, Route, Routes } from 'react-router-dom'
import { useAtomValue } from 'jotai'
import { AppLayout } from '@layout'
import { ChallengeSidebar, ChallengeWorkspace } from '@modules/challenge'
import { HomeScreen, MarathonListScreen, CategoryProblemsScreen } from '@modules/home'
import { QuestionsFactoryScreen } from './modules/questions-factory'
import { FavoritesScreen } from './modules/favorites'
import { SettingsScreen } from '@modules/settings'
import { TodosScreen } from '@modules/todos'
import { OnboardingScreen } from './modules/profile/components/OnboardingScreen'
import { ProfileScreen } from './modules/profile/screens/ProfileScreen'
import { useProfileQuery, useSaveProfileMutation } from '@/shared/hooks/useWorkspaceQueries'
import { submissionsAtom } from '@/shared/store'
import { useAppWorkspace } from './app/useAppWorkspace'

export function App() {
  const submissions = useAtomValue(submissionsAtom)
  const { data: profile, isLoading: isProfileLoading } = useProfileQuery()
  const saveProfileMutation = useSaveProfileMutation()

  const {
    activeNav,
    problems,
    categories,
    marathons,
    isSolvingChallenge,
    activeCategory,
    activeProblems,
    selectedProblemId,
    isSidebarOpen,
    setSelectedProblemId,
    setIsSidebarOpen,
    toggleSidebar,
    handleSolveProblem,
    handleSelectCategory,
    handleOpenChallenge,
    handleBackToCategoryList,
    handleViewAllMarathons,
    handleOpenAiStudio,
    handleNavChange,
    returnHome,
    closeCategory,
  } = useAppWorkspace()

  // Sidebar is only shown when actively solving inside ChallengeWorkspace
  const secondarySidebar =
    activeCategory && isSolvingChallenge && isSidebarOpen ? (
      <ChallengeSidebar
        categoryTitle={activeCategory.name}
        isMarathon={activeCategory.isMarathon}
        problems={activeProblems}
        selectedProblemId={selectedProblemId}
        onSelectProblem={setSelectedProblemId}
        onBackToHome={handleBackToCategoryList}
        onClose={() => setIsSidebarOpen(false)}
      />
    ) : null

  const categoryProblemsElement = activeCategory ? (
    <CategoryProblemsScreen
      category={activeCategory}
      problems={activeProblems}
      onSelectProblem={handleOpenChallenge}
      onBack={closeCategory}
    />
  ) : (
    <Navigate to="/" replace />
  )

  const challengeWorkspaceElement = activeCategory ? (
    <ChallengeWorkspace
      problems={activeProblems}
      selectedProblemId={selectedProblemId}
      onSelectProblem={setSelectedProblemId}
      onSolveProblem={handleSolveProblem}
      isSidebarOpen={isSidebarOpen}
      onToggleSidebar={toggleSidebar}
    />
  ) : (
    <Navigate to="/" replace />
  )

  return (
    <>
      <AppLayout
        activeNav={activeNav}
        onNavChange={handleNavChange}
        secondarySidebar={secondarySidebar}
      >
        <Routes>
          <Route
            path="/"
            element={
              <HomeScreen
                categories={categories}
                marathons={marathons}
                problems={problems}
                onSelectCategory={handleSelectCategory}
                onSelectMarathon={(marathon) => handleSelectCategory(marathon.title, true)}
                onViewAllMarathons={handleViewAllMarathons}
                onOpenAiStudio={handleOpenAiStudio}
              />
            }
          />
          <Route
            path="/studio"
            element={<QuestionsFactoryScreen onBackToHome={returnHome} />}
          />
          <Route
            path="/marathons"
            element={
              <MarathonListScreen
                marathons={marathons}
                onSelectMarathon={(marathon) => handleSelectCategory(marathon.title, true)}
                onBackToHome={returnHome}
              />
            }
          />
          <Route path="/category/:categoryName" element={categoryProblemsElement} />
          <Route path="/marathon/:categoryName" element={categoryProblemsElement} />
          <Route
            path="/category/:categoryName/challenge/:problemId"
            element={challengeWorkspaceElement}
          />
          <Route
            path="/marathon/:categoryName/challenge/:problemId"
            element={challengeWorkspaceElement}
          />
          <Route path="/favorites" element={<FavoritesScreen onReturnHome={returnHome} />} />
          <Route path="/todos" element={<TodosScreen onReturnHome={returnHome} />} />
          <Route path="/settings" element={<SettingsScreen onReturnHome={returnHome} />} />
          <Route
            path="/profile"
            element={
              profile ? (
                <ProfileScreen
                  profile={profile}
                  problems={problems}
                  submissions={submissions}
                  isSavingProfile={saveProfileMutation.isPending}
                  onSaveProfile={async (payload) => {
                    await saveProfileMutation.mutateAsync(payload)
                  }}
                  onOpenProblem={(problemId) => {
                    const target = problems.find((p) => p.id === problemId)
                    handleOpenChallenge(problemId, {
                      name: target?.category ?? 'General',
                      isMarathon: false,
                    })
                  }}
                />
              ) : null
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppLayout>

      {!isProfileLoading && !profile && (
        <OnboardingScreen
          isSaving={saveProfileMutation.isPending}
          onComplete={async (payload) => {
            await saveProfileMutation.mutateAsync(payload)
          }}
        />
      )}
    </>
  )
}

export default App
