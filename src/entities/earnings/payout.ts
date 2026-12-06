import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, problemMessage, type components } from '@/shared/api'
import { useFeedback } from '@/shared/ui'
import { EARNINGS_KEY } from './api'

export type PayoutMode = 'ON_REQUEST' | 'DAILY' | 'WEEKLY'
export type PayoutRequest = components['schemas']['PayoutRequest']
const PAYOUTS_KEY = ['merchant', 'payouts'] as const

/** How the shop gets its money: on request, or bonbon asks for it every day or every Monday. */
export function usePayoutSettings() {
  return useQuery({
    queryKey: [...PAYOUTS_KEY, 'settings'],
    queryFn: async () => {
      const { data, error } = await api.GET('/api/merchant/earnings/payout-settings')
      if (error || !data) throw error
      return data
    },
  })
}

export function useMyPayouts() {
  return useQuery({
    queryKey: [...PAYOUTS_KEY, 'list'],
    queryFn: async () => {
      const { data, error } = await api.GET('/api/merchant/earnings/payout-requests', { params: { query: { page: 0, size: 5 } } })
      if (error || !data) throw error
      return data
    },
  })
}

export function usePayoutActions() {
  const queryClient = useQueryClient()
  const feedback = useFeedback()
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: PAYOUTS_KEY })
    void queryClient.invalidateQueries({ queryKey: EARNINGS_KEY })
  }
  const onError = (error: unknown) => feedback.error(problemMessage(error))
  const setMode = useMutation({
    mutationFn: async (mode: PayoutMode) => {
      const { error } = await api.PUT('/api/merchant/earnings/payout-settings', { body: { mode } })
      if (error) throw error
    },
    onSuccess: refresh,
    onError,
  })
  const request = useMutation({
    mutationFn: async () => {
      const { data, error } = await api.POST('/api/merchant/earnings/payout-requests', { body: {} })
      if (error || !data) throw error
      return data
    },
    onSuccess: () => {
      feedback.success('Đã gửi yêu cầu rút tiền. bonbon sẽ chuyển khoản vào tài khoản của quán.')
      refresh()
    },
    onError,
  })
  const cancel = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await api.DELETE('/api/merchant/earnings/payout-requests/{id}', { params: { path: { id } } })
      if (error) throw error
    },
    onSuccess: refresh,
    onError,
  })
  return { setMode, request, cancel }
}
