import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { appRoutes } from '@/app/routes'
import type { AIState } from '@/components/ui/smoothui/ai-core'
import type { AIPromptAttachment } from '@/components/ui/smoothui/ai-prompt-input'
import {
  useAiConfigQuery,
  useAiModelsQuery,
  useSaveAiConfigMutation,
} from '@/shared/hooks/useWorkspaceQueries'
import { aiClient } from '@/shared/services/aiClient'
import type { AiProviderId } from '@/shared/types/ai'
import type { Problem, SupportedLang } from '@/shared/types/problem'
import type { StudioMessage } from '@/modules/questions-factory/types'
import { toChallengeContextDto } from '../utils/challengeContext'

const GUIDE_CHAT_SESSION_KEY = 'algovault:guide-chat-session:v1'

interface PersistedGuideSession {
  messagesByProblem: Record<number, StudioMessage[]>
  liked: Record<string, boolean>
  disliked: Record<string, boolean>
}

interface GuideSessionStore extends PersistedGuideSession {
  activityByProblem: Record<number, AIState>
}

function loadGuideSession(): GuideSessionStore {
  const empty: GuideSessionStore = {
    messagesByProblem: {},
    liked: {},
    disliked: {},
    activityByProblem: {},
  }

  if (typeof window === 'undefined' || !window.sessionStorage) {
    return empty
  }

  try {
    const raw = window.sessionStorage.getItem(GUIDE_CHAT_SESSION_KEY)
    if (!raw) return empty
    const parsed = JSON.parse(raw) as Partial<PersistedGuideSession>
    const sanitizedMessages: Record<number, StudioMessage[]> = {}

    if (parsed.messagesByProblem && typeof parsed.messagesByProblem === 'object') {
      for (const [key, list] of Object.entries(parsed.messagesByProblem)) {
        const problemId = Number(key)
        if (!Number.isFinite(problemId) || !Array.isArray(list)) continue
        sanitizedMessages[problemId] = list
          .filter((msg) => msg && typeof msg.id === 'string' && typeof msg.content === 'string')
          .map((msg) => (msg.isStreaming ? { ...msg, isStreaming: false } : msg))
      }
    }

    return {
      messagesByProblem: sanitizedMessages,
      liked: parsed.liked && typeof parsed.liked === 'object' ? parsed.liked : {},
      disliked: parsed.disliked && typeof parsed.disliked === 'object' ? parsed.disliked : {},
      activityByProblem: {},
    }
  } catch {
    return empty
  }
}

function saveGuideSession(state: GuideSessionStore): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return
  try {
    const payload: PersistedGuideSession = {
      messagesByProblem: state.messagesByProblem,
      liked: state.liked,
      disliked: state.disliked,
    }
    window.sessionStorage.setItem(GUIDE_CHAT_SESSION_KEY, JSON.stringify(payload))
  } catch {
    // Ignore storage quota or serialization errors
  }
}

let guideSessionState: GuideSessionStore = loadGuideSession()
const sessionListeners = new Set<() => void>()
const activeRunIdByProblem = new Map<number, string>()
const activeUnsubscribeByProblem = new Map<number, () => void>()
const resetTimerByProblem = new Map<number, number>()

function emitSessionUpdate(persist = true) {
  if (persist) {
    saveGuideSession(guideSessionState)
  }
  sessionListeners.forEach((listener) => listener())
}

function updateGuideMessages(
  targetProblem: Problem,
  updater: (current: StudioMessage[]) => StudioMessage[]
): StudioMessage[] {
  const current =
    guideSessionState.messagesByProblem[targetProblem.id] ?? [createWelcomeMessage(targetProblem)]
  const next = updater(current)
  guideSessionState = {
    ...guideSessionState,
    messagesByProblem: {
      ...guideSessionState.messagesByProblem,
      [targetProblem.id]: next,
    },
  }
  emitSessionUpdate(true)
  return next
}

function updateGuideActivity(problemId: number, activity: AIState) {
  guideSessionState = {
    ...guideSessionState,
    activityByProblem: {
      ...guideSessionState.activityByProblem,
      [problemId]: activity,
    },
  }
  emitSessionUpdate(false)
}

/**
 * Clears all session-persisted Guide chat messages for a problem and stops any active stream.
 */
export function clearGuideChatForProblem(problemId: number): void {
  const activeRunId = activeRunIdByProblem.get(problemId)
  if (activeRunId) {
    void aiClient.abortRun(activeRunId)
    activeRunIdByProblem.delete(problemId)
  }
  activeUnsubscribeByProblem.get(problemId)?.()
  activeUnsubscribeByProblem.delete(problemId)
  const existingTimer = resetTimerByProblem.get(problemId)
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer)
    resetTimerByProblem.delete(problemId)
  }

  const nextMessages = { ...guideSessionState.messagesByProblem }
  delete nextMessages[problemId]
  const nextActivity = { ...guideSessionState.activityByProblem }
  delete nextActivity[problemId]

  guideSessionState = {
    ...guideSessionState,
    messagesByProblem: nextMessages,
    activityByProblem: nextActivity,
  }
  emitSessionUpdate(true)
}

/**
 * Returns whether the given problem has any non-welcome Guide messages in the current session.
 */
export function useHasGuideChatMessages(problemId: number): boolean {
  const [hasMessages, setHasMessages] = useState(() => {
    const list = guideSessionState.messagesByProblem[problemId]
    return Boolean(list && list.some((m) => !m.id.startsWith('welcome')))
  })

  useEffect(() => {
    const sync = () => {
      const list = guideSessionState.messagesByProblem[problemId]
      setHasMessages(Boolean(list && list.some((m) => !m.id.startsWith('welcome'))))
    }
    sessionListeners.add(sync)
    sync()
    return () => {
      sessionListeners.delete(sync)
    }
  }, [problemId])

  return hasMessages
}

function createWelcomeMessage(problem: Problem): StudioMessage {
  return {
    id: `welcome-${problem.id}`,
    from: 'assistant',
    content: `Ask anything about **${problem.title}** — problem intuition, example walkthroughs, constraints, or edge cases.`,
  }
}

function buildOfflineExplanation(problem: Problem, prompt: string): string {
  const firstExample = problem.examples[0]
  const constraintsSummary =
    problem.constraints.length > 0
      ? problem.constraints.map((c) => `- ${c}`).join('\n')
      : '- Check input bounds carefully for empty or single-element cases.'

  const exampleWalkthrough = firstExample
    ? `### Example Walkthrough\n- **Input:** \`${firstExample.input}\`\n- **Expected Output:** \`${firstExample.output}\`${
        firstExample.explanation ? `\n- **Why:** ${firstExample.explanation}` : ''
      }`
    : ''

  const hintsBlock =
    problem.hints.length > 0
      ? `### Key Intuition\n${problem.hints.slice(0, 2).map((h, i) => `${i + 1}. ${h}`).join('\n')}`
      : ''

  return `Here is a structured breakdown for **${problem.title}** *(in response to: "${prompt}")*:

### Goal & Constraints
${constraintsSummary}

${exampleWalkthrough}

${hintsBlock}

> Add your Gemini API key in **API Keys** to ask follow-up questions interactively.`
}

interface UseChallengeExplainerChatOptions {
  problem: Problem
  currentCode?: string
  selectedLang?: SupportedLang
}

/**
 * Manages conversational challenge explanation state per problem.
 * Persists messages and reactions in sessionStorage for the lifetime of the app session.
 */
export function useChallengeExplainerChat({
  problem,
  currentCode,
  selectedLang,
}: UseChallengeExplainerChatOptions) {
  const [sessionSnapshot, setSessionSnapshot] = useState<GuideSessionStore>(
    () => guideSessionState
  )
  const [promptText, setPromptText] = useState('')
  const [attachments, setAttachments] = useState<AIPromptAttachment[]>([])
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const sync = () => setSessionSnapshot(guideSessionState)
    sessionListeners.add(sync)
    sync()
    return () => {
      sessionListeners.delete(sync)
    }
  }, [])

  const navigate = useNavigate()
  const { data: aiStatus } = useAiConfigQuery()
  const saveAiConfigMutation = useSaveAiConfigMutation()
  const [selectedModelOverride, setSelectedModelOverride] = useState<string | null>(null)
  const [selectedProviderOverride, setSelectedProviderOverride] = useState<AiProviderId | null>(null)
  const activeProvider: AiProviderId = selectedProviderOverride ?? aiStatus?.provider ?? 'google'
  const activeModelId = selectedModelOverride ?? aiStatus?.modelId ?? ''

  const {
    data: availableModels = [],
    isLoading: isModelsInitialLoading,
    isFetching: isModelsFetching,
  } = useAiModelsQuery(activeProvider, aiStatus?.baseUrl)
  const isModelsLoading =
    isModelsInitialLoading || (isModelsFetching && availableModels.length === 0)

  const messages = useMemo(
    () => sessionSnapshot.messagesByProblem[problem.id] ?? [createWelcomeMessage(problem)],
    [sessionSnapshot.messagesByProblem, problem]
  )
  const aiActivity: AIState = sessionSnapshot.activityByProblem[problem.id] ?? 'idle'
  const liked = sessionSnapshot.liked
  const disliked = sessionSnapshot.disliked

  const switchModel = useCallback(
    async (nextModelId: string, nextProvider?: AiProviderId) => {
      const trimmed = nextModelId.trim()
      const targetProvider = nextProvider ?? activeProvider
      if (!trimmed || (trimmed === activeModelId && targetProvider === activeProvider)) return
      setSelectedModelOverride(trimmed)
      setSelectedProviderOverride(targetProvider)

      if (aiClient.isAvailable()) {
        try {
          await saveAiConfigMutation.mutateAsync({
            provider: targetProvider,
            modelId: trimmed,
            ...(targetProvider === aiStatus?.provider && aiStatus?.baseUrl !== undefined
              ? { baseUrl: aiStatus.baseUrl }
              : {}),
          })
          setSelectedModelOverride(null)
          setSelectedProviderOverride(null)
        } catch {
          // Keep in-session override even if saving fails
        }
      }
    },
    [activeModelId, activeProvider, aiStatus?.baseUrl, aiStatus?.provider, saveAiConfigMutation]
  )

  const handleSubmit = useCallback(
    async (rawPrompt: string) => {
      const prompt = rawPrompt.trim()
      const targetProblem = problem
      const currentActivity = guideSessionState.activityByProblem[targetProblem.id] ?? 'idle'
      if (!prompt || currentActivity === 'thinking' || currentActivity === 'streaming') {
        return
      }

      const existingTimer = resetTimerByProblem.get(targetProblem.id)
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer)
        resetTimerByProblem.delete(targetProblem.id)
      }

      const currentAttachments = attachments
      setAttachments([])
      setPromptText('')

      const historyWithUser = updateGuideMessages(targetProblem, (current) => [
        ...current.filter((m) => !m.id.startsWith('welcome')),
        {
          id: `user-${Date.now()}`,
          from: 'user',
          content: prompt,
          attachments: currentAttachments.length > 0 ? currentAttachments : undefined,
        },
      ])

      if (!aiClient.isAvailable() || !aiStatus?.configured) {
        updateGuideActivity(targetProblem.id, 'thinking')
        const timerId = window.setTimeout(() => {
          updateGuideMessages(targetProblem, (current) => [
            ...current,
            {
              id: `assistant-${Date.now()}`,
              from: 'assistant',
              content: buildOfflineExplanation(targetProblem, prompt),
            },
          ])
          updateGuideActivity(targetProblem.id, 'idle')
          resetTimerByProblem.delete(targetProblem.id)
        }, 250)
        resetTimerByProblem.set(targetProblem.id, timerId)
        return
      }

      const runId = `challenge-chat-${targetProblem.id}-${Date.now()}`
      const assistantId = `assistant-${Date.now()}`
      activeRunIdByProblem.set(targetProblem.id, runId)
      updateGuideActivity(targetProblem.id, 'thinking')

      updateGuideMessages(targetProblem, (current) => [
        ...current,
        {
          id: assistantId,
          from: 'assistant',
          content: '',
          reasoning: '',
          isStreaming: true,
        },
      ])

      activeUnsubscribeByProblem.get(targetProblem.id)?.()
      const unsubscribe = aiClient.onStreamEvent((event) => {
        if (event.runId !== runId) return

        if (event.type === 'reasoning-delta') {
          updateGuideMessages(targetProblem, (current) =>
            current.map((msg) =>
              msg.id === assistantId
                ? { ...msg, reasoning: `${msg.reasoning ?? ''}${event.delta}` }
                : msg
            )
          )
          return
        }

        if (event.type === 'text-delta') {
          updateGuideActivity(targetProblem.id, 'streaming')
          updateGuideMessages(targetProblem, (current) =>
            current.map((msg) =>
              msg.id === assistantId
                ? { ...msg, content: `${msg.content}${event.delta}` }
                : msg
            )
          )
        }
      })
      activeUnsubscribeByProblem.set(targetProblem.id, unsubscribe)

      try {
        const result = await aiClient.runChallengeChat({
          runId,
          problem: toChallengeContextDto(targetProblem),
          prompt,
          messages: historyWithUser.map((m) => ({
            id: m.id,
            from: m.from,
            content: m.content,
            ...(m.reasoning ? { reasoning: m.reasoning } : {}),
          })),
          ...(currentCode ? { currentCode } : {}),
          ...(selectedLang ? { currentLang: selectedLang } : {}),
          ...(activeModelId ? { modelId: activeModelId } : {}),
        })

        if (activeRunIdByProblem.get(targetProblem.id) === runId) {
          activeRunIdByProblem.delete(targetProblem.id)
        }

        if (result.aborted) {
          updateGuideMessages(targetProblem, (current) =>
            current
              .filter((msg) => msg.id !== assistantId || msg.content.trim().length > 0)
              .map((msg) => (msg.id === assistantId ? { ...msg, isStreaming: false } : msg))
          )
          updateGuideActivity(targetProblem.id, 'idle')
          return
        }

        updateGuideMessages(targetProblem, (current) =>
          current.map((msg) =>
            msg.id === assistantId
              ? {
                  ...msg,
                  content: result.text || msg.content,
                  reasoning: result.reasoning || msg.reasoning || undefined,
                  isStreaming: false,
                }
              : msg
          )
        )
        updateGuideActivity(targetProblem.id, 'done')
        const timerId = window.setTimeout(() => {
          updateGuideActivity(targetProblem.id, 'idle')
          resetTimerByProblem.delete(targetProblem.id)
        }, 750)
        resetTimerByProblem.set(targetProblem.id, timerId)
      } catch (err) {
        if (activeRunIdByProblem.get(targetProblem.id) === runId) {
          activeRunIdByProblem.delete(targetProblem.id)
        }
        const errorMessage = err instanceof Error ? err.message : String(err)
        updateGuideMessages(targetProblem, (current) =>
          current.map((msg) =>
            msg.id === assistantId
              ? {
                  ...msg,
                  content: `Could not reach the AI provider: ${errorMessage}\n\nYou can inspect or update your model credentials in **API Keys**.`,
                  isStreaming: false,
                }
              : msg
          )
        )
        updateGuideActivity(targetProblem.id, 'error')
        const timerId = window.setTimeout(() => {
          updateGuideActivity(targetProblem.id, 'idle')
          resetTimerByProblem.delete(targetProblem.id)
        }, 2000)
        resetTimerByProblem.set(targetProblem.id, timerId)
      } finally {
        unsubscribe()
        if (activeUnsubscribeByProblem.get(targetProblem.id) === unsubscribe) {
          activeUnsubscribeByProblem.delete(targetProblem.id)
        }
      }
    },
    [
      activeModelId,
      aiStatus?.configured,
      attachments,
      currentCode,
      problem,
      selectedLang,
    ]
  )

  const stopAiActivity = useCallback(() => {
    const activeRunId = activeRunIdByProblem.get(problem.id)
    if (activeRunId) {
      void aiClient.abortRun(activeRunId)
      activeRunIdByProblem.delete(problem.id)
    }
    activeUnsubscribeByProblem.get(problem.id)?.()
    activeUnsubscribeByProblem.delete(problem.id)
    updateGuideMessages(problem, (current) =>
      current
        .filter((msg) => !msg.isStreaming || msg.content.trim().length > 0)
        .map((msg) => (msg.isStreaming ? { ...msg, isStreaming: false } : msg))
    )
    updateGuideActivity(problem.id, 'idle')
  }, [problem])

  const handleFileChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    if (files.length === 0) return
    const next: AIPromptAttachment[] = files.map((file, idx) => ({
      id: `${Date.now()}-${idx}-${file.name}`,
      name: file.name,
      size: file.size,
    }))
    setAttachments((prev) => [...prev, ...next])
    e.target.value = ''
  }, [])

  const removeAttachment = useCallback((id: string) => {
    setAttachments((current) => current.filter((item) => item.id !== id))
  }, [])

  const handleToggleLike = useCallback((id: string) => {
    guideSessionState = {
      ...guideSessionState,
      liked: {
        ...guideSessionState.liked,
        [id]: !guideSessionState.liked[id],
      },
    }
    emitSessionUpdate(true)
  }, [])

  const handleToggleDislike = useCallback((id: string) => {
    guideSessionState = {
      ...guideSessionState,
      disliked: {
        ...guideSessionState.disliked,
        [id]: !guideSessionState.disliked[id],
      },
    }
    emitSessionUpdate(true)
  }, [])

  const handleCopy = useCallback((content: string) => {
    void navigator.clipboard.writeText(content)
  }, [])

  const effectiveState: AIState =
    aiActivity !== 'idle'
      ? aiActivity
      : promptText.trim().length > 0
        ? 'listening'
        : 'idle'

  return {
    messages,
    promptText,
    setPromptText,
    attachments,
    fileInputRef,
    liked,
    disliked,
    effectiveState,
    aiStatus,
    availableModels,
    isModelsLoading,
    activeProvider,
    activeModelId,
    isSwitchingModel: saveAiConfigMutation.isPending,
    switchModel,
    openAiSettings: () => navigate(appRoutes.settings()),
    handleSubmit,
    stopAiActivity,
    handleFileChange,
    removeAttachment,
    handleToggleLike,
    handleToggleDislike,
    handleCopy,
  }
}
