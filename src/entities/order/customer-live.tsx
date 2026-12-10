import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, type ReactNode } from 'react'
import { useSession } from '@/entities/session'
import { MY_ORDERS_KEY, type CourierTrack } from './customer'
import { useOrderSocket, type OrderEvent, type SocketState } from './live'

const CustomerLiveContext = createContext<SocketState>('connecting')

/** One socket for the customer area: every order screen refreshes from it, and polling covers a dropped connection. */
export function CustomerLiveProvider({ children }: { children: ReactNode }) {
  const { session } = useSession()
  const queryClient = useQueryClient()
  const state = useOrderSocket(session?.accessToken ?? null, (event: OrderEvent) => {
    if (event.channel === 'customer') {
      void queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY })
      void queryClient.invalidateQueries({ queryKey: ['notifications'] })
    }
  }, () => void queryClient.invalidateQueries({ queryKey: ['chat'] }), (event) => {
    // the courier's dot moves at once; the way left is read again on its own timer
    queryClient.setQueryData<CourierTrack>([...MY_ORDERS_KEY, 'courier', event.orderId], (old) =>
      old ? { ...old, courier: { lat: event.lat, lng: event.lng, at: event.at } } : old,
    )
  }, (event) => {
    // someone in a group cart added, changed or left; the same keys entities/group-cart reads under
    void queryClient.invalidateQueries({ queryKey: ['group-carts', event.cartId] })
    void queryClient.invalidateQueries({ queryKey: ['group-carts', 'mine'] })
    if (event.change === 'status') void queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY })
  })
  return <CustomerLiveContext.Provider value={state}>{children}</CustomerLiveContext.Provider>
}

export function useCustomerLive(): SocketState {
  return useContext(CustomerLiveContext)
}
