import { TicketPercent } from 'lucide-react-native'
import { Pressable, StyleSheet, View } from 'react-native'
import { formatVnd } from '@/shared/lib/format'
import { Text, fonts, spacing, useTheme } from '@/shared/ui'

/** A light grey for the line under a deal (owner 2026-12-10). */
const CONDITION = '#9E9E9E'

type Deal = { discountType?: string; discountValue?: number; maxDiscount?: number | null; minOrderValue?: number | null }

/** "Giảm 10%" or "Giảm 20.000 ₫". */
function title(deal: Deal): string {
  return deal.discountType === 'PERCENT' ? `Giảm ${deal.discountValue ?? 0}%` : `Giảm ${formatVnd(deal.discountValue ?? 0)}`
}

/** "Đơn hàng từ 40.000 ₫, giảm tối đa 20.000 ₫", cut short with … on the chip. */
export function dealCondition(deal: Deal): string {
  const parts = [deal.minOrderValue ? `Đơn hàng từ ${formatVnd(deal.minOrderValue)}` : 'Mọi đơn hàng']
  if (deal.maxDiscount) parts.push(`giảm tối đa ${formatVnd(deal.maxDiscount)}`)
  return parts.join(', ')
}

/**
 * One of a shop's deals, as a chip in a sideways row (owner 2026-12-10): white with a grey border, an orange square with a white
 * ticket, the discount in bold and its condition in light grey under it. The same on the home page cards and the shop page.
 */
export function DealChip({ deal, onPress, label }: { deal: Deal; onPress: () => void; label?: string }) {
  const theme = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? `${title(deal)}, ${dealCondition(deal)}`}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: theme.surface, borderColor: theme.border }]}
    >
      <View style={[styles.icon, { backgroundColor: theme.accent }]}>
        <TicketPercent size={14} color="#FFFFFF" strokeWidth={2} />
      </View>
      <View style={styles.flex}>
        <Text variant="caption" color={theme.text} numberOfLines={1} style={styles.title}>
          {title(deal)}
        </Text>
        <Text color={CONDITION} numberOfLines={1} style={styles.condition}>
          {dealCondition(deal)}
        </Text>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, width: 200, height: 46, paddingHorizontal: spacing.sm, borderRadius: 10, borderWidth: 1 },
  icon: { width: 24, height: 24, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.semibold },
  condition: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 14 },
})
