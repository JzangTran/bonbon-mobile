import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type components } from '@/shared/api'

export type GroupCart = components['schemas']['GroupCart']
export type GroupCartItem = components['schemas']['GroupCartItem']
export type GroupCartSummary = components['schemas']['GroupCartSummary']
export type GroupCartLine = components['schemas']['GroupCartItemRequest']
export type OrderSplit = components['schemas']['OrderSplit']

const KEY = ['group-carts'] as const

export const STATUS_LABEL: Record<string, string> = {
  OPEN: 'Đang chọn món',
  LOCKED: 'Đã chốt',
  PLACED: 'Đã đặt',
  CANCELLED: 'Đã huỷ',
  EXPIRED: 'Hết hạn',
}

/**
 * The cart. The order socket's `group` hint re-reads it the moment someone changes it; polling stays as the fallback,
 * slow while that socket is live and every few seconds when it is not.
 */
export function useGroupCart(id: string, live = false) {
  return useQuery({
    queryKey: [...KEY, id],
    refetchInterval: (query) =>
      query.state.data?.status === 'OPEN' || query.state.data?.status === 'LOCKED' ? (live ? 30_000 : 8_000) : false,
    queryFn: async () => {
      const { data, error } = await api.GET('/api/group-carts/{id}', { params: { path: { id } } })
      if (error || !data) throw error
      return data
    },
  })
}

export function useMyGroupCarts(enabled = true) {
  return useQuery({
    queryKey: [...KEY, 'mine'],
    enabled,
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await api.GET('/api/group-carts')
      if (error || !data) throw error
      return data
    },
  })
}

export function useOrderSplit(orderId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['orders', orderId, 'split'],
    enabled,
    queryFn: async () => {
      const { data, error } = await api.GET('/api/orders/{id}/split', { params: { path: { id: orderId } } })
      if (error || !data) throw error
      return data
    },
  })
}

/** Every change to a cart answers with the cart itself, which replaces what is cached. */
function useCartMutation<V>(id: string, run: (vars: V) => Promise<GroupCart | undefined>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: run,
    onSuccess: (cart) => {
      if (cart) queryClient.setQueryData([...KEY, id], cart)
      void queryClient.invalidateQueries({ queryKey: [...KEY, 'mine'] })
    },
  })
}

function unwrap<T>(result: { data?: T; error?: unknown }): T {
  if (result.error || result.data === undefined) throw result.error
  return result.data
}

export function useCreateGroupCart() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (vars: { vendorId: string; closesAt?: string }) => unwrap(await api.POST('/api/group-carts', { body: vars })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...KEY, 'mine'] }),
  })
}

export function useJoinGroupCart() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (code: string) => unwrap(await api.POST('/api/group-carts/join', { body: { code } })),
    onSuccess: (cart) => {
      if (cart.id) queryClient.setQueryData([...KEY, cart.id], cart)
      void queryClient.invalidateQueries({ queryKey: [...KEY, 'mine'] })
    },
  })
}

export function useGroupCartActions(id: string) {
  const path = { params: { path: { id } } }
  const add = useCartMutation(id, async (body: GroupCartLine) => unwrap(await api.POST('/api/group-carts/{id}/items', { ...path, body })))
  const change = useCartMutation(id, async (v: { itemId: string; body: GroupCartLine }) =>
    unwrap(await api.PATCH('/api/group-carts/{id}/items/{itemId}', { params: { path: { id, itemId: v.itemId } }, body: v.body })),
  )
  const remove = useCartMutation(id, async (itemId: string) => unwrap(await api.DELETE('/api/group-carts/{id}/items/{itemId}', { params: { path: { id, itemId } } })))
  const lock = useCartMutation(id, async (_: void) => unwrap(await api.POST('/api/group-carts/{id}/lock', path)))
  const reopen = useCartMutation(id, async (_: void) => unwrap(await api.POST('/api/group-carts/{id}/reopen', path)))
  const cancel = useCartMutation(id, async (_: void) => unwrap(await api.POST('/api/group-carts/{id}/cancel', path)))
  const rotate = useCartMutation(id, async (_: void) => unwrap(await api.POST('/api/group-carts/{id}/code/rotate', path)))
  const deadline = useCartMutation(id, async (closesAt: string | null) =>
    unwrap(await api.PUT('/api/group-carts/{id}/deadline', { ...path, body: { closesAt: closesAt ?? undefined } })),
  )
  const kick = useCartMutation(id, async (customerId: string) =>
    unwrap(await api.DELETE('/api/group-carts/{id}/members/{customerId}', { params: { path: { id, customerId } } })),
  )
  const queryClient = useQueryClient()
  const leave = useMutation({
    mutationFn: async () => {
      const { error } = await api.POST('/api/group-carts/{id}/leave', path)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
  return { add, change, remove, lock, reopen, cancel, rotate, deadline, kick, leave }
}

export function usePlaceGroupOrder(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (v: { idempotencyKey: string; body: components['schemas']['PlaceGroupOrderRequest'] }) =>
      unwrap(await api.POST('/api/group-carts/{id}/order', { params: { path: { id }, header: { 'Idempotency-Key': v.idempotencyKey } }, body: v.body })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: KEY })
      void queryClient.invalidateQueries({ queryKey: ['orders'] })
    },
  })
}
