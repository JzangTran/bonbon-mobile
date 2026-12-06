import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, problemMessage, type components } from '@/shared/api'
import { useFeedback } from '@/shared/ui'
import { MY_ORDERS_KEY } from './customer'

export type OrderPayment = components['schemas']['OrderPayment']
export type OrderRefund = components['schemas']['OrderRefund']

/** The amounts an online order may have; outside them the customer pays at the door instead. */
export const ONLINE_MIN = 1_000
export const ONLINE_MAX = 50_000_000

export function canPayOnline(total: number): boolean {
  return total >= ONLINE_MIN && total <= ONLINE_MAX
}

/** The transfer details of an order that is still unpaid, as the server has them now. */
export function useRetryPayment(orderId: string) {
  const queryClient = useQueryClient()
  const feedback = useFeedback()
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await api.POST('/api/orders/{id}/pay', { params: { path: { id: orderId } } })
      if (error || !data) throw error
      return data
    },
    onSuccess: (data) => {
      queryClient.setQueryData([...MY_ORDERS_KEY, 'detail', orderId], data)
      void queryClient.invalidateQueries({ queryKey: [...MY_ORDERS_KEY, 'list'] })
    },
    onError: (error) => {
      feedback.error(problemMessage(error))
      // The order may have been cancelled or paid meanwhile: show what it really is now.
      void queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY })
    },
  })
}

/** The bank account a refund goes to (refunds are sent by an admin; process-refund.md). */
export function useRefundDestination(orderId: string) {
  const queryClient = useQueryClient()
  const feedback = useFeedback()
  return useMutation({
    mutationFn: async (body: { bankName: string; accountNumber: string; accountName: string }) => {
      const { data, error } = await api.PUT('/api/orders/{orderId}/refund-destination', { params: { path: { orderId } }, body })
      if (error || !data) throw error
      return data
    },
    onSuccess: () => {
      feedback.success('Đã nhận tài khoản hoàn tiền. bonbon chuyển khoản trong 24 giờ và báo bạn khi xong.')
      void queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY })
    },
    onError: (error) => feedback.error(problemMessage(error)),
  })
}

/**
 * Money that changed hands: an online payment that arrived, or cash once the order was delivered (a cancelled or undelivered
 * cash order was never paid).
 */
export function isPaid(order: { paymentMethod?: string; paymentStatus?: string; status?: string }) {
  return order.paymentMethod === 'ONLINE' ? order.paymentStatus === 'PAID' : order.status === 'DELIVERED'
}
