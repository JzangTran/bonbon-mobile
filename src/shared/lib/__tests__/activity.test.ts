import { api } from '@/shared/api'
import { flush, impressionTracker, track } from '../activity'

jest.mock('@/shared/api', () => ({ api: { POST: jest.fn() } }))
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'))

const post = api.POST as unknown as jest.Mock
const reply = (status: number) => post.mockResolvedValueOnce({ response: { ok: status < 300, status } })
const sentEvents = (call: number) => post.mock.calls[call][1].body.events as { type: string }[]

beforeEach(async () => {
  post.mockReset()
  // empty whatever an earlier test left
  post.mockResolvedValue({ response: { ok: true, status: 200 } })
  await flush()
  post.mockReset()
})

test('sends waiting events with the device and session, then forgets them', async () => {
  track({ type: 'APP_OPEN' })
  track({ type: 'SEARCH', query: 'bún bò', resultCount: 3 })
  reply(200)
  await flush()
  expect(post).toHaveBeenCalledWith('/api/activity/events', expect.anything())
  const body = post.mock.calls[0][1].body
  expect(body.deviceId).toMatch(/^[0-9a-f-]{36}$/)
  expect(body.sessionId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4/)
  expect(sentEvents(0).map((e) => e.type)).toEqual(['APP_OPEN', 'SEARCH'])
  await flush()
  expect(post).toHaveBeenCalledTimes(1)
})

test('keeps events when the server is busy or the phone is offline, drops them when refused as malformed', async () => {
  track({ type: 'APP_OPEN' })
  reply(503)
  await flush()
  post.mockRejectedValueOnce(new Error('offline'))
  await flush()
  reply(400)
  await flush()
  expect(post).toHaveBeenCalledTimes(3)
  expect(sentEvents(2)).toHaveLength(1)
  await flush()
  expect(post).toHaveBeenCalledTimes(3)
})

test('a list reports each item once, together, a second after it was seen', async () => {
  jest.useFakeTimers()
  const list = impressionTracker('HOME')
  list.reset({ lat: 10.8, lng: 106.7 })
  list.seen('shop-1', 0)
  list.seen('shop-1', 0)
  list.seen('shop-2', 1, 'dish-9')
  jest.advanceTimersByTime(1000)
  jest.useRealTimers()
  reply(200)
  await flush()
  expect(sentEvents(0)).toEqual([
    expect.objectContaining({
      type: 'IMPRESSION',
      surface: 'HOME',
      lat: 10.8,
      items: [
        { shopId: 'shop-1', dishId: undefined, position: 0 },
        { shopId: 'shop-2', dishId: 'dish-9', position: 1 },
      ],
    }),
  ])
})
