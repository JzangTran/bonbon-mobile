import { Check, LocateFixed } from 'lucide-react-native'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCourierTrack, type OrderDetail, type OrderStatus } from '@/entities/order'
import { formatTime } from '@/shared/lib/format'
import { OsmMap, Text, fonts, overlayShadow, radius, spacing, useTheme } from '@/shared/ui'
import { orderCopy } from './order-copy'

/** Older than this, the courier's phone has gone quiet (no signal, battery, app closed): the dot turns grey instead of passing as live. */
const STALE_MS = 60_000
const DOT = 26
/** The share of the screen the sheet takes; the rest above it is map. */
const SHEET = 0.56

type Spot = { lat: number; lng: number }

const STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'PLACED', label: 'Đặt đơn' },
  { key: 'CONFIRMED', label: 'Quán nhận' },
  { key: 'PREPARING', label: 'Chuẩn bị' },
  { key: 'OUT_FOR_DELIVERY', label: 'Đang giao' },
  { key: 'DELIVERED', label: 'Đã giao' },
]

/** The statuses this screen is for: from the shop seeing the order until it arrives. */
export const TRACKED: OrderStatus[] = ['PLACED', 'CONFIRMED', 'PREPARING', 'OUT_FOR_DELIVERY']

/**
 * Following an order that is on its way to the customer (track-order.md): the map fills the screen (the shop, the drop-off, the road
 * and, once it has left, the courier) and a sheet over its lower part holds the steps as circles joined by dashed lines, with the
 * time of each under it, what is happening now, the actions, and the rest of the order further down.
 */
export function OrderTracking({ order, status, notice, actions, details }: {
  order: OrderDetail
  status: OrderStatus
  /** late, or a problem the shop reported */
  notice?: ReactNode
  actions: ReactNode
  details: ReactNode
}) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const map = useOrderMap(order.id!, status)
  // frame the courier with the shop and the drop-off when they first show up (one more step), and whenever the customer asks
  const [asked, setAsked] = useState(0)
  const fitSeq = asked + (map.courier ? 1 : 0)
  // the sheet covers the lower part of the map; the pins are framed above it
  const sheetHeight = Math.round(height * SHEET)
  const { now, next } = orderCopy(status, order.delivery?.address)
  const reachedAt = useMemo(() => {
    const at: Partial<Record<OrderStatus, string>> = { PLACED: order.placedAt }
    for (const step of order.timeline ?? []) if (step.to && step.at) at[step.to] = step.at
    return at
  }, [order.placedAt, order.timeline])
  const reached = STEPS.findIndex((s) => s.key === status)

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      {map.destination ? (
        <View style={StyleSheet.absoluteFill}>
          <OsmMap
            lat={map.destination.lat}
            lng={map.destination.lng}
            height={height}
            pinColor={theme.accent}
            from={map.shop}
            fromColor={theme.textMuted}
            route={map.route}
            me={map.courier}
            meStale={!map.fresh}
            coveredBottom={sheetHeight}
            fitSeq={fitSeq}
          />
        </View>
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.surfaceMuted }]} />
      )}
      {map.destination ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Xem toàn bộ đường đi"
          onPress={() => setAsked((n) => n + 1)}
          style={[styles.fit, overlayShadow, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <LocateFixed size={20} color={theme.text} strokeWidth={1.5} />
        </Pressable>
      ) : null}

      <View style={[styles.sheet, overlayShadow, { backgroundColor: theme.surface, height: sheetHeight }]}>
        <View style={[styles.handle, { backgroundColor: theme.border }]} />
        <ScrollView contentContainerStyle={[styles.sheetBody, { paddingBottom: spacing.xl + insets.bottom }]} showsVerticalScrollIndicator={false}>
          <View style={styles.head}>
            <Text variant="title2" accessibilityLiveRegion="polite">
              {now}
            </Text>
            <Text variant="bodySm" tone="secondary">
              {order.shop?.name} · Đơn #{order.number}
            </Text>
          </View>

          <View accessible accessibilityRole="progressbar" accessibilityLabel={`Bước ${reached + 1} trên ${STEPS.length}: ${STEPS[reached]?.label}`} style={styles.steps}>
            {STEPS.map((step, i) => {
              const done = i < reached
              const current = i === reached
              return (
                <View key={step.key} style={styles.step}>
                  <View style={styles.rail}>
                    <Dashes visible={i > 0} color={i <= reached ? theme.accent : theme.borderInput} />
                    <View
                      style={[
                        styles.dot,
                        done
                          ? { backgroundColor: theme.accent, borderColor: theme.accent }
                          : current
                            ? { backgroundColor: theme.surface, borderColor: theme.accent }
                            : { backgroundColor: theme.surface, borderColor: theme.borderInput },
                      ]}
                    >
                      {done ? <Check size={14} color={theme.onAccent} strokeWidth={3} /> : null}
                      {current ? <View style={[styles.core, { backgroundColor: theme.accent }]} /> : null}
                    </View>
                    <Dashes visible={i < STEPS.length - 1} color={i < reached ? theme.accent : theme.borderInput} />
                  </View>
                  <Text variant="caption" numberOfLines={1} tone={i <= reached ? 'default' : 'tertiary'} style={current ? styles.currentLabel : undefined}>
                    {step.label}
                  </Text>
                  <Text variant="caption" tone="tertiary">
                    {i <= reached && reachedAt[step.key] ? formatTime(reachedAt[step.key]) : ' '}
                  </Text>
                </View>
              )
            })}
          </View>

          {status === 'OUT_FOR_DELIVERY' ? (
            <Text variant="body" style={styles.eta}>
              {map.line}
            </Text>
          ) : null}
          <Text tone="secondary">{next}</Text>
          {notice}
          <View style={styles.actions}>{actions}</View>
          {details}
        </ScrollView>
      </View>
    </View>
  )
}

/** A dashed half of the line between two circles (plain Views: a dashed border is unreliable on Android). */
function Dashes({ visible, color }: { visible: boolean; color: string }) {
  return (
    <View style={styles.dashes}>
      {visible ? Array.from({ length: 6 }, (_, i) => <View key={i} style={[styles.dash, { backgroundColor: color }]} />) : null}
    </View>
  )
}

/**
 * What the map needs: the drop-off and the shop (kept by value, a new object would reload the map page), the road as first given,
 * and the courier once the order has left, faded when its position is old. `line` is the sentence over the map.
 */
function useOrderMap(orderId: string, status: OrderStatus) {
  const track = useCourierTrack(orderId, true)
  const data = track.data
  const now = useNow(15_000)
  const [toLat, toLng, shopLat, shopLng] = [data?.destination?.lat, data?.destination?.lng, data?.shop?.lat, data?.shop?.lng]
  const destination = useMemo(() => toSpot({ lat: toLat, lng: toLng }), [toLat, toLng])
  const shop = useMemo(() => toSpot({ lat: shopLat, lng: shopLng }), [shopLat, shopLng])
  const [road, setRoad] = useState<Spot[] | null>(null)
  const path = data?.path
  if (!road && path && path.length >= 2) setRoad(path.map(toSpot).filter((p): p is Spot => p !== null))
  const route = useMemo(() => road ?? [], [road])
  const courier = status === 'OUT_FOR_DELIVERY' ? toSpot(data?.courier ?? null) : null
  // once a position came, a missing one later means the phone went quiet (the server forgets a position after two minutes)
  const [seen, setSeen] = useState(false)
  if (courier && !seen) setSeen(true)
  const at = data?.courier?.at ? Date.parse(data.courier.at) : null
  const fresh = courier != null && at != null && now - at < STALE_MS

  let line = 'Đang chờ vị trí của người giao.'
  if (fresh && data?.distanceKm != null && data.durationMinutes != null) {
    line = `Còn ${formatKm(data.distanceKm)} · khoảng ${Math.max(1, Math.round(data.durationMinutes))} phút nữa tới`
  } else if (fresh) {
    line = 'Người giao đang trên đường tới bạn.'
  } else if (seen) {
    line = 'Chưa nhận được vị trí mới của người giao, có thể do mất sóng.'
  }
  return { destination, shop, route, courier, fresh, line }
}

function useNow(everyMs: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(timer)
  }, [everyMs])
  return now
}

function toSpot(point?: { lat?: number; lng?: number } | null): Spot | null {
  return point?.lat != null && point.lng != null ? { lat: point.lat, lng: point.lng } : null
}

function formatKm(km: number) {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km`
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: radius.full, marginTop: spacing.sm },
  sheetBody: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.md },
  fit: { position: 'absolute', top: spacing.md, left: spacing.md, width: 40, height: 40, borderRadius: radius.control, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  head: { gap: spacing.xs },
  steps: { flexDirection: 'row' },
  step: { flex: 1, alignItems: 'center', gap: 2 },
  rail: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', marginBottom: spacing.xs },
  dashes: { flex: 1, flexDirection: 'row', justifyContent: 'space-evenly', overflow: 'hidden' },
  dash: { width: 3, height: 2, borderRadius: 1 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  core: { width: 10, height: 10, borderRadius: 5 },
  currentLabel: { fontFamily: fonts.semibold },
  eta: { fontFamily: fonts.semibold },
  actions: { gap: spacing.sm },
})
