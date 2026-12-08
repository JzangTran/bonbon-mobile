import { useEffect, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useCourierTrack } from '@/entities/order'
import { Card, OsmMap, Text, spacing, useTheme } from '@/shared/ui'

const MAP_HEIGHT = 240
/** Older than this, the courier's phone has gone quiet (no signal, battery, app closed): say so instead of showing a stale dot as live. */
const STALE_MS = 60_000

type Spot = { lat: number; lng: number }

/**
 * Where the order is while it is on its way (track-order.md): the drop-off, the shop, the road and the courier as a blue dot that
 * moves as the shop's phone reports (the socket pushes each position). The road is drawn once, so the map never reloads while
 * following; the distance and time left come with each read of the track.
 */
export function CourierMapCard({ orderId }: { orderId: string }) {
  const theme = useTheme()
  const track = useCourierTrack(orderId, true)
  const data = track.data
  const now = useNow(15_000)

  // kept by value: a new object would rebuild the map page and reload it
  const [toLat, toLng, shopLat, shopLng] = [data?.destination?.lat, data?.destination?.lng, data?.shop?.lat, data?.shop?.lng]
  const destination = useMemo(() => toSpot({ lat: toLat, lng: toLng }), [toLat, toLng])
  const shop = useMemo(() => toSpot({ lat: shopLat, lng: shopLng }), [shopLat, shopLng])
  // the first road the server gave, kept so the map page is built once
  const [road, setRoad] = useState<Spot[] | null>(null)
  const path = data?.path
  if (!road && path && path.length >= 2) setRoad(path.map(toSpot).filter((p): p is Spot => p !== null))
  const route = useMemo(() => road ?? [], [road])
  const courier = toSpot(data?.courier ?? null)
  // once a position came, a missing one later means the phone went quiet (the server forgets a position after two minutes)
  const [seen, setSeen] = useState(false)
  if (courier && !seen) setSeen(true)

  if (!destination) return null
  const at = data?.courier?.at ? Date.parse(data.courier.at) : null
  const fresh = courier != null && at != null && now - at < STALE_MS

  return (
    <Card>
      <Text variant="titleSm">Người giao đang ở đâu</Text>
      <Text variant="bodySm" muted>
        {status(fresh ? courier : null, seen, data?.distanceKm, data?.durationMinutes)}
      </Text>
      <OsmMap
        lat={destination.lat}
        lng={destination.lng}
        height={MAP_HEIGHT}
        pinColor={theme.accent}
        from={shop}
        fromColor={theme.textMuted}
        route={route}
        me={courier}
        meStale={!fresh}
      />
      <View style={styles.legend}>
        <Text variant="caption" muted>
          Ghim cam là chỗ giao, ghim xám là quán{courier ? (fresh ? ', chấm xanh là người giao' : ', chấm xám nhạt là vị trí cuối của người giao') : ''}.
        </Text>
      </View>
    </Card>
  )
}

function status(courier: Spot | null, seen: boolean, distanceKm?: number | null, minutes?: number | null) {
  if (!courier) {
    return seen
      ? 'Chưa nhận được vị trí mới của người giao, có thể do mất sóng. Đơn vẫn đang trên đường tới bạn.'
      : 'Đang chờ vị trí của người giao. Đơn đã rời quán và đang trên đường tới bạn.'
  }
  if (distanceKm == null || minutes == null) return 'Người giao đang trên đường tới bạn.'
  return `Còn ${formatKm(distanceKm)} · khoảng ${Math.max(1, Math.round(minutes))} phút nữa tới`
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
  legend: { marginTop: spacing.xs },
})
