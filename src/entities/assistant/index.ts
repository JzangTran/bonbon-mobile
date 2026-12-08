import { useMutation } from '@tanstack/react-query'
import { api, type components } from '@/shared/api'

export type AssistantTurn = components['schemas']['AssistantTurn']
export type AssistantReply = components['schemas']['AssistantChatReply']
export type AssistantSuggestion = components['schemas']['AssistantSuggestion']
export type AssistantLink = components['schemas']['AssistantLink']

/** The server keeps no conversation: every question sends the last 12 lines again, with the delivery point. */
export const ASSISTANT_MAX_TURNS = 12

export function useAskAssistant() {
  return useMutation({
    mutationFn: async (body: { messages: AssistantTurn[]; lat: number; lng: number }) => {
      const { data, error } = await api.POST('/api/assistant/chat', { body })
      if (error || !data) throw error
      return data
    },
  })
}
