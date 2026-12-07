import * as Location from 'expo-location'
import { useEffect, useMemo, useState } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { useDeliveryRoute, type OrderStatus } from '@/entities/order'
import { Button, Card, OsmMap, Text, spacing, useTheme } from '@/shared/ui'

const MAP_HEIGHT = 240
/** The shop still has to get the food there; before and after, the customer's position is not shared. */
const ROUTABLE: OrderStatus[] = ['CONFIRMED', 'PREPARING', 'OUT_FOR_DELIVERY']

type Spot = { lat: number; lng: number }

/**
 * The way to the customer (deliver-order.md): the shop and the customer as two pins, the road between them, how far and
 * how long. Out for delivery, the phone's position follows as a blue dot so the courier sees where they are on the road.
 */
export function DeliveryMapCard({ orderId, status }: { orderId: string; status: OrderStatus }) {
  const theme = useTheme()
  const routable = ROUTABLE.includes(status)
  const route = useDeliveryRoute(orderId, routable)
  const me = useFollowedPosition(status === 'OUT_FOR_DELIVERY')

  // the map page is rebuilt when these change, so they keep their identity while the order is open
  const points = useMemo(() => {
    const data = route.data
    return {
      customer: toSpot(data?.customer),
      shop: toSpot(data?.shop),
      path: (data?.path ?? []).map((p) => toSpot(p)).filter((p): p is Spot => p !== null),
    }
  }, [route.data])
  const { customer, shop, path } = points
  if (!routable || !customer) return null
  const { distanceKm, durationMinutes } = route.data ?? {}

  const openMaps = () =>
    void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${customer.lat},${customer.lng}&travelmode=two-wheeler`)

  return (
    <Card>
      <Text variant="titleSm">Đường đi</Text>
      {distanceKm != null && durationMinutes != null ? (
        <Text variant="bodySm" muted>
          {formatKm(distanceKm)} · khoảng {Math.max(1, Math.round(durationMinutes))} phút từ quán
        </Text>
      ) : (
        <Text variant="bodySm" muted>
          Chưa tính được đường đi, bản đồ vẫn hiện vị trí của khách.
        </Text>
      )}
      <OsmMap
        lat={customer.lat}
        lng={customer.lng}
        height={MAP_HEIGHT}
        pinColor={theme.accent}
        from={shop}
        fromColor={theme.textMuted}
        route={path}
        me={me}
      />
      <View style={styles.legend}>
        <Text variant="caption" muted>
          Ghim cam là khách, ghim xám là quán{me ? ', chấm xanh là bạn' : ''}.
        </Text>
      </View>
      <Button title="Mở trong Google Maps" variant="outline" onPress={openMaps} fullWidth />
    </Card>
  )
}

function toSpot(point?: { lat?: number; lng?: number } | null): Spot | null {
  return point?.lat != null && point.lng != null ? { lat: point.lat, lng: point.lng } : null
}

function formatKm(km: number) {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km`
}

/** The phone's position while {@code active}, updated as it moves; null when not allowed or not yet known. */
function useFollowedPosition(active: boolean): Spot | null {
  const [spot, setSpot] = useState<Spot | null>(null)
  useEffect(() => {
    if (!active) return
    let cancelled = false
    let subscription: Location.LocationSubscription | null = null
    void (async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync()
        if (!permission.granted || cancelled) return
        subscription = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, distanceInterval: 15, timeInterval: 5_000 }, (fix) =>
          setSpot({ lat: fix.coords.latitude, lng: fix.coords.longitude }),
        )
        if (cancelled) subscription.remove()
      } catch {
        // no position: the map still shows the shop, the customer and the road
      }
    })()
    return () => {
      cancelled = true
      subscription?.remove()
    }
  }, [active])
  return active ? spot : null
}

const styles = StyleSheet.create({
  legend: { marginTop: spacing.xs },
})
