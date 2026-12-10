import { X } from 'lucide-react-native'
import { Pressable, StyleSheet, View } from 'react-native'
import { Sheet, Text, fonts, palette, radius, spacing, useTheme } from '@/shared/ui'
import { Stars } from './stars'

/** "1.234 lượt đánh giá". */
export function ratingsLabel(count: number): string {
  return `${count.toLocaleString('vi-VN')} lượt đánh giá`
}

/**
 * "Đánh giá và nhận xét" rising from the bottom (owner 2026-12-11): a close button and the title, then the average large with its
 * stars and the number of ratings, and beside it one bar per star from five down to one, as long as that star's share of all.
 */
export function RatingsSheet({
  visible,
  onClose,
  average,
  count,
  breakdown,
}: {
  visible: boolean
  onClose: () => void
  average?: number | null
  count: number
  /** Ratings per star, five stars first. */
  breakdown?: number[] | null
}) {
  const theme = useTheme()
  const rows = [5, 4, 3, 2, 1].map((star, i) => ({ star, n: breakdown?.[i] ?? 0 }))
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={styles.head}>
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng" hitSlop={8} onPress={onClose} style={styles.close}>
          <X size={22} color={theme.text} />
        </Pressable>
        <Text variant="titleSm" accessibilityRole="header" style={styles.title}>
          Đánh giá và nhận xét
        </Text>
      </View>
      <View style={styles.body}>
        <View style={styles.score}>
          <Text style={[styles.average, { color: theme.text }]}>
            {average != null ? average.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '–'}
          </Text>
          <Stars value={Math.round(average ?? 0)} size={14} />
          <Text variant="caption" muted style={styles.count}>
            {ratingsLabel(count)}
          </Text>
        </View>
        <View style={styles.bars}>
          {rows.map(({ star, n }) => (
            <View key={star} style={styles.barRow} accessible accessibilityLabel={`${star} sao: ${n} lượt`}>
              <Text variant="caption" style={styles.star}>
                {star}
              </Text>
              <View style={[styles.track, { backgroundColor: theme.surfaceStrong }]}>
                <View style={[styles.fill, { width: `${count > 0 ? (n / count) * 100 : 0}%` }]} />
              </View>
            </View>
          ))}
        </View>
      </View>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  close: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginLeft: -spacing.xs },
  title: { fontFamily: fonts.semibold },
  body: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl, paddingVertical: spacing.sm },
  score: { alignItems: 'center', gap: spacing.xs, minWidth: 96 },
  average: { fontFamily: fonts.semibold, fontSize: 44, lineHeight: 50 },
  count: { textAlign: 'center' },
  bars: { flex: 1, gap: 6 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  star: { width: 10, textAlign: 'center', fontVariant: ['tabular-nums'] },
  track: { flex: 1, height: 8, borderRadius: radius.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.full, backgroundColor: palette.amber400 },
})
