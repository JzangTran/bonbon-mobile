import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { EllipsisVertical, EyeOff, Heart, Star, Store } from 'lucide-react-native'
import { memo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { ratingCountLabel, useFavoriteToggle, useHideShop, type FeedCard, type FeedDish } from '@/entities/feed'
import { useSession } from '@/entities/session'
import { DealChip, dealCondition, voucherTitle } from '@/entities/vendor'
import { track, type ActivitySurface } from '@/shared/lib/activity'
import { formatVnd } from '@/shared/lib/format'
import { mockPhoto } from '@/shared/lib/mock-photos'
import { SkeletonGroup, Skeleton, Sheet, Text, fonts, radius, spacing, touchTarget, useTheme, useFeedback } from '@/shared/ui'

/** A dish photo, and the shop's logo at the same size (owner 2026-12-10). */
const TILE = 100
const LOGO = TILE

/**
 * A shop on the home page: its logo, name and rating, a "more" button (favourite, hide), then a row of up to 10 of its dishes that
 * scrolls sideways. Pressing the shop or a dish opens its menu. {@code surface} and {@code position} (its place in the list) go with
 * what the customer opened, for the activity record.
 */
export const ShopFeedCard = memo(function ShopFeedCard({
  card,
  favorite = false,
  surface = 'OTHER',
  position,
}: {
  card: FeedCard
  favorite?: boolean
  surface?: ActivitySurface
  position?: number
}) {
  const theme = useTheme()
  const router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)
  const { shop, dishes } = card
  const deals = card.deals ?? []
  const open = () => router.push({ pathname: '/customer/vendor', params: { id: shop.id, src: surface, pos: position ?? '' } })
  const openDish = (dishId: string) => {
    track({ type: 'DISH_VIEW', surface, shopId: shop.id, dishId, position })
    open()
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        {/* the logo opens the shop too; the name below is what a screen reader hears */}
        <Pressable accessible={false} aria-hidden onPress={open} style={[styles.logo, { backgroundColor: theme.surfaceMuted, borderColor: theme.accent }]}>
          {shop.logoUrl ? (
            <Image source={{ uri: shop.logoUrl }} accessibilityLabel="" contentFit="cover" style={StyleSheet.absoluteFill} />
          ) : (
            <Store size={36} color={theme.textMuted} strokeWidth={1.5} />
          )}
        </Pressable>
        <View style={styles.column}>
          <View style={styles.titleRow}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${shop.name}${shop.open === false ? ', đang đóng' : ''}`} onPress={open} style={styles.flex}>
            <Text variant="body" numberOfLines={2} style={styles.name}>
              {shop.name}
            </Text>
            <View style={styles.rating}>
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
              {shop.open === false ? (
                <Text variant="caption" muted>
                  · Đang đóng
                </Text>
              ) : null}
              {shop.distanceKm != null && shop.deliveryRadiusKm != null && shop.distanceKm > Number(shop.deliveryRadiusKm) ? (
                <Text variant="caption" color={theme.onWarningSubtle}>
                  · Ngoài vùng giao
                </Text>
              ) : null}
            </View>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Tuỳ chọn cho ${shop.name}`} onPress={() => setMenuOpen(true)} hitSlop={12} style={styles.more}>
            <EllipsisVertical size={20} color={theme.textDisabled} />
          </Pressable>
          </View>
            {deals.length > 0 ? (
              // the shop's deals, sideways; any of them opens the shop, where they can be used
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.deals} style={styles.dealRow}>
                {deals.map((deal) => (
                  <DealChip key={deal.id} deal={deal} label={`${voucherTitle(deal)}, ${dealCondition(deal)}, xem quán`} onPress={open} />
                ))}
              </ScrollView>
            ) : null}
        </View>
      </View>

      {dishes.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dishes}>
          {dishes.map((dish) => (
            <DishTile key={dish.id} dish={dish} onPress={() => openDish(dish.id)} />
          ))}
        </ScrollView>
      ) : null}

      <ShopActions shopId={shop.id} name={shop.name} favorite={favorite} visible={menuOpen} onClose={() => setMenuOpen(false)} />
    </View>
  )
})

function DishTile({ dish, onPress }: { dish: FeedDish; onPress: () => void }) {
  const theme = useTheme()
  const discounted = dish.discountPercent > 0 && dish.originalPrice != null
  // demo builds fill a missing photo with a stock picture, as the menu does
  const photo = dish.photoUrl ? { uri: dish.photoUrl } : mockPhoto(dish.id, dish.name)
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${dish.name}, ${formatVnd(dish.price)}${discounted ? `, giảm ${dish.discountPercent}%` : ''}`} onPress={onPress} style={styles.tile}>
      <View style={[styles.photo, { backgroundColor: theme.surfaceMuted }]}>
        {photo ? <Image source={photo} accessibilityLabel="" contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
        {discounted ? (
          <View style={[styles.badge, { backgroundColor: theme.primary }]}>
            <Text variant="caption" color="#FFFFFF" style={styles.badgeText}>
              Giảm {dish.discountPercent}%
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.prices}>
        <Text variant="bodySm" color={discounted ? theme.primary : theme.text} style={styles.price}>
          {formatVnd(dish.price)}
        </Text>
        {discounted ? (
          <Text variant="caption" muted style={styles.original}>
            {formatVnd(dish.originalPrice!)}
          </Text>
        ) : null}
      </View>
      <Text variant="caption" numberOfLines={2}>
        {dish.name}
      </Text>
    </Pressable>
  )
}

/** The small sheet behind the "more" button: add to (or remove from) favourites, hide the shop for 30 days. */
function ShopActions({ shopId, name, favorite, visible, onClose }: { shopId: string; name: string; favorite: boolean; visible: boolean; onClose: () => void }) {
  const theme = useTheme()
  const router = useRouter()
  const feedback = useFeedback()
  const { session } = useSession()
  const toggle = useFavoriteToggle()
  const hide = useHideShop(!!session)

  const onFavorite = () => {
    onClose()
    if (!session) {
      router.push('/login')
      return
    }
    toggle.mutate(
      { shopId, favorite: !favorite },
      {
        onSuccess: () => feedback.success(favorite ? 'Đã bỏ quán khỏi mục yêu thích. Quán vẫn hiện bình thường trong danh sách quán.' : 'Đã thêm quán vào mục yêu thích. Mở Tài khoản › Quán yêu thích để đặt lại nhanh.'),
        onError: (e) => feedback.error(e),
      },
    )
  }
  const onHide = () => {
    onClose()
    hide.mutate(shopId, {
      onSuccess: () => feedback.success(`Đã ẩn ${name} trong 30 ngày. Quán không hiện trong danh sách của bạn cho tới khi hết hạn.`),
      onError: (e) => feedback.error(e),
    })
  }

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Pressable accessibilityRole="button" onPress={onFavorite} style={styles.action}>
        <Heart size={22} color={theme.text} fill={favorite ? theme.text : 'transparent'} />
        <Text variant="body">{favorite ? 'Bỏ khỏi mục yêu thích' : 'Thêm vào mục yêu thích'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onHide} style={styles.action}>
        <EyeOff size={22} color={theme.text} />
        <View style={styles.flex}>
          <Text variant="body">Ẩn quán này</Text>
          <Text variant="caption" muted>
            Bạn sẽ không thấy quán này trong 30 ngày
          </Text>
        </View>
      </Pressable>
    </Sheet>
  )
}

/** Shops on their way, in the shape of the cards above: logo, name and rating, then a row of dishes. */
export function ShopFeedSkeleton({ count = 3 }: { count?: number }) {
  const theme = useTheme()
  return (
    <SkeletonGroup>
      {Array.from({ length: count }, (_, card) => (
        <View key={card}>
          {card > 0 ? <View style={[styles.skeletonGap, { backgroundColor: theme.divider }]} /> : null}
          <View style={styles.card}>
            <View style={[styles.head, styles.skeletonHead]}>
              <Skeleton width={LOGO} height={LOGO} radius={radius.lg} />
              <View style={styles.flex}>
                <Skeleton width="60%" height={20} />
                <Skeleton width={72} height={14} style={styles.skeletonRating} />
              </View>
            </View>
            <View style={[styles.dishes, styles.skeletonDishes]}>
              {[0, 1, 2].map((dish) => (
                <View key={dish} style={styles.tile}>
                  <Skeleton width={TILE} height={TILE} radius={radius.lg} />
                  <Skeleton width={72} height={16} style={styles.skeletonPrice} />
                  <Skeleton width={96} height={12} style={styles.skeletonName} />
                </View>
              ))}
            </View>
          </View>
        </View>
      ))}
    </SkeletonGroup>
  )
}

const styles = StyleSheet.create({
  skeletonGap: { height: 8 },
  skeletonHead: { minHeight: touchTarget.min },
  skeletonRating: { marginTop: spacing.sm },
  skeletonDishes: { flexDirection: 'row', overflow: 'hidden' },
  skeletonPrice: { marginTop: spacing.sm },
  skeletonName: { marginTop: spacing.xs },
  card: { paddingVertical: spacing.md, gap: spacing.md },
  // name, rating and deals start at the top of the logo (owner 2026-12-10)
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingHorizontal: spacing.lg },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  name: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  // the column is as tall as the logo and the deals sit on its bottom edge
  column: { flex: 1, height: LOGO },
  dealRow: { marginTop: 'auto', flexGrow: 0 },
  deals: { gap: spacing.xs },
  // in an orange ring (owner 2026-12-10)
  logo: { width: LOGO, height: LOGO, borderRadius: radius.lg, borderWidth: 3, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: 2 },
  // the dots sit level with the name; the touch area still reaches 44 pt around them
  more: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  dishes: { paddingHorizontal: spacing.lg, gap: spacing.md },
  tile: { width: TILE, gap: 2 },
  photo: { width: TILE, height: TILE, borderRadius: radius.lg, overflow: 'hidden', justifyContent: 'flex-end' },
  badge: { paddingVertical: 3, alignItems: 'center' },
  badgeText: { fontFamily: fonts.semibold, fontSize: 10, lineHeight: 13 },
  prices: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs, marginTop: spacing.xs, flexWrap: 'wrap' },
  price: { fontFamily: fonts.bold },
  original: { textDecorationLine: 'line-through' },
  action: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget.min + 8 },
})
