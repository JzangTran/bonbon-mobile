import { useRouter } from 'expo-router'
import { ShoppingBag } from 'lucide-react-native'
import { useEffect } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCart } from '@/entities/cart'
import { formatVnd } from '@/shared/lib/format'
import { Text, fonts, radius, spacing, touchTarget, useTheme } from '@/shared/ui'

/**
 * A bar pinned above the bottom edge while the cart has dishes: count, total, and the way to checkout. {@code docked} (the shop
 * page, owner 2026-12-10): a full-width white strip along the bottom with a soft shadow on top, holding one orange button,
 * "Giỏ hàng · 1 món" on the left and the total on the right.
 */
export function CartBar({ docked = false }: { docked?: boolean }) {
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const { totals, shop } = useCart()
  if (totals.count === 0) return null
  const label = `Xem giỏ hàng, ${totals.count} món, ${formatVnd(totals.itemsTotal)}`
  if (docked) return <Dock label={label} count={totals.count} total={totals.itemsTotal} onPress={() => router.push('/customer/cart')} bottom={insets.bottom} />
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push('/customer/cart')} style={[styles.bar, { backgroundColor: theme.text }]}>
        <ShoppingBag size={20} color={theme.background} />
        <View style={styles.flex}>
          <Text variant="bodySm" color={theme.background} numberOfLines={1}>
            {shop?.name}
          </Text>
          <Text variant="caption" color={theme.background}>
            {totals.count} món
          </Text>
        </View>
        <Text variant="titleSm" color={theme.background} style={styles.money}>
          {formatVnd(totals.itemsTotal)}
        </Text>
      </Pressable>
    </View>
  )
}

/** The shop page's strip: it rises from below the screen when the first dish goes in (owner 2026-12-10). */
function Dock({ label, count, total, onPress, bottom }: { label: string; count: number; total: number; onPress: () => void; bottom: number }) {
  const theme = useTheme()
  const rise = useSharedValue(0)
  useEffect(() => {
    rise.set(withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System }))
  }, [rise])
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - rise.value) * 120 }] }))
  return (
    <Animated.View style={[styles.dock, { backgroundColor: theme.surface, paddingBottom: bottom + spacing.md }, style]}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.button, { backgroundColor: theme.accent }]}>
        <Text color="#FFFFFF" numberOfLines={1} style={[styles.flex, styles.strong]}>
          Giỏ hàng · {count} món
        </Text>
        <Text color="#FFFFFF" style={[styles.strong, styles.money]}>
          {formatVnd(total)}
        </Text>
      </Pressable>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.lg, right: spacing.lg, bottom: spacing.lg },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget.large, paddingHorizontal: spacing.xl, borderRadius: radius.md },
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: -2 },
    elevation: 8,
  },
  button: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, height: touchTarget.large, paddingHorizontal: spacing.xl, borderRadius: radius.full },
  flex: { flex: 1 },
  strong: { fontFamily: fonts.semibold },
  money: { fontVariant: ['tabular-nums'] },
})
