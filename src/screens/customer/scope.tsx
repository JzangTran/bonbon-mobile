import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { ChevronLeft, Search, X } from 'lucide-react-native'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native'
import Animated, { Extrapolation, interpolate, runOnJS, useAnimatedReaction, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useDeliveryPoint } from '@/entities/address'
import { NO_FILTERS, useFavoriteShops, useGuestHiddenShops, useHomeFeed, type FeedCard, type HomeFilters } from '@/entities/feed'
import { useSession } from '@/entities/session'
import { problemMessage } from '@/shared/api'
import { EmptyState, Notice, Text, fonts, palette, radius, spacing, useTheme } from '@/shared/ui'
import { CartBar } from '@/widgets/cart-bar'
import { ShopFeedCard, ShopFeedSkeleton } from '@/widgets/shop-feed-card'
import { CategoryStrip } from './category-strip'
import { FilterBar, FilterSheets, type FilterPanel } from './home-filters'

type Kind = 'nearby' | 'famous' | 'deals' | 'group'

const SCOPES: Record<Kind, { title: string; empty: string; fixed: Partial<HomeFilters>; deals?: boolean; band?: string; ink?: string }> = {
  nearby: { title: 'Gần tôi', empty: 'Chưa có quán nào gần bạn', fixed: { nearby: true } },
  // yellow, too light for white: the title and the arrow go dark on it
  famous: { title: 'Quán trứ danh', empty: 'Chưa có quán nào từ 4.4 sao', fixed: { highlyRated: true }, band: '#FFC83D', ink: '#242424' },
  // shops with a discounted dish, biggest discount first
  deals: { title: 'Vùng deal siêu đậm', empty: 'Chưa có quán nào đang giảm giá', fixed: {}, deals: true, band: '#7CC47C' },
  // every shop that delivers here, to start a group order at (only shops an order can go to, never the out-of-area ones)
  group: { title: 'Đặt đơn nhóm', empty: 'Chưa có quán nào giao tới đây', fixed: {}, band: '#E8505B' },
}
const HEADER = 48
const ICON = 40
/** the band behind the title and the search bar (owner 2026-12-10); the deals page has a light green one */
const BLUE = palette.blue['90']
const WHITE = '#FFFFFF'

/**
 * A scope tile on the home page (Gần tôi, Quán trứ danh, Vùng deal siêu đậm, Đặt đơn nhóm) opens its shops here, sliding in from the right (owner 2026-12-10): a
 * blue band with the back arrow, the title and a search field that narrows the list as you type, the display categories, the row of
 * filters, then the shops. The band scrolls away; a white header takes its place, with a search button that opens out into a field
 * across it, and past the filters the row of filters stays under it.
 */
export default function ScopeScreen() {
  const theme = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { kind } = useLocalSearchParams<{ kind?: string }>()
  const scope = SCOPES[kind === 'famous' || kind === 'deals' || kind === 'group' ? kind : 'nearby']
  const { session } = useSession()
  const point = useDeliveryPoint(!!session)
  const guestHidden = useGuestHiddenShops()
  const [filters, setFilters] = useState<HomeFilters>(NO_FILTERS)
  const [panel, setPanel] = useState<FilterPanel | null>(null)
  // one search for the page: typed in the bar under the title, or in the header once scrolled; the list narrows as you type
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300)
    return () => clearTimeout(timer)
  }, [text])
  const feed = useHomeFeed({ position: point.position, filters: { ...filters, ...scope.fixed }, guestHidden: session ? [] : (guestHidden.data ?? []), query, deals: scope.deals })
  const favorites = useFavoriteShops(null, !!session)
  const favoriteIds = useMemo(() => new Set((favorites.data ?? []).map((c) => c.shop.id)), [favorites.data])
  // nobody delivers here: the home page still shows the nearest shops to look at, a scope page shows none
  const outOfArea = feed.data?.pages[0]?.outOfArea === true
  const cards = useMemo(() => (outOfArea ? [] : (feed.data?.pages.flatMap((p) => p.items) ?? [])), [feed.data, outOfArea])
  const ink = scope.ink ?? WHITE

  const list = useRef<FlatList<FeedCard>>(null)
  const scrollY = useSharedValue(0)
  const searchBottom = useSharedValue(0)
  const barTop = useSharedValue(0)
  const rowHeight = useSharedValue(0)
  const [compact, setCompact] = useState(false)
  const [stuck, setStuck] = useState(false)
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y
    },
  })
  useAnimatedReaction(
    () => searchBottom.value > 0 && scrollY.value > searchBottom.value - rowHeight.value,
    (on, before) => {
      if (on !== before) runOnJS(setCompact)(on)
    },
  )
  useAnimatedReaction(
    () => barTop.value > 0 && scrollY.value > barTop.value - rowHeight.value,
    (on, before) => {
      if (on !== before) runOnJS(setStuck)(on)
    },
  )
  const compactStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [searchBottom.value - rowHeight.value - 40, searchBottom.value - rowHeight.value], [0, 1], Extrapolation.CLAMP),
  }))

  // the search button of the white header opens out into a field across the whole of it, over the back arrow and the title
  const [open, setOpen] = useState(false)
  const progress = useSharedValue(0)
  const toggle = (next: boolean) => {
    setOpen(next)
    progress.set(withTiming(next ? 1 : 0, { duration: 220 }))
  }
  const fieldStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scaleX: interpolate(progress.value, [0, 1], [0.15, 1], Extrapolation.CLAMP) }],
  }))

  /** New results start at the row of filters, not somewhere down a list that is no longer there. */
  const applyFilters = (next: HomeFilters) => {
    setFilters(next)
    const top = barTop.get() - rowHeight.get()
    if (scrollY.get() > top) list.current?.scrollToOffset({ offset: top, animated: false })
  }

  // opened straight from a link there is no page behind it: back goes to the home page then
  const back = () => (router.canGoBack() ? router.back() : router.replace('/customer'))

  const field = (autoFocus: boolean) => (
    <>
      <Search size={18} color={theme.textMuted} />
      <TextInput
        autoFocus={autoFocus}
        value={text}
        onChangeText={setText}
        returnKeyType="search"
        placeholder="Tìm món ăn"
        accessibilityLabel="Tìm món ăn"
        placeholderTextColor={theme.textDisabled}
        style={[styles.input, { color: theme.text }]}
      />
    </>
  )

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={compact || scope.ink ? 'dark' : 'light'} />
      <Animated.FlatList
        ref={list as never}
        onScroll={onScroll}
        scrollEventThrottle={16}
        data={cards}
        keyExtractor={(c) => c.shop.id}
        renderItem={({ item, index }: { item: FeedCard; index: number }) => <ShopFeedCard card={item} favorite={favoriteIds.has(item.shop.id)} surface="OTHER" position={index} />}
        ItemSeparatorComponent={() => <View style={[styles.separator, { backgroundColor: theme.divider }]} />}
        ListHeaderComponent={
          <View>
            {/* the blue band scrolls away with the page; the white header takes over once it has gone */}
            <View style={[styles.band, { paddingTop: insets.top + spacing.xs, backgroundColor: scope.band ?? BLUE }]}>
              <View style={styles.row}>
                <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" hitSlop={8} onPress={back} style={styles.icon}>
                  <ChevronLeft size={24} color={ink} />
                </Pressable>
                <Text variant="titleSm" color={ink} style={styles.title} numberOfLines={1} accessibilityRole="header">
                  {scope.title}
                </Text>
              </View>
              <View style={styles.bandHalf} />
            </View>
            <View onLayout={(e) => searchBottom.set(e.nativeEvent.layout.y + e.nativeEvent.layout.height)} style={styles.searchRow}>
              <View style={[styles.field, styles.raised, { backgroundColor: theme.surface }]}>
                {field(false)}
                {text ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Xoá từ khoá" hitSlop={8} onPress={() => setText('')} style={styles.close}>
                    <X size={18} color={theme.textMuted} />
                  </Pressable>
                ) : null}
              </View>
            </View>
            <CategoryStrip
              selected={filters.cuisines}
              onSelect={(id) => applyFilters({ ...filters, cuisines: filters.cuisines.includes(id) ? filters.cuisines.filter((c) => c !== id) : [...filters.cuisines, id] })}
              style={styles.categories}
            />
            <View onLayout={(e) => barTop.set(e.nativeEvent.layout.y)}>
              <FilterBar filters={filters} onChange={applyFilters} onOpen={setPanel} />
            </View>
            {feed.isError ? <Notice tone="error" message={problemMessage(feed.error)} /> : null}
          </View>
        }
        ListEmptyComponent={feed.isPending ? <ShopFeedSkeleton /> : <EmptyState mascot="search" title={query ? `Không có quán nào khớp "${query}"` : scope.empty} />}
        ListFooterComponent={feed.isFetchingNextPage ? <ShopFeedSkeleton count={1} /> : <View style={styles.bottom} />}
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage()
        }}
        onEndReachedThreshold={0.6}
      />
      {/* white header over the top once the blue band has scrolled away, with the row of filters under it past the filters */}
      <Animated.View
        pointerEvents={compact ? 'auto' : 'none'}
        aria-hidden={!compact}
        style={[styles.compact, { paddingTop: insets.top + spacing.xs, backgroundColor: theme.background, borderBottomColor: theme.divider }, compactStyle]}
      >
        <View style={styles.row} onLayout={(e) => rowHeight.set(e.nativeEvent.layout.height + insets.top + spacing.xs)}>
          {open ? (
            <Animated.View style={[styles.field, styles.fieldOpen, { backgroundColor: theme.surfaceMuted }, fieldStyle]}>
              {field(true)}
              <Pressable accessibilityRole="button" accessibilityLabel="Đóng tìm kiếm" hitSlop={8} onPress={() => toggle(false)} style={styles.close}>
                <X size={18} color={theme.textMuted} />
              </Pressable>
            </Animated.View>
          ) : (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" hitSlop={8} onPress={back} style={styles.icon}>
                <ChevronLeft size={24} color={theme.text} />
              </Pressable>
              <Text variant="titleSm" style={styles.title} numberOfLines={1}>
                {scope.title}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Tìm kiếm" hitSlop={4} onPress={() => toggle(true)} style={styles.icon}>
                <Search size={22} color={theme.text} />
              </Pressable>
            </>
          )}
        </View>
        {stuck ? <FilterBar filters={filters} onChange={applyFilters} onOpen={setPanel} /> : null}
      </Animated.View>
      <FilterSheets panel={panel} filters={filters} canUseNearby={Boolean(point.position)} onApply={applyFilters} onClose={() => setPanel(null)} />
      <CartBar />
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  band: {},
  // the blue reaches only halfway down the search field, which sits over its lower edge (owner 2026-12-10)
  bandHalf: { height: spacing.xs + ICON / 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.xs, minHeight: HEADER },
  title: { flex: 1, fontFamily: fonts.semibold },
  icon: { width: ICON, height: ICON, alignItems: 'center', justifyContent: 'center' },
  field: { height: ICON, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.md, borderRadius: radius.lg },
  // across the whole header, opening out from its right end where the button was
  fieldOpen: { flex: 1, marginHorizontal: spacing.sm, transformOrigin: 'right' },
  // no focus ring on the web, the field already shows where the typing goes
  input: { flex: 1, height: ICON, fontFamily: fonts.regular, fontSize: 15, paddingVertical: 0, outlineWidth: 0, outlineStyle: 'solid', outlineColor: 'transparent' },
  close: { width: 36, height: ICON, alignItems: 'center', justifyContent: 'center' },
  searchRow: { paddingHorizontal: spacing.lg, marginTop: -ICON / 2 },
  // a soft shadow under it only, so no edge shows along the top or the sides
  raised: { shadowColor: '#000000', shadowOpacity: 0.1, shadowRadius: 4, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  categories: { paddingTop: spacing.lg, paddingBottom: spacing.lg },
  compact: { position: 'absolute', top: 0, left: 0, right: 0, borderBottomWidth: StyleSheet.hairlineWidth },
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: spacing.lg },
  bottom: { height: 120 },
})
