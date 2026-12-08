import { StyleSheet, View } from 'react-native'
import type { OrderStatus } from '@/entities/order'
import { formatDateTime } from '@/shared/lib/format'
import { Card, Text, radius, spacing, useTheme } from '@/shared/ui'
import { orderCopy } from './order-copy'

const STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'PLACED', label: 'Đặt đơn' },
  { key: 'CONFIRMED', label: 'Quán nhận' },
  { key: 'PREPARING', label: 'Chuẩn bị' },
  { key: 'OUT_FOR_DELIVERY', label: 'Đang giao' },
  { key: 'DELIVERED', label: 'Đã giao' },
]

/**
 * The top of an order: where it is (five steps), what is happening now, and what comes next or what the customer can do. Ended
 * orders (cancelled, rejected, not delivered) show no steps, only what it means for them.
 */
export function OrderNow({ status, address, payExpiresAt }: { status: OrderStatus; address?: string; payExpiresAt?: string }) {
  const theme = useTheme()
  const { now, next, tone } = orderCopy(status, address, payExpiresAt ? formatDateTime(payExpiresAt) : undefined)
  const reached = STEPS.findIndex((s) => s.key === status)
  const ended = ['CANCELLED', 'REJECTED', 'NOT_DELIVERED'].includes(status)
  const fill = tone === 'success' ? theme.success : tone === 'danger' ? theme.danger : theme.accent
  return (
    <Card>
      {!ended && status !== 'PENDING_PAYMENT' ? (
        <View accessible accessibilityRole="progressbar" accessibilityLabel={`Bước ${reached + 1} trên ${STEPS.length}: ${STEPS[reached]?.label}`} style={styles.track}>
          {STEPS.map((s, i) => (
            <View key={s.key} style={styles.segment}>
              <View style={[styles.bar, { backgroundColor: i <= reached ? fill : theme.surfaceStrong }]} />
              <Text variant="caption" tone={i === reached ? 'default' : 'tertiary'} numberOfLines={1}>
                {s.label}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <View accessibilityLiveRegion="polite" style={styles.copy}>
        <Text variant="title3" color={tone === 'danger' ? theme.onDangerSubtle : undefined}>
          {now}
        </Text>
        <Text tone="secondary">{next}</Text>
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', gap: spacing.xs },
  segment: { flex: 1, gap: spacing.xs },
  bar: { height: 4, borderRadius: radius.full },
  copy: { gap: spacing.xs },
})
