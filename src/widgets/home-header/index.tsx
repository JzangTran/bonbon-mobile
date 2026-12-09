import { Image, type ImageSource } from 'expo-image'
import { ChevronRight, BadgePercent, ChevronDown, ClipboardList, Heart, ScanLine, Search } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { AccessibilityInfo, Pressable, StyleSheet, View, type ViewStyle } from 'react-native'
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Text, fonts, radius, spacing, touchTarget, useTheme } from '@/shared/ui'

/** The round picture of the Deal HOT strip; set it here once the artwork exists (null shows a percent badge). */
const DEAL_PICTURE: ImageSource | null = null

/** The search hint types itself out, rests, erases and moves to the next phrase. */
const HINTS = ['Bạn đang thèm gì nào', 'Tìm món ăn']
const motion = { reduceMotion: ReduceMotion.System }

type Props = {
  /** Not signed in: the top row is only the sign-in button. */
  guest: boolean
  onSignIn: () => void
  /** The street of the delivery address ("130 Điện Biên Phủ"); empty asks to pick one. */
  street?: string
  onAddress: () => void
  onFavorites: () => void
  onOrders: () => void
  onScan: () => void
  onSearch: () => void
  /** The biggest discount nearby, for "Giảm đến X%"; 0 hides the strip. */
  deliveryLabel: string
  dealMaxPercent: number
  onDeals: () => void
}

/**
 * The top of the home page, on white like the merchant and console web: the address and the shortcuts (favourite shops, orders),
 * the scan button and the search, then the Deal HOT row in a bordered block.
 */
export function HomeHeader({ dealMaxPercent, onDeals, ...rest }: Props) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.top, { backgroundColor: theme.background, paddingTop: insets.top + spacing.sm }]}>
      <HomeHeaderCompact {...rest} />
      {dealMaxPercent > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Deal HOT: các quán ăn giảm đến ${dealMaxPercent}%`}
          onPress={onDeals}
          style={({ pressed }) => [styles.deal, { borderColor: theme.border, backgroundColor: pressed ? theme.surfaceSubtle : theme.surface }]}
        >
          <View style={[styles.dealPicture, { backgroundColor: theme.promoSubtle }]}>
            {DEAL_PICTURE ? (
              <Image source={DEAL_PICTURE} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
            ) : (
              <BadgePercent size={22} color={theme.promo} strokeWidth={1.75} />
            )}
          </View>
          <View style={styles.flex}>
            <Text variant="titleSm">Deal HOT</Text>
            <Text variant="bodySm" tone="secondary">
              Các quán ăn giảm đến {dealMaxPercent}%
            </Text>
          </View>
          <Nudge>
            <ChevronRight size={18} color={theme.textTertiary} strokeWidth={1.5} />
          </Nudge>
        </Pressable>
      ) : null}
    </View>
  )
}

type StickyProps = Pick<Props, 'deliveryLabel' | 'guest' | 'onSignIn' | 'street' | 'onAddress' | 'onFavorites' | 'onOrders' | 'onScan' | 'onSearch'>

/** The same header once the page has scrolled: on white, without the Deal HOT strip, which is not always there. */
export function HomeHeaderCompact({ deliveryLabel, guest, onSignIn, street, onAddress, onFavorites, onOrders, onScan, onSearch }: StickyProps) {
  const theme = useTheme()
  const soft = { backgroundColor: theme.surfaceSubtle, borderWidth: 1, borderColor: theme.border }
  return (
    <>
      <View style={styles.row}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${deliveryLabel} tới ${street ?? 'địa chỉ chưa chọn'}. Đổi địa chỉ`} onPress={onAddress} style={styles.address}>
            <Text variant="caption" muted>
              {deliveryLabel}
            </Text>
            <View style={styles.addressLine}>
              <Text variant="titleSm" numberOfLines={1} style={styles.flexShrink}>
                {street ?? 'Chọn địa chỉ giao hàng'}
              </Text>
              <ChevronDown size={18} color={theme.text} strokeWidth={1.5} />
            </View>
          </Pressable>
          {guest ? (
            <Pressable accessibilityRole="button" onPress={onSignIn} style={[styles.signIn, soft]}>
              <Text variant="bodySm" style={styles.signInText}>
                Đăng nhập
              </Text>
            </Pressable>
          ) : (
            <>
              <RoundIcon label="Quán yêu thích" onPress={onFavorites} style={soft}>
                <Heart size={20} color={theme.text} strokeWidth={1.5} />
              </RoundIcon>
              <RoundIcon label="Đơn hàng ăn uống" onPress={onOrders} style={soft}>
                <ClipboardList size={20} color={theme.text} strokeWidth={1.5} />
              </RoundIcon>
            </>
          )}
      </View>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" accessibilityLabel="Quét mã QR của quán" onPress={onScan} style={[styles.scan, soft]}>
          <ScanLine size={20} color={theme.text} strokeWidth={1.5} />
        </Pressable>
        <Pressable accessibilityRole="search" accessibilityLabel="Tìm món ăn" onPress={onSearch} style={[styles.search, soft]}>
          <Search size={18} color={theme.textMuted} />
          <TypingHint phrases={HINTS} color={theme.textMuted} />
        </Pressable>
      </View>
    </>
  )
}

function RoundIcon({ label, onPress, style, children }: { label: string; onPress: () => void; style?: ViewStyle; children: React.ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={[styles.round, style]}>
      {children}
    </Pressable>
  )
}

/**
 * A search hint that types itself: each phrase is typed letter by letter, stays a moment, is erased, then the next one comes.
 * With "reduce motion" on, the phrases simply take turns. Screen readers get the button's own label, not the moving text.
 */
function TypingHint({ phrases, color }: { phrases: string[]; color: string }) {
  const [text, setText] = useState(phrases[0])
  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const wait = (ms: number) => new Promise<void>((resolve) => (timer = setTimeout(resolve, ms)))
    const run = async () => {
      const reduce = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false)
      let index = 0
      while (!cancelled) {
        const phrase = phrases[index % phrases.length]
        if (reduce) {
          setText(phrase)
          await wait(3000)
        } else {
          for (let n = 1; n <= phrase.length && !cancelled; n++) {
            setText(phrase.slice(0, n))
            await wait(70)
          }
          await wait(1800)
          for (let n = phrase.length - 1; n >= 0 && !cancelled; n--) {
            setText(phrase.slice(0, n))
            await wait(35)
          }
          await wait(300)
        }
        index += 1
      }
    }
    void run()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [phrases])
  return (
    <Text variant="bodySm" color={color} numberOfLines={1} accessibilityElementsHidden importantForAccessibility="no">
      {text || ' '}
    </Text>
  )
}

/** Moves its child a little to the right and back, then rests: "this way". */
function Nudge({ children }: { children: React.ReactNode }) {
  const dx = useSharedValue(0)
  useEffect(() => {
    dx.value = withRepeat(
      withSequence(
        withTiming(6, { duration: 280, easing: Easing.out(Easing.quad), ...motion }),
        withTiming(0, { duration: 280, easing: Easing.in(Easing.quad), ...motion }),
        withDelay(1500, withTiming(0, { duration: 0, ...motion })),
      ),
      -1,
    )
  }, [dx])
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: dx.value }] }))
  return <Animated.View style={style}>{children}</Animated.View>
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  address: { flex: 1, minHeight: touchTarget.min, justifyContent: 'center' },
  addressLine: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  flexShrink: { flexShrink: 1 },
  flex: { flex: 1 },
  round: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  scan: { width: touchTarget.min, height: touchTarget.min, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  search: { flex: 1, height: touchTarget.min, borderRadius: radius.control, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  deal: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderRadius: radius.card, padding: spacing.md },
  signIn: { height: 40, paddingHorizontal: spacing.lg, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  signInText: { fontFamily: fonts.medium },
  dealPicture: { width: 40, height: 40, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
})
