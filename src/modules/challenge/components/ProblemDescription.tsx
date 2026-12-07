import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Bookmark,
  FileText,
  Lightbulb,
  CheckCircle2,
  XCircle,
  ChevronRight,
  ChevronDown,
  BookOpen,
  ListTodo,
  Trash2,
} from 'lucide-react'
import { Streamdown } from 'streamdown'
import { code } from '@streamdown/code'
import { mermaid } from '@streamdown/mermaid'
import { createMathPlugin } from '@streamdown/math'
import { cjk } from '@streamdown/cjk'
import 'katex/dist/katex.min.css'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { CodeViewer } from '@/shared/components/CodeViewer'
import {
  useFavoritesQuery,
  useSubmissionsQuery,
  useTodosQuery,
  useToggleChallengeTodoMutation,
  useToggleFavoriteMutation,
} from '@/shared/hooks/useWorkspaceQueries'
import { databaseClient } from '@/shared/services/databaseClient'
import { Difficulty, Problem } from '@/shared/types/problem'
import { ProblemDescriptionProps } from '../types'
import { challengeService } from '../services/challengeService'
import {
  clearGuideChatForProblem,
  useHasGuideChatMessages,
} from '../hooks/useChallengeExplainerChat'
import { ChallengeExplainerChat } from './ChallengeExplainerChat'

const math = createMathPlugin({ singleDollarTextMath: true })
const STREAMDOWN_PLUGINS = { code, mermaid, math, cjk }

const DEFAULT_PROBLEM: Problem = {
  id: 1,
  slug: 'sample',
  title: 'No problem selected',
  difficulty: 'Easy',
  category: 'General',
  acceptance: '50%',
  solved: false,
  starred: false,
  description: 'Select a problem from the sidebar.',
  examples: [],
  constraints: [],
  hints: [],
  tags: [],
  codeTemplates: { typescript: '', python: '', javascript: '', cpp: '' },
  testCases: [],
}

export function ProblemDescription({
  problem = DEFAULT_PROBLEM,
  headerActions,
  isStreaming = false,
  currentCode,
  selectedLang,
}: ProblemDescriptionProps) {
  const [activeTab, setActiveTab] = useState<'description' | 'hints' | 'submissions' | 'chat'>(
    'description'
  )
  const [expandedHints, setExpandedHints] = useState<Record<number, boolean>>({})
  const [expandedSubmissions, setExpandedSubmissions] = useState<Record<number, boolean>>({})
  const [isClearChatOpen, setIsClearChatOpen] = useState(false)
  const { data: problemSubmissions = [] } = useSubmissionsQuery(problem.id)
  const { data: favorites = [] } = useFavoritesQuery()
  const { data: todos = [] } = useTodosQuery()
  const toggleFavoriteMutation = useToggleFavoriteMutation()
  const toggleChallengeTodoMutation = useToggleChallengeTodoMutation()
  const isFavorited = databaseClient.isAvailable()
    ? favorites.some((fav) => fav.challengeId === problem.id)
    : Boolean(problem.starred)
  const isInTodos = todos.some((todo) => todo.challengeId === problem.id)
  const hasGuideMessages = useHasGuideChatMessages(problem.id)

  const toggleSubmission = (id: number) => {
    setExpandedSubmissions((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const toggleHint = (idx: number) => {
    setExpandedHints((prev) => ({ ...prev, [idx]: !prev[idx] }))
  }

  const tabs = [
    {
      id: 'description' as const,
      label: 'Description',
      icon: FileText,
      iconColor: 'text-[#6366F1]',
    },
    {
      id: 'hints' as const,
      label: 'Hints',
      icon: Lightbulb,
      iconColor: 'text-[#F59E0B]',
    },
    {
      id: 'submissions' as const,
      label: 'Submissions',
      icon: CheckCircle2,
      iconColor: 'text-[#16A34A]',
    },
    {
      id: 'chat' as const,
      label: 'Guide',
      icon: BookOpen,
      iconColor: 'text-white',
    },
  ]

  return (
    <div className="h-full flex flex-col bg-[#1A1A1A] text-[#E5E5E5] overflow-hidden select-text text-sm">
      {/* Pane Tabs Header with Framer Motion Sliding Tab Indicator */}
      <div className="h-10 border-b border-[#262626] px-3 flex items-center justify-between bg-[#171717] shrink-0 select-none">
        <div className="flex items-center gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id

            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'relative px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer',
                  {
                    'text-white': isActive,
                    'text-[#A3A3A3] hover:text-white': !isActive,
                  }
                )}
              >
                {isActive && (
                  <motion.div
                    layoutId="problem-desc-active-tab-pill"
                    className="absolute inset-0 bg-white/5 rounded-md z-0"
                    transition={{
                      type: 'spring',
                      stiffness: 500,
                      damping: 35,
                    }}
                  />
                )}

                <span className="relative z-10 flex items-center gap-1.5">
                  <Icon
                    className={cn('h-3.5 w-3.5', tab.iconColor, {
                      'fill-current': isActive && tab.id !== 'chat',
                    })}
                  />
                  <span>{tab.label}</span>
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-1 text-[#A3A3A3]">
          <AnimatePresence initial={false}>
            {activeTab === 'chat' && (
              <motion.button
                key="clear-guide-chat"
                type="button"
                initial={{ opacity: 0, scale: 0.75, x: 6 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.75, x: 6 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => setIsClearChatOpen(true)}
                disabled={!hasGuideMessages}
                className="p-1 rounded hover:bg-[#262626] hover:text-white transition-colors cursor-pointer disabled:opacity-35 disabled:pointer-events-none"
                title="Clear guide chat"
                aria-label="Clear guide chat"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </motion.button>
            )}
          </AnimatePresence>
          {headerActions}
          <button
            type="button"
            onClick={() => toggleChallengeTodoMutation.mutate(problem.id)}
            disabled={toggleChallengeTodoMutation.isPending}
            className="p-1 rounded hover:bg-[#262626] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            title={isInTodos ? 'Remove from To-dos' : 'Add to To-dos'}
          >
            <ListTodo
              className={cn('h-3.5 w-3.5', {
                'text-[#10B981]': isInTodos,
              })}
            />
          </button>
          <button
            type="button"
            onClick={() => toggleFavoriteMutation.mutate(problem.id)}
            disabled={toggleFavoriteMutation.isPending}
            className="p-1 rounded hover:bg-[#262626] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            title={isFavorited ? 'Remove from Favorites' : 'Add to Favorites'}
          >
            <Bookmark
              className={cn('h-3.5 w-3.5', {
                'text-[#F59E0B] fill-current': isFavorited,
              })}
            />
          </button>
        </div>
      </div>

      {/* Pane Content with Framer Motion Smooth Transition */}
      {activeTab === 'chat' ? (
        <div className="relative flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          <ChallengeExplainerChat
            problem={problem}
            currentCode={currentCode}
            selectedLang={selectedLang}
          />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-5 scrollbar-thin">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${problem.id}-${activeTab}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14, ease: 'easeOut' }}
              className="space-y-6"
            >
            {activeTab === 'description' && (
              <>
                {/* Title & Metadata */}
                <div className="space-y-3 pb-3 border-b border-[#262626]">
                  <div className="flex items-center justify-between gap-4">
                    <h1 className="text-xl font-bold text-white tracking-tight">
                      {problem.id}. {problem.title}
                    </h1>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-md font-semibold text-[11px]',
                        challengeService.getDifficultyBadge(problem.difficulty as Difficulty)
                      )}
                    >
                      {problem.difficulty}
                    </span>

                    <span className="text-[#A3A3A3] text-xs">
                      Acceptance: <strong className="text-white">{problem.acceptance}</strong>
                    </span>

                    <span className="text-[#525252]">•</span>
                    <span className="text-[#A3A3A3] text-xs">
                      Category: <strong className="text-white">{problem.category}</strong>
                    </span>
                  </div>
                </div>

                {/* Problem Body */}
                <div className="text-xs text-[#D4D4D4] leading-relaxed font-normal">
                  <Streamdown
                    plugins={STREAMDOWN_PLUGINS}
                    isAnimating={isStreaming}
                    className="space-y-3 [&_code]:rounded [&_code]:bg-[#262626] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[11px] [&_code]:text-[#E5E5E5]"
                  >
                    {problem.description}
                  </Streamdown>
                </div>

                {/* Examples */}
                {problem.examples.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <h3 className="font-bold text-xs text-white uppercase tracking-wider">
                      Examples
                    </h3>
                    <div className="space-y-3">
                      {problem.examples.map((ex) => (
                        <div
                          key={ex.id}
                          className="p-3.5 rounded-xl bg-[#202020] border border-[#2E2E2E] space-y-1.5 font-mono text-xs"
                        >
                          <div className="text-[#A3A3A3]">
                            <strong className="text-white font-semibold">Input:</strong> {ex.input}
                          </div>
                          <div className="text-[#A3A3A3]">
                            <strong className="text-white font-semibold">Output:</strong> {ex.output}
                          </div>
                          {ex.explanation && (
                            <div className="text-[#737373] text-[11px] font-sans pt-1">
                              <Streamdown
                                plugins={STREAMDOWN_PLUGINS}
                                isAnimating={isStreaming}
                              >
                                {`*Explanation:* ${ex.explanation}`}
                              </Streamdown>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Constraints */}
                {problem.constraints.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <h3 className="font-bold text-xs text-white uppercase tracking-wider">
                      Constraints
                    </h3>
                    <ul className="list-disc list-inside space-y-1.5 text-xs text-[#A3A3A3]">
                      {problem.constraints.map((c, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-[#6366F1] select-none">•</span>
                          <Streamdown
                            plugins={STREAMDOWN_PLUGINS}
                            isAnimating={isStreaming}
                            className="text-[#D4D4D4] [&_p]:inline"
                          >
                            {c}
                          </Streamdown>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}

            {activeTab === 'hints' && (
              <div className="space-y-4 text-xs text-[#D4D4D4]">
                <div className="space-y-1">
                  <h3 className="font-bold text-sm text-white">Approach & Hints</h3>
                  <p className="text-xs text-[#A3A3A3]">
                    Use these step-by-step hints to guide your thinking without spoiling the solution.
                  </p>
                </div>

                {problem.hints.length > 0 ? (
                  <div className="space-y-2">
                    {problem.hints.map((hint, idx) => {
                      const isOpen = Boolean(expandedHints[idx])
                      return (
                        <div
                          key={idx}
                          className="rounded-xl border border-[#2E2E2E] bg-[#202020] overflow-hidden text-xs"
                        >
                          <button
                            onClick={() => toggleHint(idx)}
                            className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-[#262626] transition-colors cursor-pointer"
                          >
                            <span className="font-medium text-[#D4D4D4] flex items-center gap-2">
                              <Lightbulb className="h-3.5 w-3.5 text-[#F59E0B]" />
                              <span>Hint {idx + 1}</span>
                            </span>
                            {isOpen ? (
                              <ChevronDown className="h-3.5 w-3.5 text-[#737373]" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 text-[#737373]" />
                            )}
                          </button>
                          {isOpen && (
                            <div className="p-3.5 pt-2 text-xs text-[#A3A3A3] border-t border-[#262626] bg-[#1A1A1A]">
                              <Streamdown
                                plugins={STREAMDOWN_PLUGINS}
                                isAnimating={isStreaming}
                              >
                                {hint}
                              </Streamdown>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-[#2E2E2E] bg-[#202020] text-xs text-[#A3A3A3]">
                    Break the problem down by checking the input constraints, identifying edge cases, and choosing an appropriate data structure{problem.tags.length > 0 ? ` (${problem.tags.join(', ')})` : ''}.
                  </div>
                )}
              </div>
            )}

            {activeTab === 'submissions' && (
              <div className="space-y-3">
                <h3 className="font-bold text-sm text-white">Past Submissions</h3>
                <p className="text-xs text-[#A3A3A3]">
                  Recorded attempts and compute resource metrics for this challenge.
                </p>

                {problemSubmissions.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#202020] border border-[#2E2E2E] text-xs text-[#8C8C8C]">
                    No submissions yet. Submit your solution to record an attempt.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {problemSubmissions.map((sub) => {
                      const isAccepted = sub.verdict === 'Accepted'
                      const isExpanded = Boolean(expandedSubmissions[sub.id])
                      return (
                        <div
                          key={sub.id}
                          className="rounded-lg bg-[#202020] border border-[#2E2E2E] overflow-hidden text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => toggleSubmission(sub.id)}
                            className="w-full px-3 py-2 text-left hover:bg-[#252525] transition-colors cursor-pointer flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {isExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5 text-[#8C8C8C] shrink-0" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 text-[#8C8C8C] shrink-0" />
                              )}
                              {isAccepted ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A] shrink-0" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5 text-[#DC2626] shrink-0" />
                              )}
                              <span
                                className={cn(
                                  'font-semibold truncate',
                                  isAccepted ? 'text-[#16A34A]' : 'text-[#DC2626]'
                                )}
                              >
                                {sub.verdict}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-white/5 text-[#A3A3A3] font-mono text-[10px]">
                                {sub.lang}
                              </span>
                              <span className="text-[11px] text-[#737373]">
                                {sub.passedCases}/{sub.totalCases}
                              </span>
                            </div>
                            <span className="text-[11px] text-[#737373] font-mono shrink-0">
                              {sub.timeMs}ms • {(sub.memoryKb / 1024).toFixed(1)}MB
                            </span>
                          </button>

                          {isExpanded && (
                            <div className="px-3 pb-3 pt-2 border-t border-[#2E2E2E] bg-[#181818] space-y-1.5">
                              <div className="flex items-center justify-between text-[10px] text-[#737373]">
                                <span>{new Date(sub.updatedAt).toLocaleString()}</span>
                              </div>
                              <CodeViewer
                                code={sub.code}
                                lang={sub.lang}
                                className="prose prose-invert prose-xs max-w-none [&>pre]:my-0"
                              />
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      )}

      {/* Clear Guide Chat Confirmation Dialog */}
      <Dialog open={isClearChatOpen} onOpenChange={setIsClearChatOpen}>
        <DialogContent className="w-[min(92vw,420px)] sm:max-w-[420px] p-7 gap-5">
          <div className="flex flex-col items-center text-center gap-3 pt-1">
            <div className="size-12 rounded-2xl squircle border border-white/[0.08] bg-[#131315] flex items-center justify-center text-white">
              <Trash2 className="h-5 w-5" />
            </div>
            <DialogHeader className="items-center text-center gap-1">
              <DialogTitle className="text-base font-semibold text-white">
                Clear guide chat?
              </DialogTitle>
              <DialogDescription className="text-xs text-[#8C8C8C]">
                This will remove all Guide messages for {problem.title} from this session.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setIsClearChatOpen(false)}
              className="h-9 rounded-xl squircle border border-white/[0.12] bg-transparent hover:bg-white/[0.06] px-4 text-xs font-medium text-[#D4D4D4] hover:text-white transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                clearGuideChatForProblem(problem.id)
                setIsClearChatOpen(false)
              }}
              className="h-9 rounded-xl squircle bg-white hover:bg-[#E5E5E5] active:scale-[0.99] px-5 text-xs font-semibold text-[#111111] transition-all cursor-pointer"
            >
              Clear chat
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default ProblemDescription
