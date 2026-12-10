import { Image } from 'expo-image'
import * as Clipboard from 'expo-clipboard'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { ArrowRight, Check, ChevronDown, ChevronLeft, Clock, Copy, EllipsisVertical, Globe, Heart, MapPin, Motorbike, Phone, Share2, Star } from 'lucide-react-native'
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { Linking, Pressable, ScrollView, Share, StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useDeliveryPoint } from '@/entities/address'
import { useFavoriteShops, useFavoriteToggle } from '@/entities/feed'
import { RatingsSheet, Stars, useShopReviews, type Review, type ReviewSort } from '@/entities/review'
import { useSession } from '@/entities/session'
import { formatDistance, usePlaceInfo, useShopMenu, type PlaceInfo } from '@/entities/vendor'
import { ReviewMenuSheet } from '@/features/report-content'
import { problemMessage } from '@/shared/api'
import { mockPhoto } from '@/shared/lib/mock-photos'
import { Notice, OsmMap, Sheet, Text, fonts, radius, spacing, touchTarget, useFeedback, useTheme, FeedbackRegion } from '@/shared/ui'

const COVER_HEIGHT = 160
const GLASS = 'rgba(0,0,0,0.42)'
const WHITE = '#FFFFFF'
const MAP_HEIGHT = 150
const DAY_NAMES = ['', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật']
const SORTS: { value: ReviewSort; label: string }[] = [
  { value: 'NEWEST', label: 'Mới nhất' },
  { value: 'TOP', label: 'Đánh giá cao nhất' },
]
type Part = 'reviews' | 'photos' | 'details'
const PARTS: { value: Part; label: string }[] = [
  { value: 'reviews', label: 'Nhận xét' },
  { value: 'photos', label: 'Hình ảnh' },
  { value: 'details', label: 'Chi tiết' },
]

/** "4 ngày trước", "2 tháng trước". */
function ago(iso: string | undefined): string {
  if (!iso) return ''
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (minutes < 1) return 'vừa xong'
  if (minutes < 60) return `${minutes} phút trước`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} giờ trước`
  const days = Math.round(hours / 24)
  if (days < 30) return `${days} ngày trước`
  const months = Math.round(days / 30)
  if (months < 12) return `${months} tháng trước`
  return `${Math.round(months / 12)} năm trước`
}

/** "Đang mở · Đóng cửa lúc 22:00", "Đã đóng cửa · Mở cửa lúc 07:00 Thứ hai". */
function scheduleText(info: PlaceInfo | undefined): string {
  const s = info?.schedule
  if (!s) return ''
  if (s.open) return s.closesAt ? `Đang mở · Đóng cửa lúc ${s.closesAt}` : 'Đang mở'
  if (!s.opensAt) return 'Đã đóng cửa'
  const today = ((new Date().getDay() + 6) % 7) + 1
  const day = s.opensDay && s.opensDay !== today ? ` ${DAY_NAMES[s.opensDay]}` : ''
  return `Đã đóng cửa · Mở cửa lúc ${s.opensAt}${day}`
}

/**
 * A shop's details (owner 2026-12-11), apart from its ordering page: the picture with the way back, the heart and "Giao hàng" (to
 * the ordering page), then on white the name with a share button, the address, the rating; a row of tabs that scroll to the reviews,
 * the photos and the details. Reviews: the ratings sheet, the best sellers, sort and photo filters, then every review with a menu
 * to report it. Details: a map, the address to copy, the hours, the phone and the web page.
 */
export default function ShopDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const feedback = useFeedback()
  const { session } = useSession()
  const { position } = useDeliveryPoint(!!session)
  const menu = useShopMenu(id, position)
  const info = usePlaceInfo(id)
  const [sort, setSort] = useState<ReviewSort>('NEWEST')
  const [withPhotos, setWithPhotos] = useState(false)
  const reviews = useShopReviews(id, sort, withPhotos)
  const photoReviews = useShopReviews(id, 'NEWEST', true)
  const favorites = useFavoriteShops(null, !!session)
  const toggleFavorite = useFavoriteToggle()
  const [ratingsOpen, setRatingsOpen] = useState(false)
  const [sortOpen, setSortOpen] = useState(false)
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  // heights, not positions: a block that moves down without changing size does not report again on the web
  const [heights, setHeights] = useState<Record<'top' | Part, number>>({ top: 0, reviews: 0, photos: 0, details: 0 })
  const at = (part: 'top' | Part) => (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height
    setHeights((o) => (o[part] === h ? o : { ...o, [part]: h }))
  }
  const offsetOf = (part: Part) =>
    heights.top + (part === 'reviews' ? 0 : heights.reviews) + (part === 'details' ? heights.photos : 0)

  const shop = menu.data?.shop
  const first = reviews.data?.pages[0]
  const items = (reviews.data?.pages ?? []).flatMap((p) => p.items ?? [])
  const photos = (photoReviews.data?.pages ?? []).flatMap((p) => (p.items ?? []).flatMap((r) => r.photoUrls ?? []))
  const favorite = (favorites.data ?? []).some((c) => c.shop.id === id)
  const cover = shop?.coverUrl ? { uri: shop.coverUrl } : mockPhoto(id, shop?.name ?? '')
  const count = shop?.ratingCount ?? 0

  const onHeart = () => {
    if (!session) {
      router.push('/login')
      return
    }
    toggleFavorite.mutate({ shopId: id, favorite: !favorite }, { onError: (e) => feedback.error(e) })
  }
  const onShare = () => {
    void Share.share({ message: `${shop?.name ?? 'Quán'} trên bonbon: https://bonbon.app/shops/${id}` })
  }
  const back = () => (router.canGoBack() ? router.back() : router.replace('/customer'))

  return (
    <FeedbackRegion placement="float">
      <View style={[styles.flex, { backgroundColor: theme.surface }]}>
        <StatusBar style="light" />
        <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}>
          <View onLayout={at('top')}>
          <View style={[styles.cover, { backgroundColor: theme.ink }]}>
            <Image source={cover} accessibilityLabel="" contentFit="cover" style={StyleSheet.absoluteFill} />
            <View style={[StyleSheet.absoluteFill, styles.dim]} />
            <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
              <Glass label="Quay lại" onPress={back}>
                <ChevronLeft size={22} color={WHITE} />
              </Glass>
              <View style={styles.flex} />
              <Glass label={favorite ? 'Bỏ khỏi mục yêu thích' : 'Thêm vào mục yêu thích'} onPress={onHeart}>
                <Heart size={20} color={WHITE} fill={favorite ? WHITE : 'transparent'} />
              </Glass>
              <Pressable accessibilityRole="button" accessibilityLabel="Đặt món giao hàng" onPress={() => router.push({ pathname: '/customer/vendor', params: { id } })} style={styles.delivery}>
                <Motorbike size={18} color={WHITE} />
                <Text variant="bodySm" color={WHITE} style={styles.strong}>
                  Giao hàng
                </Text>
              </Pressable>
            </View>
          </View>

          {menu.isError ? <Notice tone="error" message={problemMessage(menu.error, 'Không tìm thấy quán này.')} /> : null}

          {shop ? (
            <View style={styles.head}>
              <View style={styles.nameRow}>
                <Text variant="title" numberOfLines={3} accessibilityRole="header" style={[styles.flex, styles.strong]}>
                  {shop.name}
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Chia sẻ quán" hitSlop={8} onPress={onShare} style={styles.icon}>
                  <Share2 size={22} color={theme.text} />
                </Pressable>
              </View>
              {shop.address ? (
                <Text variant="bodySm" color={theme.textTertiary}>
                  {shop.address}
                </Text>
              ) : null}
              <View style={styles.ratingRow}>
                <Star size={16} color="#F5A524" fill="#F5A524" />
                <Text variant="body" style={styles.strong}>
                  {shop.ratingAverage != null ? shop.ratingAverage.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : 'Chưa có'}
                </Text>
                <View style={[styles.dot, { backgroundColor: theme.textDisabled }]} />
                <Text variant="bodySm" color={theme.textTertiary}>
                  {count.toLocaleString('vi-VN')} lượt xếp hạng
                </Text>
              </View>
            </View>
          ) : null}

          <View style={[styles.tabs, { borderBottomColor: theme.divider }]}>
            {PARTS.map((p) => (
              <Pressable key={p.value} accessibilityRole="button" onPress={() => scroll.current?.scrollTo({ y: offsetOf(p.value), animated: true })} style={styles.tab}>
                <Text variant="bodySm" style={styles.strong}>
                  {p.label}
                </Text>
              </Pressable>
            ))}
          </View>
          </View>

          {/* reviews */}
          <View onLayout={at('reviews')} style={styles.part}>
            <View style={styles.partHead}>
              <Text variant="titleSm" style={[styles.flex, styles.strong]} accessibilityRole="header">
                Bài đánh giá
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Xem đánh giá và nhận xét" hitSlop={8} onPress={() => setRatingsOpen(true)} style={styles.icon}>
                <ArrowRight size={22} color={theme.text} />
              </Pressable>
            </View>

            {(info.data?.featured ?? []).length > 0 ? (
              <>
                <Text variant="titleSm" style={[styles.strong, styles.subHead]}>
                  Thực đơn đặc tuyển
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.featured}>
                  {(info.data?.featured ?? []).map((d) => (
                    <Pressable key={d.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/customer/vendor', params: { id } })} style={styles.dish}>
                      <View style={[styles.dishPhoto, { backgroundColor: theme.imageSlot }]}>
                        <Image source={d.photoUrl ? { uri: d.photoUrl } : mockPhoto(d.id ?? '', d.name ?? '')} accessibilityLabel="" contentFit="cover" style={StyleSheet.absoluteFill} />
                      </View>
                      <Text variant="bodySm" numberOfLines={2}>
                        {d.name}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            ) : null}

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Lọc theo: ${SORTS.find((s) => s.value === sort)?.label}`} onPress={() => setSortOpen(true)} style={[styles.chip, { borderColor: theme.border }]}>
                <Text variant="bodySm" color={theme.textTertiary}>
                  Lọc theo:
                </Text>
                <Text variant="bodySm" style={styles.strong}>
                  {SORTS.find((s) => s.value === sort)?.label}
                </Text>
                <ChevronDown size={16} color={theme.text} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                aria-pressed={withPhotos}
                onPress={() => setWithPhotos((v) => !v)}
                style={[styles.chip, withPhotos ? { backgroundColor: theme.text, borderColor: theme.text } : { borderColor: theme.border }]}
              >
                <Text variant="bodySm" color={withPhotos ? WHITE : theme.text} style={styles.strong}>
                  Có hình ảnh
                </Text>
              </Pressable>
            </ScrollView>

            {first && items.length === 0 ? (
              <Text variant="bodySm" muted style={styles.empty}>
                {withPhotos ? 'Chưa có đánh giá nào kèm hình ảnh.' : 'Chưa có đánh giá nào.'}
              </Text>
            ) : null}
            {items.map((r, i) => (
              <ReviewRow key={r.id} review={r} divider={i > 0} onMore={session ? () => setMenuFor(r.id ?? null) : undefined} />
            ))}
            {reviews.hasNextPage ? (
              <Pressable accessibilityRole="button" disabled={reviews.isFetchingNextPage} onPress={() => void reviews.fetchNextPage()} style={[styles.more, { borderColor: theme.border }]}>
                <Text variant="bodySm" style={styles.strong}>
                  {reviews.isFetchingNextPage ? 'Đang tải…' : 'Xem thêm đánh giá'}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {/* photos */}
          <View onLayout={at('photos')} style={styles.part}>
            <Text variant="titleSm" style={[styles.strong, styles.padded]} accessibilityRole="header">
              Hình ảnh
            </Text>
            {photos.length === 0 ? (
              <Text variant="bodySm" muted style={styles.empty}>
                Chưa có hình ảnh nào từ khách.
              </Text>
            ) : (
              <View style={styles.grid}>
                {photos.slice(0, 9).map((url) => (
                  <View key={url} style={[styles.gridCell, { backgroundColor: theme.imageSlot }]}>
                    <Image source={{ uri: url }} accessibilityLabel="Ảnh khách chụp" contentFit="cover" style={StyleSheet.absoluteFill} />
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* details */}
          <View onLayout={at('details')} style={styles.part}>
            <Text variant="titleSm" style={[styles.strong, styles.padded]} accessibilityRole="header">
              Chi tiết
            </Text>
            {info.data?.lat != null && info.data?.lng != null ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Xem quán trên bản đồ"
                onPress={() => router.push({ pathname: '/customer/shop-map', params: { lat: String(info.data!.lat), lng: String(info.data!.lng), name: shop?.name ?? '' } })}
                style={styles.map}
              >
                <View pointerEvents="none">
                  <OsmMap lat={info.data.lat} lng={info.data.lng} height={MAP_HEIGHT} pinColor={theme.accent} />
                </View>
              </Pressable>
            ) : null}
            {shop?.address ? (
              <DetailRow icon={<MapPin size={20} color={theme.text} />} action={<CopyAddress value={shop.address} />}>
                <Text variant="bodySm">{[formatDistance(shop.distanceKm), shop.address].filter(Boolean).join(' · ')}</Text>
              </DetailRow>
            ) : null}
            {scheduleText(info.data) ? (
              <DetailRow icon={<Clock size={20} color={theme.text} />}>
                <Text variant="bodySm">{scheduleText(info.data)}</Text>
              </DetailRow>
            ) : null}
            {info.data?.phone ? (
              <DetailRow icon={<Phone size={20} color={theme.text} />} onPress={() => void Linking.openURL(`tel:${info.data!.phone}`)}>
                <Text variant="bodySm">{info.data.phone}</Text>
              </DetailRow>
            ) : null}
            {info.data?.website ? (
              <DetailRow icon={<Globe size={20} color={theme.text} />} onPress={() => void Linking.openURL(info.data!.website!)}>
                <Text variant="bodySm" color={theme.link} numberOfLines={1}>
                  {info.data.website.replace(/^https?:\/\//, '')}
                </Text>
              </DetailRow>
            ) : null}
          </View>
        </ScrollView>

        <RatingsSheet visible={ratingsOpen} onClose={() => setRatingsOpen(false)} average={first?.ratingAverage} count={first?.ratingCount ?? 0} breakdown={first?.ratingBreakdown} />
        <Sheet visible={sortOpen} onClose={() => setSortOpen(false)} title="Lọc theo">
          <View accessibilityRole="radiogroup">
            {SORTS.map((s) => {
              const on = s.value === sort
              return (
                <Pressable
                  key={s.value}
                  accessibilityRole="radio"
                  aria-checked={on}
                  onPress={() => {
                    setSort(s.value)
                    setSortOpen(false)
                  }}
                  style={styles.sortRow}
                >
                  <Text variant="body" style={[styles.flex, on && styles.strong]}>
                    {s.label}
                  </Text>
                  {on ? <Check size={20} color={theme.text} /> : null}
                </Pressable>
              )
            })}
          </View>
        </Sheet>
        <ReviewMenuSheet reviewId={menuFor} onClose={() => setMenuFor(null)} />
      </View>
    </FeedbackRegion>
  )
}

/** One review: who wrote it and how many they wrote, the menu; the stars and when; the photos; the words. */
function ReviewRow({ review, divider, onMore }: { review: Review; divider: boolean; onMore?: () => void }) {
  const theme = useTheme()
  const name = review.reviewerName ?? 'Khách'
  return (
    <View style={[styles.review, divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.divider }]}>
      <View style={styles.reviewHead}>
        <View style={[styles.avatar, { backgroundColor: theme.surfaceStrong }]}>
          <Text variant="body" style={styles.strong}>
            {name.charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text variant="body" style={styles.strong} numberOfLines={1}>
            {name}
          </Text>
          <Text variant="caption" color={theme.textTertiary}>
            {review.reviewerReviewCount ?? 1} bài đánh giá
          </Text>
        </View>
        {onMore ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Tuỳ chọn cho bài nhận xét" hitSlop={10} onPress={onMore} style={styles.icon}>
            <EllipsisVertical size={20} color={theme.textTertiary} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.reviewMeta}>
        <Stars value={review.rating ?? 0} size={14} />
        <Text color={theme.textTertiary} style={styles.small}>
          {ago(review.createdAt)}
        </Text>
      </View>
      {(review.photoUrls ?? []).length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.reviewPhotos}>
          {(review.photoUrls ?? []).map((url) => (
            <View key={url} style={[styles.reviewPhoto, { backgroundColor: theme.imageSlot }]}>
              <Image source={{ uri: url }} accessibilityLabel="Ảnh khách chụp" contentFit="cover" style={StyleSheet.absoluteFill} />
            </View>
          ))}
        </ScrollView>
      ) : null}
      {review.comment ? <Text variant="bodySm">{review.comment}</Text> : null}
    </View>
  )
}

function DetailRow({ icon, action, onPress, children }: { icon: ReactNode; action?: ReactNode; onPress?: () => void; children: ReactNode }) {
  const body = (
    <>
      {icon}
      <View style={styles.flex}>{children}</View>
      {action}
    </>
  )
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.detail}>
      {body}
    </Pressable>
  ) : (
    <View style={styles.detail}>{body}</View>
  )
}

/** Copies the address; the icon turns into a tick for a moment. */
function CopyAddress({ value }: { value: string }) {
  const theme = useTheme()
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(false), 2000)
    return () => clearTimeout(t)
  }, [done])
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={done ? 'Đã sao chép địa chỉ' : 'Sao chép địa chỉ'}
      hitSlop={10}
      onPress={async () => {
        await Clipboard.setStringAsync(value)
        setDone(true)
      }}
      style={styles.icon}
    >
      {done ? <Check size={20} color={theme.text} /> : <Copy size={20} color={theme.text} />}
    </Pressable>
  )
}

function Glass({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={styles.glass}>
      {children}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  strong: { fontFamily: fonts.semibold },
  cover: { height: COVER_HEIGHT, overflow: 'hidden' },
  dim: { backgroundColor: 'rgba(0,0,0,0.38)' },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
  glass: { width: 40, height: 40, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: GLASS },
  delivery: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, height: 40, paddingHorizontal: spacing.md, borderRadius: radius.full, backgroundColor: GLASS },
  head: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.xs },
  nameRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  icon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  dot: { width: 3, height: 3, borderRadius: radius.full },
  tabs: { flexDirection: 'row', gap: spacing.xl, paddingHorizontal: spacing.lg, marginTop: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  tab: { minHeight: touchTarget.min, justifyContent: 'center' },
  part: { paddingTop: spacing.xl, gap: spacing.md },
  partHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg },
  subHead: { paddingHorizontal: spacing.lg, marginTop: spacing.xs },
  padded: { paddingHorizontal: spacing.lg },
  featured: { paddingHorizontal: spacing.lg, gap: spacing.md },
  dish: { width: 120, gap: spacing.xs },
  dishPhoto: { width: 120, height: 120, borderRadius: radius.lg, overflow: 'hidden' },
  filters: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, paddingHorizontal: spacing.md, borderRadius: radius.full, borderWidth: 1 },
  empty: { paddingHorizontal: spacing.lg },
  review: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { width: 40, height: 40, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  reviewMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  small: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 14 },
  reviewPhotos: { gap: spacing.xs },
  reviewPhoto: { width: 96, height: 96, borderRadius: radius.lg, overflow: 'hidden' },
  more: { marginHorizontal: spacing.lg, height: 40, borderRadius: radius.full, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, paddingHorizontal: spacing.lg },
  gridCell: { width: '32.6%', aspectRatio: 1, overflow: 'hidden', borderRadius: radius.sm },
  map: { marginHorizontal: spacing.lg, borderRadius: radius.lg, overflow: 'hidden' },
  detail: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget.min, paddingHorizontal: spacing.lg },
  sortRow: { flexDirection: 'row', alignItems: 'center', minHeight: touchTarget.large },
})
