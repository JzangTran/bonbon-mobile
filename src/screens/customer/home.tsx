import { Image } from 'expo-image'
import { useFocusEffect, useRouter } from 'expo-router'
import { ChevronUp } from 'lucide-react-native'
import { StatusBar } from 'expo-status-bar'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, Pressable, RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, { Extrapolation, interpolate, runOnJS, useAnimatedReaction, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useDeliveryPoint, useLocateOnAppOpen } from '@/entities/address'
import { NO_FILTERS, sameFilters, streetOf, useFavoriteShops, useGuestHiddenShops, useHomeFeed, type FeedCard, type HomeFilters } from '@/entities/feed'
import { useSession } from '@/entities/session'
import { afterSignIn } from '@/features/after-sign-in'
import { Button, Card, ErrorState, Text, fonts, radius, showTabBar, spacing, tabBarFollowScroll, tabBarMotion, touchTarget, useTheme , FeedbackRegion } from '@/shared/ui'

import { useCart } from '@/entities/cart'
import { flush, impressionTracker, track } from '@/shared/lib/activity'
import { CartBar } from '@/widgets/cart-bar'
import { HomeHeader, HomeHeaderCompact } from '@/widgets/home-header'
import { ShopFeedCard, ShopFeedSkeleton } from '@/widgets/shop-feed-card'
import { CategoryStrip } from './category-strip'
import { DeliverySheet, deliveryTimeText, type DeliveryTime } from './home-delivery'
import { FilterBar, FilterSheets, type FilterPanel } from './home-filters'

/** How far down (px) the page must be before the way back to the top is offered. */
const BACK_TO_TOP_AFTER = 400
/** A card counts as shown once half of it has been on screen. */
const VIEWABILITY = { itemVisiblePercentThreshold: 50 }

/**
 * The first screen of the app, signed in or not (owner design 2026-11-03): the orange header (address, favourites, orders, scan,
 * search), the display categories, the scope tiles, then shops ten at a time, each with a row of its dishes. With a delivery point
 * (the default address, or the place a guest typed) the shops deliver there, nearest first; without, the best rated shops.
 * Scrolling down, a white copy of the header with the row of filters fades in over the top, fully there by the time the row of
 * filters in the page reaches it (owner design 2026-11-05).
 */
export default function CustomerHomeScreen() {
  const router = useRouter()
  const theme = useTheme()
  const { session } = useSession()
  const guest = !session
  const point = useDeliveryPoint(!guest)
  useLocateOnAppOpen()
  const insets = useSafeAreaInsets()
  const [filters, setFilters] = useState<HomeFilters>(NO_FILTERS)
  const [panel, setPanel] = useState<FilterPanel | null>(null)
  const [deliveryOpen, setDeliveryOpen] = useState(false)
  const [deliveryTime, setDeliveryTime] = useState<DeliveryTime>(null)
  const [deliverySetAt, setDeliverySetAt] = useState(0)
  const timeText = deliveryTimeText(deliveryTime, new Date(deliverySetAt))
  const filtering = !sameFilters(filters, NO_FILTERS)
  const guestHidden = useGuestHiddenShops()
  const feed = useHomeFeed({ position: point.position, filters, guestHidden: guest ? (guestHidden.data ?? []) : [] })
  const favorites = useFavoriteShops(null, !guest)
  const favoriteIds = useMemo(() => new Set((favorites.data ?? []).map((c) => c.shop.id)), [favorites.data])
  const cards = useMemo(() => feed.data?.pages.flatMap((p) => p.items) ?? [], [feed.data])
  const outOfArea = feed.data?.pages[0]?.outOfArea === true

  const list = useRef<FlatList<FeedCard>>(null)

  // What the list showed, for the activity record: each shop (and the first dishes of its row, what fits on screen) once per list.
  const [impressions] = useState(() => impressionTracker('HOME'))
  useEffect(() => impressions.reset(point.position), [impressions, filters, point.position])
  // stable for the list's lifetime: FlatList does not accept a new onViewableItemsChanged after the first render
  const onViewable = useCallback(({ changed }: { changed: { item: unknown; index?: number | null; isViewable: boolean }[] }) => {
    for (const token of changed) {
      if (!token.isViewable || token.index == null) continue
      const card = token.item as FeedCard
      impressions.seen(card.shop.id, token.index)
      for (const dish of card.dishes.slice(0, 3)) impressions.seen(card.shop.id, token.index, dish.id)
    }
  }, [impressions])
  const scrollY = useSharedValue(0)
  const barTop = useSharedValue(0)
  const compactHeight = useSharedValue(0)
  const [compact, setCompact] = useState(false)
  const [listTop, setListTop] = useState(0)
  const { height: screenHeight } = useWindowDimensions()
  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y
      tabBarFollowScroll(event.contentOffset.y, event.contentSize.height - event.layoutMeasurement.height)
    },
  })
  const clearAt = useDerivedValue(() => Math.max(barTop.value - compactHeight.value, 120))
  useAnimatedReaction(
    () => scrollY.value > clearAt.value * 0.6,
    (on, before) => {
      if (on !== before) runOnJS(setCompact)(on)
    },
  )
  useFocusEffect(useCallback(() => showTabBar, []))
  // Back on the home page after looking around: what was just seen goes out now, so the next load of the list already knows it.
  useFocusEffect(
    useCallback(() => {
      void flush()
    }, []),
  )
  // Pulling the list down orders it again for what the customer did a moment ago (the server asks insight on the first page).
  const [pulling, setPulling] = useState(false)
  const refresh = async () => {
    setPulling(true)
    try {
      await flush()
      await feed.refetch()
    } finally {
      setPulling(false)
    }
  }
  // The cart bar rides just above the tab bar and drops with it.
  const cartStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -(1 - tabBarMotion.hidden.value) * tabBarMotion.height.value }] }))
  // "Back to the top": once the page is well down and the finger comes back up, a little above the tab bar (and the cart bar, when there is one).
  const { totals } = useCart()
  const aboveTabBar = spacing.lg + (totals.count > 0 ? touchTarget.large + spacing.lg : 0)
  const [backToTop, setBackToTop] = useState(false)
  useAnimatedReaction(
    () => scrollY.value > BACK_TO_TOP_AFTER && tabBarMotion.wanted.value === 0,
    (on, before) => {
      if (on !== before) runOnJS(setBackToTop)(on)
    },
  )
  // On the UI thread and always mounted, so it answers the finger at once.
  const backToTopStyle = useAnimatedStyle(() => ({
    opacity: withTiming(scrollY.value > BACK_TO_TOP_AFTER && tabBarMotion.wanted.value === 0 ? 1 : 0, { duration: 90 }),
    transform: [{ translateY: -tabBarMotion.height.value - aboveTabBar }],
  }))
  const compactStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [clearAt.value * 0.45, clearAt.value], [0, 1], Extrapolation.CLAMP),
  }))

  /** New results start at the row of filters, not somewhere down a list that is no longer there. */
  const applyFilters = (next: HomeFilters) => {
    setFilters(next)
    const top = clearAt.get()
    if (scrollY.get() > top) list.current?.scrollToOffset({ offset: top, animated: false })
  }

  const headerActions = {
    guest,
    onSignIn: () => {
      afterSignIn(null)
      router.push('/login')
    },
    street: streetOf(point.text),
    onAddress: () => setDeliveryOpen(true),
    deliveryLabel: deliveryTime ? timeText : 'Giao ngay',
    onFavorites: () => router.push('/customer/favorites'),
    onOrders: () => router.push('/customer/orders'),
    onScan: () => router.push('/customer/scan'),
    onSearch: () => router.push('/customer/search'),
  }

  const header = (
    <View>
      {/* orange above the header, so the bounce at the top of the list shows orange, never a white gap */}
      <View pointerEvents="none" style={[styles.overscroll, { backgroundColor: theme.primary }]} />
      <HomeHeader {...headerActions} />
      <CategoryStrip
        selected={filters.cuisines}
        onSelect={(id) => {
          const on = filters.cuisines.includes(id)
          if (!on) track({ type: 'CATEGORY_OPEN', surface: 'HOME', categoryId: id })
          applyFilters({ ...filters, cuisines: on ? filters.cuisines.filter((c) => c !== id) : [...filters.cuisines, id] })
        }}
      />
      {/* Where the list starts: the filters appear only once the page has scrolled to here (owner 2026-11-09). */}
      <View
        onLayout={(e) => {
          barTop.set(e.nativeEvent.layout.y)
          setListTop(e.nativeEvent.layout.y)
        }}
      />
      {point.missing && !guest ? (
        <Card style={styles.inset}>
          <Text variant="titleSm">Bạn muốn nhận món ở đâu?</Text>
          <Text muted>Thêm địa chỉ giao hàng để xem các quán giao tới nơi bạn ở.</Text>
          <Button title="+ Thêm địa chỉ" fullWidth onPress={() => router.push('/customer/address-form')} />
        </Card>
      ) : null}
      {outOfArea ? (
        <Card style={[styles.inset, { backgroundColor: theme.warningSubtle, borderColor: theme.warningSubtle }]}>
          <Text variant="titleSm">Chưa có quán giao tới đây</Text>
          <Text variant="bodySm">Bạn vẫn xem được các quán gần nhất dưới đây, nhưng chưa đặt được. Đổi địa chỉ giao nếu bạn đang ở nơi khác.</Text>
          <Button title="Đổi địa chỉ giao" variant="outline" fullWidth onPress={() => setDeliveryOpen(true)} />
        </Card>
      ) : null}
      {!outOfArea ? (
        <Scopes canUseNearby={Boolean(point.position)} />
      ) : null}
      {cards.length > 0 && outOfArea ? (
        <View style={styles.listHead}>
          <Text variant="title2" accessibilityRole="header">
            {outOfArea ? 'Quán gần nhất, ngoài phạm vi giao' : filtering ? 'Quán phù hợp' : 'Quán quanh bạn'}
          </Text>
          <Text variant="caption" color={theme.textTertiary}>
            {outOfArea ? 'Chưa giao tới địa chỉ của bạn' : point.position ? 'Gần nhất trước' : 'Được đánh giá cao'}
          </Text>
        </View>
      ) : null}
    </View>
  )

  return (
    <FeedbackRegion placement="float">
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <StatusBar style={compact ? 'auto' : 'light'} />
      <Animated.FlatList
        ref={list as never}
        onScroll={onScroll}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void refresh()} tintColor={theme.textMuted} />}
        scrollEventThrottle={16}
        // Tall enough to scroll to the filters even with a few shops, or the filters could not be reached to undo them.
        contentContainerStyle={{ minHeight: screenHeight + listTop }}
        data={cards}
        keyExtractor={(c) => c.shop.id}
        renderItem={({ item, index }: { item: FeedCard; index: number }) => <ShopFeedCard card={item} favorite={favoriteIds.has(item.shop.id)} surface="HOME" position={index} />}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={VIEWABILITY}
        ItemSeparatorComponent={() => <View style={[styles.separator, { backgroundColor: theme.divider }]} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          feed.isError || feed.isPaused ? (
            // paused: the query waits for the phone to be back online, so say that rather than spin
            <ErrorState error={feed.error ?? new Error('offline')} retrying={feed.isRefetching} onRetry={() => void feed.refetch()} />
          ) : feed.isPending ? (
            <ShopFeedSkeleton />
          ) : feed.data ? (
            <Card style={styles.inset}>
              <Text variant="titleSm">{filtering ? 'Không có quán phù hợp' : 'Chưa có quán nào giao tới đây'}</Text>
              <Text muted>{filtering ? 'Thử bỏ bớt bộ lọc.' : 'Quán trong khu của bạn sẽ hiện ở đây khi họ mở bán trên bonbon.'}</Text>
              {filtering ? <Button title="Đặt lại bộ lọc" variant="outline" fullWidth onPress={() => applyFilters(NO_FILTERS)} /> : null}
            </Card>
          ) : undefined
        }
        ListFooterComponent={feed.isFetchingNextPage ? <ShopFeedSkeleton count={1} /> : <View style={styles.bottom} />}
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage()
        }}
        onEndReachedThreshold={0.6}
      />
      <Animated.View
        pointerEvents={compact ? 'auto' : 'none'}
        aria-hidden={!compact}
        onLayout={(e) => {
          compactHeight.set(e.nativeEvent.layout.height)
        }}
        style={[styles.compact, { backgroundColor: theme.surface, borderBottomColor: theme.divider, paddingTop: insets.top + spacing.sm }, compactStyle]}
      >
        <View style={styles.compactHeader}>
          <HomeHeaderCompact {...headerActions} />
        </View>
        <FilterBar filters={filters} onChange={applyFilters} onOpen={setPanel} />
      </Animated.View>
      <DeliverySheet
        visible={deliveryOpen}
        address={point.text}
        time={deliveryTime}
        timeText={timeText}
        onChangeTime={(time) => {
          setDeliveryTime(time)
          setDeliverySetAt(Date.now())
        }}
        onChooseAddress={() => {
          setDeliveryOpen(false)
          router.push('/customer/delivery-address')
        }}
        onClose={() => setDeliveryOpen(false)}
      />
      <FilterSheets panel={panel} filters={filters} canUseNearby={Boolean(point.position)} onApply={applyFilters} onClose={() => setPanel(null)} />
      <Animated.View pointerEvents={backToTop ? 'box-none' : 'none'} aria-hidden={!backToTop} style={[styles.backToTop, backToTopStyle]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => list.current?.scrollToOffset({ offset: 0, animated: true })}
          style={[styles.backToTopButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <ChevronUp size={18} color={theme.text} strokeWidth={1.5} />
          <Text variant="bodySm" style={styles.backToTopText}>
            Trở về trang đầu
          </Text>
        </Pressable>
      </Animated.View>
      <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, cartStyle]}>
        <CartBar />
      </Animated.View>
    </View>
    </FeedbackRegion>
  )
}

const SCOPE_PICTURES = {
  nearby: require('../../../assets/images/scopes/nearby.webp'),
  famous: require('../../../assets/images/scopes/famous.webp'),
  deals: require('../../../assets/images/scopes/deals.webp'),
  group: require('../../../assets/images/scopes/group.webp'),
}
const SCOPE_W = 156
const SCOPE_STEP = SCOPE_W + spacing.sm
const SCOPE_PICTURE = 60
/** a shade lighter than surfaceStrong (owner 2026-12-10) */
const SCOPE_BACKGROUND = '#F6F6F6'
/** Copies of the row laid end to end, so it seems to scroll for ever both ways; it starts in the middle and jumps back there quietly. */
const SCOPE_LOOPS = 31

type Scope = { key: keyof typeof SCOPE_PICTURES; title: string; note: string; onPress: () => void }

/**
 * Where the list of shops starts (owner 2026-12-10, in place of its "Quán quanh bạn" heading): grey tiles with a picture standing
 * on top of them, a bold name and a plain line under it. The row goes round for ever, and the tile at the left edge shows its
 * picture bigger. Each opens a page of its own, sliding in from the right.
 */
function Scopes({ canUseNearby }: { canUseNearby: boolean }) {
  const router = useRouter()
  const scroller = useRef<Animated.ScrollView>(null)
  const scopes: Scope[] = [
    ...(canUseNearby ? [{ key: 'nearby' as const, title: 'Gần tôi', note: 'Nhận ngay', onPress: () => router.push({ pathname: '/customer/scope', params: { kind: 'nearby' } }) }] : []),
    { key: 'famous', title: 'Quán trứ danh', note: 'Quán ngon từ 4.4 sao', onPress: () => router.push({ pathname: '/customer/scope', params: { kind: 'famous' } }) },
    { key: 'deals', title: 'Vùng deal siêu đậm', note: 'Săn deal ngay', onPress: () => router.push({ pathname: '/customer/scope', params: { kind: 'deals' } }) },
    { key: 'group', title: 'Đặt đơn nhóm', note: 'Rủ bạn cùng đặt', onPress: () => router.push({ pathname: '/customer/scope', params: { kind: 'group' } }) },
  ]
  const loop = scopes.length * SCOPE_STEP
  const middle = Math.floor(SCOPE_LOOPS / 2) * loop
  const x = useSharedValue(middle)
  // the row starts on its first tile of the middle copy, again whenever a tile comes or goes (Gần tôi waits for a position)
  useEffect(() => {
    x.set(middle)
    scroller.current?.scrollTo({ x: middle, animated: false })
  }, [middle, x])
  // back to the same place in the middle copy once the row comes to rest, so neither end is ever reached
  const recenter = (at: number) => {
    const offset = middle + (((at - middle) % loop) + loop) % loop
    if (Math.abs(offset - at) > 1) scroller.current?.scrollTo({ x: offset, animated: false })
  }
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      x.set(e.contentOffset.x)
    },
    onMomentumEnd: (e) => {
      runOnJS(recenter)(e.contentOffset.x)
    },
  })
  return (
    <Animated.ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      onScroll={onScroll}
      scrollEventThrottle={16}
      onContentSizeChange={() => scroller.current?.scrollTo({ x: x.get(), animated: false })}
      contentContainerStyle={styles.scopes}
    >
      {Array.from({ length: SCOPE_LOOPS }, (_, copy) =>
        scopes.map((scope, i) => (
          <ScopeTile
            key={`${copy}-${scope.key}`}
            scope={scope}
            index={copy * scopes.length + i}
            x={x}
            background={SCOPE_BACKGROUND}
            // a screen reader hears the tiles once, not every copy
            hidden={copy !== Math.floor(SCOPE_LOOPS / 2)}
          />
        )),
      )}
    </Animated.ScrollView>
  )
}

function ScopeTile({ scope, index, x, background, hidden }: { scope: Scope; index: number; x: SharedValue<number>; background: string; hidden: boolean }) {
  const theme = useTheme()
  const left = spacing.lg + index * SCOPE_STEP
  // the first tile at the left edge holds its picture a quarter bigger
  const grow = useAnimatedStyle(() => {
    const start = left - x.value
    return { transform: [{ scale: interpolate(start, [spacing.lg - SCOPE_STEP, spacing.lg, spacing.lg + SCOPE_STEP], [1, 1.25, 1], Extrapolation.CLAMP) }] }
  })
  return (
    <Pressable aria-hidden={hidden} accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'} accessibilityRole="button" accessibilityLabel={`${scope.title}, ${scope.note}`} onPress={scope.onPress} style={styles.scope}>
      <View style={[styles.scopeCard, { backgroundColor: background }]}>
        <Text variant="bodySm" numberOfLines={1} style={styles.scopeTitle}>
          {scope.title}
        </Text>
        <Text numberOfLines={1} color={theme.textTertiary} style={styles.scopeNote}>
          {scope.note}
        </Text>
      </View>
      <Animated.View style={[styles.scopePicture, grow]}>
        <Image source={SCOPE_PICTURES[scope.key]} accessibilityLabel="" contentFit="contain" style={StyleSheet.absoluteFill} />
      </Animated.View>
    </Pressable>
  )
}


const styles = StyleSheet.create({
  flex: { flex: 1 },
  backToTop: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  backToTopButton: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: touchTarget.min, paddingHorizontal: spacing.lg, borderRadius: radius.full, borderWidth: 1 },
  backToTopText: { fontFamily: fonts.semibold },
  compact: { position: 'absolute', top: 0, left: 0, right: 0, borderBottomWidth: StyleSheet.hairlineWidth },
  compactHeader: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  overscroll: { position: 'absolute', left: 0, right: 0, top: -1000, height: 1000 },
  inset: { marginHorizontal: spacing.lg, marginBottom: spacing.xxl },
  // a thin, very light line between shops that stops short of both edges (owner 2026-12-10)
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: spacing.lg },
  bottom: { height: 120 },
  // the header, the categories, the notices and the list are different things: more room between them than inside them
  scopes: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xl, gap: spacing.sm },
  // the picture stands half above its grey card and grows upwards
  scope: { width: SCOPE_W, paddingTop: SCOPE_PICTURE / 2 },
  scopeCard: { paddingTop: SCOPE_PICTURE / 2 + 10, paddingBottom: spacing.lg + 4, paddingHorizontal: spacing.sm, borderRadius: 12, alignItems: 'center' },
  scopePicture: { position: 'absolute', top: 0, left: (SCOPE_W - SCOPE_PICTURE) / 2, width: SCOPE_PICTURE, height: SCOPE_PICTURE, transformOrigin: 'bottom' },
  scopeTitle: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
  scopeNote: { fontSize: 11, lineHeight: 14 },
  listHead: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md, gap: 2 },
})
