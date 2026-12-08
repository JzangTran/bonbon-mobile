import AsyncStorage from '@react-native-async-storage/async-storage'
import { AppState, type AppStateStatus } from 'react-native'
import { api } from '@/shared/api'
import type { components } from '@/shared/api/generated/schema'

/**
 * What the customer does in the app (searches, what a list showed, shops and dishes opened, cart changes), sent to
 * POST /api/activity/events so the platform learns when people look for what and can order lists for them.
 *
 * Events wait in memory and go in batches: at 20 events, every 30 seconds, and when the app goes to the background.
 * A batch that cannot be sent (offline, server busy) is kept for the next try, up to 200 events; one the server refuses
 * as malformed is dropped. Tracking never throws and never blocks the screen that calls it.
 */

export type ActivityEvent = Omit<components['schemas']['ActivityEvent'], 'at'>
export type ActivitySurface = NonNullable<ActivityEvent['surface']>

const DEVICE_KEY = 'bonbon.device-id'
const BATCH_SIZE = 20
const MAX_BATCH = 50
const MAX_QUEUED = 200
const FLUSH_EVERY_MS = 30_000
/** After this long in the background, coming back starts a new session (and counts as opening the app). */
const SESSION_GAP_MS = 30 * 60_000

type Queued = components['schemas']['ActivityEvent']

let queue: Queued[] = []
let deviceId: Promise<string> | null = null
let sessionId = uuid()
let backgroundSince: number | null = null
let timer: ReturnType<typeof setInterval> | null = null
let sending = false
let started = false

/** Records one event now. Safe to call anywhere, before or after {@link startActivity}. */
export function track(event: ActivityEvent) {
  queue.push({ ...event, at: new Date().toISOString() })
  if (queue.length > MAX_QUEUED) queue = queue.slice(queue.length - MAX_QUEUED)
  if (queue.length >= BATCH_SIZE) void flush()
}

/** Starts the batching and the session clock; called once when the app starts. Returns a stop function. */
export function startActivity(): () => void {
  if (started) return () => undefined
  started = true
  track({ type: 'APP_OPEN' })
  timer = setInterval(() => void flush(), FLUSH_EVERY_MS)
  const subscription = AppState.addEventListener('change', onAppState)
  return () => {
    started = false
    subscription.remove()
    if (timer) clearInterval(timer)
    timer = null
  }
}

function onAppState(state: AppStateStatus) {
  if (state === 'active') {
    if (backgroundSince !== null && Date.now() - backgroundSince > SESSION_GAP_MS) {
      void flush().then(() => {
        sessionId = uuid()
        track({ type: 'APP_OPEN' })
      })
    }
    backgroundSince = null
  } else if (backgroundSince === null) {
    backgroundSince = Date.now()
    void flush()
  }
}

/** Sends what is waiting; exported for tests and for screens that want it out now. */
export async function flush(): Promise<void> {
  if (sending || queue.length === 0) return
  sending = true
  const batch = queue.slice(0, MAX_BATCH)
  try {
    const { response } = await api.POST('/api/activity/events', {
      body: { deviceId: await device(), sessionId, events: batch },
    })
    // sent, or refused as malformed (400): either way these are done; busy or broken server: keep them for the next try
    if (response.ok || response.status === 400) queue = queue.slice(batch.length)
  } catch {
    // offline: keep them
  } finally {
    sending = false
  }
  if (queue.length >= BATCH_SIZE) void flush()
}

/** A random id kept on the phone from the first launch: tells one install's visits apart without any hardware id. */
function device(): Promise<string> {
  deviceId ??= AsyncStorage.getItem(DEVICE_KEY)
    .then(async (stored) => {
      if (stored) return stored
      const fresh = uuid()
      await AsyncStorage.setItem(DEVICE_KEY, fresh)
      return fresh
    })
    .catch(() => uuid())
  return deviceId
}

function uuid(): string {
  const bytes = new Uint8Array(16)
  const crypto = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto
  if (crypto?.getRandomValues) crypto.getRandomValues(bytes)
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * Records each list item the first time it is on screen, for FlatList's onViewableItemsChanged, as one IMPRESSION a second
 * later (so a fast scroll is one event, not twenty). {@code reset} starts over, e.g. when the list is refiltered or the delivery point
 * moves, and takes the point the list is now for.
 */
export function impressionTracker(surface: ActivitySurface) {
  let where: { lat: number; lng: number } | null = null
  const seen = new Set<string>()
  let pending: { shopId: string; dishId?: string; position: number }[] = []
  let timeout: ReturnType<typeof setTimeout> | null = null
  const send = () => {
    timeout = null
    if (pending.length === 0) return
    track({ type: 'IMPRESSION', surface, items: pending.slice(0, MAX_BATCH), lat: where?.lat, lng: where?.lng })
    pending = []
  }
  return {
    seen(shopId: string, position: number, dishId?: string) {
      const key = `${shopId}:${dishId ?? ''}`
      if (seen.has(key)) return
      seen.add(key)
      pending.push({ shopId, dishId, position })
      timeout ??= setTimeout(send, 1000)
    },
    reset(point: { lat: number; lng: number } | null) {
      seen.clear()
      where = point
    },
  }
}
