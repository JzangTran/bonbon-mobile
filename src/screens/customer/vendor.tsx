import { Image } from 'expo-image'
import { ReportSheet, type ReportTarget } from '@/features/report-content'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { ArrowRight, BadgePercent, ChevronLeft, ChevronRight, Heart, Motorbike, Plus, Star, Store, Users } from 'lucide-react-native'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useDeliveryPoint } from '@/entities/address'
import { useCart, type CartShop } from '@/entities/cart'
import { RatingsSheet, Stars, useShopReviews } from '@/entities/review'
import { useCreateGroupCart } from '@/entities/group-cart'
import { ratingCountLabel, useFavoriteShops, useFavoriteToggle } from '@/entities/feed'
import { useSession } from '@/entities/session'
import { DealChip, deliveryText, formatDistance, useShopMenu, useShopVouchers, type ShopDish } from '@/entities/vendor'
import { problemMessage } from '@/shared/api'
import { confirm } from '@/shared/lib/confirm'
import { formatVnd } from '@/shared/lib/format'
import { mockPhoto } from '@/shared/lib/mock-photos'
import { SkeletonGroup, Skeleton, Button, Notice, Sheet, Text, fonts, radius, spacing, useTheme, useFeedback , FeedbackRegion } from '@/shared/ui'

import { CartBar } from '@/widgets/cart-bar'
import { track, type ActivitySurface } from '@/shared/lib/activity'
import { DishSheet } from './dish-sheet'

const COVER_HEIGHT = 160
const VOUCHERS_SHOWN = 4
const GLASS = 'rgba(0,0,0,0.42)'
const SURFACES: readonly ActivitySurface[] = ['HOME', 'SEARCH', 'CATEGORY', 'SHOP', 'FAVORITES', 'ORDERS', 'ASSISTANT', 'NOTIFICATION', 'LINK', 'CART', 'OTHER']
const WHITE = '#FFFFFF'

/**
 * A shop's page (view-vendor-menu.md): its picture, darkened, with the way back, the heart and the delivery details on it; the shop's
 * name in a block floating over the picture's lower edge; its vouchers; then its dishes by section.
 */
export default function VendorScreen() {
  // src and pos: where the customer opened the shop from and its place in that list (activity record); absent from a link or a scan
  const { id, src, pos } = useLocalSearchParams<{ id: string; src?: string; pos?: string }>()
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const { session } = useSession()
  const [reporting, setReporting] = useState<ReportTarget | null>(null)
  const { position } = useDeliveryPoint(!!session)
  const menu = useShopMenu(id, position)
  const vouchers = useShopVouchers(id)
  const favorites = useFavoriteShops(null, !!session)
  const toggleFavorite = useFavoriteToggle()
  const [dish, setDish] = useState<ShopDish | null>(null)
  useEffect(() => {
    if (!id) return
    const surface = SURFACES.find((s) => s === src) ?? 'LINK'
    const position = pos ? Number(pos) : undefined
    track({ type: 'SHOP_VIEW', surface, shopId: id, position: Number.isInteger(position) ? position : undefined })
    // once per visit of this shop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  const openDish = (item: ShopDish, position: number) => {
    if (id && item.id) track({ type: 'DISH_VIEW', surface: 'SHOP', shopId: id, dishId: item.id, position })
    setDish(item)
  }
  const [infoOpen, setInfoOpen] = useState(false)
  const [ratingsOpen, setRatingsOpen] = useState(false)
  const ratings = useShopReviews(id)
  const shop = menu.data?.shop
  /** Each dish's place in the whole menu, top to bottom across sections. */
  const dishOrder = useMemo(() => new Map((menu.data?.sections ?? []).flatMap((s) => s.items ?? []).map((item, i) => [item.id ?? '', i])), [menu.data])
  // a shop seen from outside its delivery radius can be looked at, not ordered from
  const outOfRange = shop?.distanceKm != null && shop.deliveryRadiusKm != null && shop.distanceKm > Number(shop.deliveryRadiusKm)
  const orderable = Boolean(shop?.open) && !outOfRange
  const cart = useCart()
  // the dish's latest line in this shop's cart, which the sheet opens on (owner 2026-12-11)
  const editing = dish && cart.shop?.id === id ? (cart.lines.filter((l) => l.menuItemId === dish.id).at(-1) ?? null) : null
  const feedback = useFeedback()
  const favorite = (favorites.data ?? []).some((c) => c.shop.id === id)
  const createGroup = useCreateGroupCart()
  const startGroup = () => {
    if (!session) {
      router.push('/login')
      return
    }
    createGroup.mutate({ vendorId: id }, { onSuccess: (created) => router.push({ pathname: '/customer/group-cart', params: { id: created.id } }) })
  }
  const cartShop: CartShop | null = shop
    ? {
        id: shop.id!,
        name: shop.name ?? '',
        deliveryFee: shop.deliveryFee ?? 0,
        freeDeliveryThreshold: shop.freeDeliveryThreshold,
        minOrderValue: shop.minOrderValue,
      }
    : null

  const addToCart = async (line: Parameters<typeof cart.add>[1]) => {
    if (!cartShop) return
    if (cart.add(cartShop, line) === 'other-shop') {
      // One shop per cart: starting a new one throws the old one away, so the customer has to agree.
      const ok = await confirm('Bắt đầu giỏ hàng mới?', `Giỏ hàng đang có món của “${cart.shop?.name}”. Thêm món từ quán này sẽ xoá giỏ cũ.`, 'Xoá và thêm')
      if (!ok) return
      cart.replaceWith(cartShop, line)
    }
    // no message: the cart strip rising along the bottom already says it (owner 2026-12-10)
    setDish(null)
  }

  const saveLine = (line: Parameters<typeof cart.add>[1]) => {
    if (editing) cart.replaceLine(editing.key, line)
    setDish(null)
  }

  // A dish without choices goes straight in; one with choices opens them first.
  const quickAdd = (item: ShopDish, position: number) => {
    if ((item.optionGroups ?? []).length > 0) {
      openDish(item, position)
      return
    }
    void addToCart({ menuItemId: item.id!, name: item.name ?? '', basePrice: item.price ?? 0, options: [], quantity: 1 })
  }

  const onHeart = () => {
    if (!session) {
      router.push('/login')
      return
    }
    toggleFavorite.mutate(
      { shopId: id, favorite: !favorite },
      { onSuccess: () => feedback.success(favorite ? 'Đã bỏ quán khỏi mục yêu thích. Quán vẫn hiện bình thường trong danh sách quán.' : 'Đã thêm quán vào mục yêu thích. Mở Tài khoản › Quán yêu thích để đặt lại nhanh.'), onError: (e) => feedback.error(e) },
    )
  }

  const cover = shop?.coverUrl ? { uri: shop.coverUrl } : mockPhoto(id, shop?.name ?? '')
  const logo = shop?.logoUrl ? { uri: shop.logoUrl } : undefined
  const offers = vouchers.data ?? []

  return (
    <FeedbackRegion placement="float">
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.page}>
        <View style={[styles.cover, { backgroundColor: theme.ink }]}>
          {cover ? <Image source={cover} accessibilityLabel="" contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
          <View style={[StyleSheet.absoluteFill, styles.dim]} />
          <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
            <Glass label="Quay lại" onPress={() => (router.canGoBack() ? router.back() : router.replace('/customer'))}>
              <ChevronLeft size={22} color={WHITE} />
            </Glass>
            <View style={styles.flex} />
            <Glass label={favorite ? 'Bỏ khỏi mục yêu thích' : 'Thêm vào mục yêu thích'} onPress={onHeart}>
              <Heart size={20} color={WHITE} fill={favorite ? WHITE : 'transparent'} />
            </Glass>
            {orderable ? (
              <Glass label="Đặt nhóm cùng bạn bè" onPress={startGroup}>
                <Users size={20} color={WHITE} />
              </Glass>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Thông tin giao hàng" onPress={() => setInfoOpen(true)} style={styles.delivery}>
              <Motorbike size={18} color={WHITE} />
              <Text variant="bodySm" color={WHITE} style={styles.deliveryText}>
                Giao hàng
              </Text>
            </Pressable>
          </View>
        </View>

        {menu.isError ? <Notice tone="error" message={problemMessage(menu.error, 'Không tìm thấy quán này.')} /> : null}

        {!shop && menu.isLoading ? <VendorSkeleton /> : null}

        {shop ? (
          <View style={[styles.info, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.logo, { backgroundColor: theme.surfaceMuted }]}>
              {logo ? <Image source={logo} accessibilityLabel="" contentFit="cover" style={StyleSheet.absoluteFill} /> : <Store size={26} color={theme.textMuted} strokeWidth={1.5} />}
            </View>
            <View style={styles.flex}>
              <Text variant="titleSm" numberOfLines={2} accessibilityRole="header">
                {shop.name}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Xem chi tiết và đánh giá của quán"
                hitSlop={8}
                onPress={() => router.push({ pathname: '/customer/shop-detail', params: { id: shop.id! } })}
                style={styles.rating}
              >
                <Star size={14} color="#F5A524" fill="#F5A524" />
                {shop.ratingAverage != null ? (
                  <Text variant="bodySm">
                    {shop.ratingAverage.toFixed(1)}{' '}
                    <Text variant="bodySm" muted>
                      ({ratingCountLabel(shop.ratingCount ?? 0)})
                    </Text>
                  </Text>
                ) : (
                  <Text variant="bodySm" muted>
                    Chưa có đánh giá
                  </Text>
                )}
                {!shop.open ? (
                  <Text variant="caption" color={theme.onWarningSubtle}>
                    · Đang đóng cửa
                  </Text>
                ) : null}
                <ChevronRight size={16} color={theme.textMuted} />
              </Pressable>
            </View>
          </View>
        ) : null}

        {outOfRange ? (
          <View style={styles.rangeNotice}>
            <Notice tone="warning" message={`Quán chỉ giao trong ${shop?.deliveryRadiusKm} km, địa chỉ của bạn cách ${formatDistance(shop?.distanceKm)}. Bạn xem được thực đơn nhưng chưa đặt được.`} />
          </View>
        ) : null}

        {offers.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.vouchers}>
            {offers.slice(0, VOUCHERS_SHOWN).map((v) => (
              <DealChip key={v.id} deal={v} onPress={() => router.push({ pathname: '/customer/offer', params: { vendorId: id, id: v.id } })} />
            ))}
            {offers.length > VOUCHERS_SHOWN ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Xem tất cả ${offers.length} ưu đãi`}
                onPress={() => router.push({ pathname: '/customer/offers', params: { vendorId: id } })}
                style={[styles.more, { backgroundColor: theme.surface, borderColor: theme.border }]}
              >
                <ChevronRight size={20} color={theme.textSecondary} />
              </Pressable>
            ) : null}
          </ScrollView>
        ) : null}

        {menu.data && (menu.data.sections ?? []).length === 0 ? (
          <Text muted style={styles.empty}>
            Quán chưa có món nào.
          </Text>
        ) : null}
        {(menu.data?.sections ?? []).map((section) => (
          <View key={section.id} style={styles.section}>
            <Text variant="titleSm">{section.name}</Text>
            {(section.items ?? []).map((item) => {
              const position = dishOrder.get(item.id ?? '') ?? 0
              return <DishRow key={item.id} item={item} inCart={cart.shop?.id === id ? cart.lines.filter((l) => l.menuItemId === item.id).reduce((n, l) => n + l.quantity, 0) : 0} canAdd={orderable} onOpen={() => openDish(item, position)} onAdd={() => quickAdd(item, position)} />
            })}
          </View>
        ))}
        {shop ? <PeopleSay vendorId={id} onAll={() => setRatingsOpen(true)} /> : null}
      </ScrollView>

      <DishSheet dish={dish} shop={cartShop} canOrder={orderable && !dish?.soldOut} onAdd={editing ? saveLine : addToCart} onClose={() => setDish(null)} editing={editing} />
      <Sheet visible={infoOpen} onClose={() => setInfoOpen(false)} title="Giao hàng">
        {shop ? (
          <>
            <Text variant="bodySm" muted>
              {shop.address}
            </Text>
            <Text variant="bodySm">{[formatDistance(shop.distanceKm), deliveryText(shop)].filter(Boolean).join(' · ')}</Text>
            {shop.minOrderValue ? <Text variant="bodySm">Đơn tối thiểu {formatVnd(shop.minOrderValue)}</Text> : null}
            <Button
              title="Nhắn tin cho quán"
              variant="outline"
              onPress={() => {
                setInfoOpen(false)
                router.push(session ? { pathname: '/customer/chat', params: { vendorId: shop.id } } : '/login')
              }}
            />
            {session ? (
              <Button
                title="Báo cáo quán"
                variant="ghost"
                onPress={() => {
                  setInfoOpen(false)
                  setReporting({ type: 'SHOP', id: shop.id ?? '' })
                }}
              />
            ) : null}
          </>
        ) : null}
      </Sheet>
      <ReportSheet target={reporting} onClose={() => setReporting(null)} />
      <RatingsSheet
        visible={ratingsOpen}
        onClose={() => setRatingsOpen(false)}
        average={ratings.data?.pages[0]?.ratingAverage}
        count={ratings.data?.pages[0]?.ratingCount ?? 0}
        breakdown={ratings.data?.pages[0]?.ratingBreakdown}
      />
      <CartBar docked />
    </View>
    </FeedbackRegion>
  )
}

/** A light grey under the cards of the reviews part (owner 2026-12-11). */
const PEOPLE_BACKGROUND = '#F5F5F5'
const PEOPLE_SHOWN = 3

/**
 * "Mọi người nhận xét" at the foot of the menu (owner 2026-12-11): on light grey, the title with a white round arrow that opens
 * the ratings, then the three latest reviews side by side, each its words, then its stars, a grey dot and the writer's name.
 */
function PeopleSay({ vendorId, onAll }: { vendorId: string; onAll: () => void }) {
  const theme = useTheme()
  const reviews = useShopReviews(vendorId)
  const latest = (reviews.data?.pages[0]?.items ?? []).filter((r) => r.comment).slice(0, PEOPLE_SHOWN)
  if (!reviews.data) return null
  return (
    <View style={[styles.people, { backgroundColor: PEOPLE_BACKGROUND }]}>
      <View style={styles.peopleHead}>
        <Text variant="titleSm" style={styles.flex} accessibilityRole="header">
          Mọi người nhận xét
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Xem đánh giá và nhận xét" hitSlop={6} onPress={onAll} style={[styles.peopleMore, { backgroundColor: theme.surface }]}>
          <ArrowRight size={18} color={theme.text} />
        </Pressable>
      </View>
      {latest.length === 0 ? (
        <Text variant="bodySm" muted style={styles.peopleEmpty}>
          Chưa có nhận xét nào.
        </Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.peopleRow}>
          {latest.map((r) => (
            <View key={r.id} style={[styles.peopleCard, { backgroundColor: theme.surface }]}>
              <Text variant="bodySm" numberOfLines={3} style={styles.flex}>
                {r.comment}
              </Text>
              <View style={styles.peopleBy}>
                <Stars value={r.rating ?? 0} size={12} />
                <View style={[styles.dot, { backgroundColor: theme.textDisabled }]} />
                <Text color={theme.textTertiary} numberOfLines={1} style={styles.peopleName}>
                  {r.reviewerName}
                </Text>
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  )
}

function Glass({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={styles.glass}>
      {children}
    </Pressable>
  )
}

function DishRow({ item, inCart, canAdd, onOpen, onAdd }: { item: ShopDish; inCart: number; canAdd: boolean; onOpen: () => void; onAdd: () => void }) {
  const theme = useTheme()
  const soldOut = Boolean(item.soldOut)
  const photo = item.photoUrl ? { uri: item.photoUrl } : mockPhoto(item.id ?? '', item.name ?? '')
  const discounted = (item.discountPercent ?? 0) > 0 && item.originalPrice != null
  return (
    <View style={styles.dish}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${item.name}, ${formatVnd(item.price ?? 0)}${soldOut ? ', hết món' : ''}`} onPress={onOpen} style={styles.dishMain}>
        <View style={[styles.photo, { backgroundColor: theme.imageSlot }, soldOut && styles.soldOut]}>
          {photo ? <Image source={photo} accessibilityLabel="" contentFit="cover" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : null}
        </View>
        <View style={[styles.flex, soldOut && styles.soldOut]}>
          <Text variant="bodySm" muted numberOfLines={2}>
            {item.name}
          </Text>
          <View style={styles.prices}>
            <Text variant="body" style={styles.price}>
              {formatVnd(item.price ?? 0)}
            </Text>
            {discounted ? (
              <>
                <Text style={[styles.original, { color: theme.textMuted }]}>{formatVnd(item.originalPrice!)}</Text>
                <BadgePercent size={12} color={theme.link} />
              </>
            ) : null}
          </View>
          {soldOut ? (
            <Text variant="caption" color={theme.onWarningSubtle}>
              Hết món
            </Text>
          ) : null}
        </View>
      </Pressable>
      {canAdd && !soldOut ? (
        <Pressable accessibilityRole="button" accessibilityLabel={inCart > 0 ? `${item.name}, đang có ${inCart} trong giỏ, mở món` : `Thêm ${item.name} vào giỏ`} hitSlop={8} onPress={inCart > 0 ? onOpen : onAdd} style={[styles.plus, { backgroundColor: theme.surface }, inCart > 0 ? [styles.counted, { borderColor: theme.border }] : undefined]}>
          {/* once the dish is in the cart, how many instead of the plus; pressing it opens the dish (owner 2026-12-11) */}
          {inCart > 0 ? (
            <Text variant="bodySm" color={theme.text} style={styles.count}>
              {inCart}
            </Text>
          ) : (
            <Plus size={18} color={theme.text} strokeWidth={2.5} />
          )}
        </Pressable>
      ) : null}
    </View>
  )
}

/** The shop on its way, under its cover: the name card, then dishes with their pictures. */
function VendorSkeleton() {
  const theme = useTheme()
  return (
    <SkeletonGroup>
      <View style={[styles.info, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Skeleton width={76} height={76} radius={radius.md} />
        <View style={styles.flex}>
          <Skeleton width="70%" height={20} />
          <Skeleton width={110} height={14} style={styles.skeletonGap} />
        </View>
      </View>
      <View style={styles.section}>
        <Skeleton width={130} height={20} />
        {[0, 1, 2, 3].map((dish) => (
          <View key={dish} style={[styles.dish, styles.dishMain]}>
            <Skeleton width={92} height={92} radius={radius.md} />
            <View style={styles.flex}>
              <Skeleton width="75%" height={16} />
              <Skeleton width="50%" height={12} style={styles.skeletonGap} />
              <Skeleton width={80} height={16} style={styles.skeletonGap} />
            </View>
          </View>
        ))}
      </View>
    </SkeletonGroup>
  )
}

const styles = StyleSheet.create({
  // runs on under the cart strip, over the page's bottom space
  people: { marginTop: spacing.xl, marginBottom: -120, paddingTop: spacing.lg, paddingBottom: 120 + spacing.lg, gap: spacing.md },
  peopleHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg },
  peopleMore: { width: 32, height: 32, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  peopleEmpty: { paddingHorizontal: spacing.lg },
  peopleRow: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  peopleCard: { width: 240, minHeight: 104, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  peopleBy: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 3, height: 3, borderRadius: radius.full },
  peopleName: { flex: 1, fontFamily: fonts.regular, fontSize: 11, lineHeight: 14 },
  rangeNotice: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  skeletonGap: { marginTop: spacing.sm },
  flex: { flex: 1 },
  page: { paddingBottom: 120 },
  cover: { height: COVER_HEIGHT, overflow: 'hidden' },
  dim: { backgroundColor: 'rgba(0,0,0,0.38)' },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
  glass: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: GLASS },
  delivery: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, height: 40, paddingHorizontal: spacing.md, borderRadius: radius.full, backgroundColor: GLASS },
  deliveryText: { fontFamily: fonts.semibold },
  info: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, marginHorizontal: spacing.lg, marginTop: -64, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1 },
  logo: { width: 76, height: 76, borderRadius: radius.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  rating: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  vouchers: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.xs, alignItems: 'stretch' },
  more: { width: 46, height: 46, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { padding: spacing.lg },
  section: { paddingHorizontal: spacing.lg, paddingTop: spacing.xl, gap: spacing.md },
  dish: { minHeight: 92 },
  dishMain: { flexDirection: 'row', gap: spacing.md },
  soldOut: { opacity: 0.5 },
  photo: { width: 92, height: 92, borderRadius: radius.lg, overflow: 'hidden' },
  prices: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs, paddingRight: 36 },
  price: { fontFamily: fonts.semibold, fontVariant: ['tabular-nums'] },
  original: { fontSize: 12, lineHeight: 16, fontFamily: fonts.regular, textDecorationLine: 'line-through', opacity: 0.7 },
  // white with a black plus and a soft shadow (owner 2026-12-10)
  plus: { position: 'absolute', right: 0, bottom: 0, width: 32, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', shadowColor: '#000000', shadowOpacity: 0.16, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  counted: { borderWidth: 1.5 },
  count: { fontFamily: fonts.semibold, fontVariant: ['tabular-nums'] },
})
