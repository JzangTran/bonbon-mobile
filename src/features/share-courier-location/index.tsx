import * as Location from 'expo-location'
import * as TaskManager from 'expo-task-manager'
import { useEffect } from 'react'
import { Platform } from 'react-native'
import { useOrderLive, useShopOrders } from '@/entities/order'
import { api } from '@/shared/api'

/**
 * While the shop has orders out for delivery, the phone tells their customers where it is (track-order.md, owner 2026-12-09).
 * There is no courier account: whoever delivers carries the shop's phone. Positions go out about every 10 s and only while some
 * order is OUT_FOR_DELIVERY; the server keeps the latest one for 2 minutes and forgets it when the order ends.
 *
 * In a development or store build the updates keep coming with the screen locked: on Android as a foreground service (a notification
 * says so, and only the "while using the app" permission is needed), on iOS through the location background mode. Expo Go cannot run
 * that, so there the phone reports only while the app is open.
 */

const TASK = 'bonbon-courier-location'
const MIN_GAP_MS = 9_000

/** The orders being delivered right now; the task reads it, the hook below keeps it current. */
let delivering: string[] = []
let lastSent = 0

async function report(lat: number, lng: number) {
  const now = Date.now()
  if (delivering.length === 0 || now - lastSent < MIN_GAP_MS) return
  lastSent = now
  await Promise.all(
    delivering.map(async (id) => {
      try {
        const { response } = await api.PUT('/api/orders/{id}/courier', { params: { path: { id } }, body: { lat, lng } })
        // delivered, cancelled or not ours any more: stop sending for it
        if (response.status === 404 || response.status === 409) delivering = delivering.filter((other) => other !== id)
      } catch {
        // no network: the next fix tries again
      }
    }),
  )
  if (delivering.length === 0) void stopBackground()
}

if (Platform.OS !== 'web') {
  try {
    TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
      const fix = data?.locations?.at(-1)
      if (error || !fix) return
      await report(fix.coords.latitude, fix.coords.longitude)
    })
  } catch {
    // no task manager in this runtime: the foreground watch below covers it
  }
}

async function startBackground(): Promise<boolean> {
  try {
    if (!(await TaskManager.isAvailableAsync())) return false
    if (await Location.hasStartedLocationUpdatesAsync(TASK)) return true
    await Location.startLocationUpdatesAsync(TASK, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 10_000,
      distanceInterval: 20,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      activityType: Location.ActivityType.OtherNavigation,
      foregroundService: {
        notificationTitle: 'Đang giao đơn',
        notificationBody: 'bonbon đang cho khách thấy vị trí của bạn tới khi giao xong.',
        notificationColor: '#FF8A00',
      },
    })
    return true
  } catch {
    return false
  }
}

async function stopBackground() {
  try {
    if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK)
  } catch {
    // never started
  }
}

/** Mounted once in the seller area: shares the position while any of the shop's orders is out for delivery. Renders nothing. */
export function CourierSharing() {
  const { state } = useOrderLive()
  const out = useShopOrders(['OUT_FOR_DELIVERY'], true, state === 'live')
  const ids = (out.data?.items ?? []).map((o) => o.id).filter((id): id is string => !!id)
  const key = ids.sort().join(',')

  useEffect(() => {
    delivering = key ? key.split(',') : []
    if (Platform.OS === 'web') return
    if (!key) {
      void stopBackground()
      return
    }
    let cancelled = false
    let watch: Location.LocationSubscription | null = null
    void (async () => {
      const permission = await Location.requestForegroundPermissionsAsync().catch(() => null)
      if (!permission?.granted || cancelled) return
      // the customer sees the dot at once, not after the first interval
      const last = await Location.getLastKnownPositionAsync().catch(() => null)
      if (last) {
        lastSent = 0
        void report(last.coords.latitude, last.coords.longitude)
      }
      if (await startBackground()) return
      if (cancelled) return
      watch = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: 10_000, distanceInterval: 20 }, (fix) =>
        void report(fix.coords.latitude, fix.coords.longitude),
      )
      if (cancelled) watch.remove()
    })()
    return () => {
      cancelled = true
      watch?.remove()
    }
  }, [key])

  // leaving the seller area (sign out, switch to buying) stops the sharing
  useEffect(() => () => {
    delivering = []
    void stopBackground()
  }, [])

  return null
}
