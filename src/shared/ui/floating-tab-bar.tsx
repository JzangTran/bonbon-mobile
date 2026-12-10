import type { ComponentProps } from 'react'
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native'
import { Tabs } from 'expo-router'
import Animated, { makeMutable, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Text } from './text'
import { useTheme } from './theme'
import { fonts, radius, shadows } from './tokens'

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0]

const BAR_HEIGHT = 56
/** Icon size of every tab bar; the label under it stays a fixed 9 pt whatever the icon (owner 2026-11-19, 2026-12-10). */
export const TAB_ICON = 24
const ICON = TAB_ICON
const SLIDE_MS = 220
/** Pixels of scroll in one direction before the bar reacts, so a resting finger does not make it flicker. */
const SCROLL_SLOP = 4

/** How far the bar has slid away (0 shown, 1 hidden) and its height: a screen that follows it, like the cart bar on Home, reads these. */
const wanted = makeMutable(0)
export const tabBarMotion = { hidden: makeMutable(0), height: makeMutable(0), wanted }
const lastY = makeMutable(0)

function slideTabBar(to: 0 | 1) {
  'worklet'
  if (wanted.value === to) return
  wanted.value = to
  tabBarMotion.hidden.value = withTiming(to, { duration: SLIDE_MS })
}

/** Call from a scroll handler (screen with `tabBarStyle: { position: 'absolute' }`): down hides the bar, up brings it back. */
export function tabBarFollowScroll(y: number, end: number) {
  'worklet'
  if (y <= 0) {
    lastY.value = 0
    slideTabBar(0)
    return
  }
  // the bounce at the bottom of the list scrolls backwards by itself
  if (y >= end) {
    lastY.value = end
    return
  }
  const delta = y - lastY.value
  if (Math.abs(delta) < SCROLL_SLOP) return
  lastY.value = y
  slideTabBar(delta > 0 ? 1 : 0)
}

/** The bar must never stay away when its screen is left. */
export function showTabBar() {
  slideTabBar(0)
}

/**
 * The tab bar (design v6.1, after Teams mobile): a flat white bar with a soft shadow on top; one item per tab, a 24 pt icon with its
 * name in a fixed 9 pt under it, so the icon leads and the label only confirms. Idle tabs in a light grey, the current one in the
 * text colour, its icon filled (owner 2026-12-10); choosing a tab gives its icon a quick little wiggle. It sits in the layout (not over the content), so screens need no extra bottom padding. A screen hides it the usual
 * way, with `tabBarStyle: { display: 'none' }`, and a tab with `href: null` is not a tab. With `tabBarStyle: { position: 'absolute' }`
 * it floats over the screen instead, which can then slide it away while scrolling (tabBarFollowScroll).
 */
/** White on the orange round button: the owner's choice for the one call to action of the bar (2026-12-07). */
const ON_ROUND = '#FFFFFF'
const ROUND = 52

export function FloatingTabBar({ state, descriptors, emitter, navigateToTab, prominent }: TabBarProps & {
  /** The route drawn as a round orange button in the middle of the bar instead of an ordinary tab. */
  prominent?: string
}) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const focusedStyle = StyleSheet.flatten(descriptors[state.routes[state.index].key]?.options.tabBarStyle) as ViewStyle | undefined
  // the round button stands half above the bar, so the bar slides that much further to take it along
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: tabBarMotion.hidden.value * (tabBarMotion.height.value + (prominent ? ROUND / 2 : 0)) }] }))
  if (focusedStyle?.display === 'none') return null

  return (
    <Animated.View
      onLayout={(e) => tabBarMotion.height.set(e.nativeEvent.layout.height)}
      style={[styles.wrap, focusedStyle?.position === 'absolute' ? styles.floating : undefined, { backgroundColor: theme.surface, paddingBottom: Math.max(insets.bottom, 8) }, slide]}
    >
      <View accessibilityRole="tablist" style={styles.bar}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key]
          const href = (options as { href?: string | null }).href
          if (href === null || !options.tabBarIcon) return null
          const focused = state.index === index
          const title = typeof options.title === 'string' ? options.title : route.name
          const label = options.tabBarAccessibilityLabel ?? title
          const color = focused ? theme.text : theme.textTertiary
          const badge = options.tabBarBadge
          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
            if (!focused && !event.defaultPrevented) navigateToTab(route.key)
          }
          if (route.name === prominent) {
            return <RoundItem key={route.key} label={label} icon={options.tabBarIcon({ focused, color: ON_ROUND, size: ICON })} onPress={onPress} />
          }
          return (
            <TabItem
              key={route.key}
              label={label}
              title={title}
              focused={focused}
              color={color}
              badge={badge}
              icon={options.tabBarIcon({ focused, color, size: ICON })}
              onPress={onPress}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
            />
          )
        })}
      </View>
    </Animated.View>
  )
}

/** The middle button: an orange circle raised a little above the bar, its icon white; no name under it (owner 2026-12-10), the screen reader still hears it. */
function RoundItem({ label, icon, onPress }: { label: string; icon: React.ReactNode; onPress: () => void }) {
  const theme = useTheme()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.item}>
      {({ pressed }) => (
        <>
          <View style={[styles.round, shadows.raised, { backgroundColor: pressed ? theme.accentPressed : theme.accent }]}>{icon}</View>
        </>
      )}
    </Pressable>
  )
}

function TabItem({ label, title, focused, color, badge, icon, onPress, onLongPress }: {
  label: string
  title: string
  focused: boolean
  color: string
  badge: string | number | undefined
  icon: React.ReactNode
  onPress: () => void
  onLongPress: () => void
}) {
  const theme = useTheme()
  const turn = useSharedValue(0)
  const wiggle = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }, { scale: 1 + Math.abs(turn.value) / 150 }] }))
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      onPress={() => {
        if (!focused) turn.set(withSequence(withTiming(-12, { duration: 70 }), withTiming(9, { duration: 90 }), withTiming(-4, { duration: 80 }), withTiming(0, { duration: 80 })))
        onPress()
      }}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.item, pressed && !focused && styles.pressed]}
    >
      <Animated.View style={wiggle}>
        {icon}
        {badge !== undefined && badge !== '' ? (
          <View style={[styles.badge, { backgroundColor: theme.danger }]}>
            <Text variant="caption" color={theme.onDanger} allowFontScaling={false} style={styles.badgeText}>
              {String(badge)}
            </Text>
          </View>
        ) : null}
      </Animated.View>
      <Text variant="caption" color={color} numberOfLines={1} allowFontScaling={false} style={[styles.label, focused && styles.labelOn]}>
        {title}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  // a soft shadow along the top edge instead of a line (owner 2026-12-10)
  wrap: { paddingHorizontal: 4, paddingTop: 4, shadowColor: '#000000', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: -2 }, elevation: 8 },
  floating: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  bar: { height: BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  item: { flex: 1, height: BAR_HEIGHT - 8, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontSize: 9, lineHeight: 11, letterSpacing: 0.1 },
  labelOn: { fontFamily: fonts.semibold },
  pressed: { opacity: 0.7 },
  round: { width: ROUND, height: ROUND, borderRadius: ROUND / 2, marginTop: -ROUND / 2, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -6, right: -12, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 14 },
})
