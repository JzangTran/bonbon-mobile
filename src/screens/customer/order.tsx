import { useLocalSearchParams, useRouter } from 'expo-router'
import { OrderNow } from './order-now'
import { useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useCart } from '@/entities/cart'
import { useOrderSplit } from '@/entities/group-cart'
import { DELIVERY_INCIDENT_REASONS, OrderStatusBadge, useCustomerLive, useCustomerOrderAction, useMyOrder, type DeliveryIncidentReason, type OrderDetail, type OrderStatus } from '@/entities/order'
import { problemMessage } from '@/shared/api'
import { confirm } from '@/shared/lib/confirm'
import { formatDateTime, formatTime, formatVnd } from '@/shared/lib/format'
import { radius, SkeletonGroup, Skeleton, Button, Card, Notice, Screen, Text, fonts, spacing, useTheme, useFeedback } from '@/shared/ui'
import { OrderTracking, TRACKED } from './order-tracking'
import { NoShowAnswerCard } from './no-show-answer'
import { OrderCaseCard } from './order-case'
import { PaymentCard, RefundCard } from './order-payment'
import { OrderReviewCard } from './order-review'
import { reorder } from './reorder'

const ACTORS: Record<string, string> = { CUSTOMER: 'Bạn', SHOP: 'Quán', SYSTEM: 'Hệ thống', ADMIN: 'Quản trị' }
/** The exact status names of the order state machine, in the timeline (design principle 2). */
const STEP_LABELS: Record<string, string> = {
  PENDING_PAYMENT: 'Chờ thanh toán',
  PLACED: 'Chờ quán xác nhận',
  CONFIRMED: 'Quán đã nhận đơn',
  PREPARING: 'Đang chuẩn bị',
  OUT_FOR_DELIVERY: 'Đang giao',
  DELIVERED: 'Đã giao',
  REJECTED: 'Quán từ chối',
  CANCELLED: 'Đã huỷ',
  NOT_DELIVERED: 'Giao không thành công',
}
const CANCELLABLE: OrderStatus[] = ['PENDING_PAYMENT', 'PLACED', 'CONFIRMED']
const REORDERABLE: OrderStatus[] = ['DELIVERED', 'REJECTED', 'CANCELLED']

/** Follow one order (track-order.md): live status, timeline, cancel, confirm received, and reorder from a past one. */
export default function CustomerOrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const feedback = useFeedback()
  const cart = useCart()
  const live = useCustomerLive() === 'live'
  const order = useMyOrder(id, live)
  const action = useCustomerOrderAction(id)
  const [reordering, setReordering] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const data = order.data
  const status = data?.status as OrderStatus | undefined
  const previous = useRef<OrderStatus | undefined>(undefined)
  // The server has the payment: that, and only that, is the proof (a screenshot of the transfer is not).
  useEffect(() => {
    if (previous.current === 'PENDING_PAYMENT' && status === 'PLACED') feedback.success('Đã thanh toán. Quán xác nhận đơn trong vài phút; sau đó bạn thấy giờ giao dự kiến.')
    previous.current = status
  }, [status, feedback])

  const watch = data?.deliveryWatch
  // a member of a group order reads it; only the host who placed it can act on it
  const readOnly = !!data?.group?.readOnly
  const askCancel = async () => {
    const why = watch?.customerMayCancel
      ? 'Đơn giao trễ hoặc gặp sự cố nên bạn được huỷ miễn phí; tiền đã trả trước được hoàn đủ.'
      : 'Bạn có thể huỷ miễn phí cho đến khi quán bắt đầu chuẩn bị.'
    if (await confirm('Huỷ đơn này?', why, 'Huỷ đơn')) {
      action.mutate('cancel', { onSuccess: () => feedback.success('Đã huỷ đơn. Nếu bạn đã trả trước, bonbon hoàn tiền và báo bạn khi xong.') })
    }
  }

  const startReorder = async () => {
    if (!data) return
    setReordering(true)
    setNotice(null)
    try {
      const result = await reorder(data)
      if (!result) {
        setNotice('Không tải được thực đơn của quán lúc này. Hãy thử lại sau.')
        return
      }
      if (result.lines.length === 0) {
        setNotice(`Các món của đơn này hiện không còn bán${result.dropped.length ? `: ${result.dropped.join(', ')}` : ''}.`)
        return
      }
      if (cart.lines.length > 0 && cart.shop?.id !== result.shop.id) {
        const ok = await confirm('Bắt đầu giỏ hàng mới?', `Giỏ hàng đang có món của “${cart.shop?.name}”. Đặt lại sẽ xoá giỏ cũ.`, 'Xoá và đặt lại')
        if (!ok) return
      }
      cart.replaceAll(result.shop, result.lines)
      const warnings = [
        result.dropped.length ? `Đã bỏ vì không còn bán: ${result.dropped.join(', ')}.` : null,
        result.repriced.length ? `Giá đã đổi: ${result.repriced.join(', ')}.` : null,
        result.shopOpen ? null : 'Quán đang đóng cửa, bạn chưa đặt được lúc này.',
      ].filter(Boolean)
      if (warnings.length > 0) feedback.info(warnings.join(' '))
      router.push('/customer/cart')
    } finally {
      setReordering(false)
    }
  }

  if (data && status && TRACKED.includes(status)) {
    const cancellable = !readOnly && (CANCELLABLE.includes(status) || (status === 'OUT_FOR_DELIVERY' && watch?.customerMayCancel))
    return (
      <OrderTracking
        order={data}
        status={status}
        notice={status === 'OUT_FOR_DELIVERY' && watch ? <DeliveryWatchNotice watch={watch} /> : null}
        actions={
          <>
            {status === 'OUT_FOR_DELIVERY' && !readOnly ? (
              <Button title="Đã nhận được món" size="lg" fullWidth loading={action.isPending} onPress={() => action.mutate('received', { onSuccess: () => feedback.success('Đã xác nhận bạn nhận được món. Chúc bạn ngon miệng; bạn có thể đánh giá quán ở trang đơn.') })} />
            ) : null}
            <View style={styles.pair}>
              <View style={styles.flex}>
                <Button title="Nhắn quán" variant="outline" fullWidth onPress={() => router.push({ pathname: '/customer/chat', params: { vendorId: data.shop?.id ?? '' } })} />
              </View>
              {cancellable ? (
                <View style={styles.flex}>
                  <Button title={status === 'OUT_FOR_DELIVERY' ? 'Huỷ miễn phí' : 'Huỷ đơn'} variant="outline" fullWidth loading={action.isPending} onPress={() => void askCancel()} />
                </View>
              ) : null}
            </View>
            {status === 'OUT_FOR_DELIVERY' && !readOnly ? <NoShowAnswerCard orderId={data.id!} /> : null}
          </>
        }
        details={<OrderDetails order={data} />}
      />
    )
  }

  return (
    <Screen>
      {order.isError ? <Notice tone="error" message={problemMessage(order.error, 'Không tìm thấy đơn hàng này.')} /> : null}
      {order.isLoading ? <OrderSkeleton /> : null}
      {data && status ? (
        <>
          <View style={styles.head}>
            <Text variant="title1">{data.shop?.name}</Text>
            <View style={styles.row}>
              <OrderStatusBadge status={status} />
              <Text variant="bodySm" tone="secondary">
                Đơn #{data.number} · đặt lúc {formatDateTime(data.placedAt)}
              </Text>
            </View>
          </View>
          <OrderNow status={status} address={data.delivery?.address} payExpiresAt={data.payment?.expiresAt} />
          {status === 'OUT_FOR_DELIVERY' && watch ? <DeliveryWatchNotice watch={watch} /> : null}

          {!readOnly && (CANCELLABLE.includes(status) || (status === 'OUT_FOR_DELIVERY' && watch?.customerMayCancel)) ? (
            <Button title={status === 'PENDING_PAYMENT' ? 'Huỷ đơn chưa thanh toán' : status === 'OUT_FOR_DELIVERY' ? 'Huỷ đơn miễn phí' : 'Huỷ đơn'} variant="outline" size="lg" fullWidth loading={action.isPending} onPress={() => void askCancel()} />
          ) : null}
          {status === 'OUT_FOR_DELIVERY' && !readOnly ? (
            <Button title="Đã nhận được món" size="lg" fullWidth loading={action.isPending} onPress={() => action.mutate('received', { onSuccess: () => feedback.success('Đã xác nhận bạn nhận được món. Chúc bạn ngon miệng; bạn có thể đánh giá quán ở trang đơn.') })} />
          ) : null}
          {REORDERABLE.includes(status) ? (
            <Button title="Đặt lại đơn này" size="lg" fullWidth loading={reordering} onPress={() => void startReorder()} />
          ) : null}
          <Notice tone="error" message={notice} />

          {!readOnly && (status === 'OUT_FOR_DELIVERY' || status === 'DELIVERED' || status === 'NOT_DELIVERED' || status === 'CANCELLED') ? <NoShowAnswerCard orderId={data.id!} /> : null}
          {status === 'PENDING_PAYMENT' && !readOnly ? <PaymentCard orderId={data.id!} payment={data.payment} /> : null}
          {data.refund ? <RefundCard orderId={data.id!} refund={data.refund} /> : null}

          {status === 'DELIVERED' && !readOnly ? <OrderCaseCard orderId={data.id!} /> : null}
          {status === 'DELIVERED' && !readOnly ? <OrderReviewCard orderId={data.id!} reviewed={!!data.review} /> : null}

          {data ? <OrderDetails order={data} /> : null}
        </>
      ) : null}
    </Screen>
  )
}

/** The rest of an order: who did what and when, the dishes and the money, where it goes. */
function OrderDetails({ order: data }: { order: OrderDetail }) {
  const theme = useTheme()
  return (
    <>
    <Card>
      <Text variant="titleSm">Tiến trình</Text>
      {(data.timeline ?? []).map((step, index, all) => (
        <View key={index} style={styles.step}>
          <View style={[styles.dot, { backgroundColor: index === all.length - 1 ? theme.primary : theme.borderInput }]} />
          <View style={styles.flex}>
            <Text variant="bodySm" style={index === all.length - 1 ? styles.current : undefined}>
              {STEP_LABELS[step.to ?? ''] ?? step.to}
            </Text>
            <Text variant="caption" muted>
              {ACTORS[step.by ?? ''] ?? step.by} · {formatDateTime(step.at)}
            </Text>
            {step.reason ? (
              <Text variant="caption" muted>
                Lý do: {step.reason}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </Card>

    <Card>
      <Text variant="titleSm">Món đã đặt</Text>
      {(data.items ?? []).map((line, index) => (
        <View key={index} style={[styles.line, { borderTopColor: theme.divider }]}>
          <Text style={styles.money}>{line.quantity}×</Text>
          <View style={styles.flex}>
            <Text>{line.name}</Text>
            {line.orderedBy ? (
              <Text variant="bodySm" muted>
                {line.orderedBy} chọn
              </Text>
            ) : null}
            {(line.options ?? []).length > 0 ? (
              <Text variant="bodySm" muted>
                {(line.options ?? []).map((o) => o.name).join(', ')}
              </Text>
            ) : null}
            {line.note ? (
              <Text variant="bodySm" muted>
                Ghi chú: {line.note}
              </Text>
            ) : null}
          </View>
          <Text style={styles.money}>{formatVnd(line.lineTotal)}</Text>
        </View>
      ))}
      <View style={styles.totals}>
        <Text variant="bodySm" muted>
          Tiền món {formatVnd(data.totals?.itemsTotal)}{data.totals?.discount ? ` · Giảm ${formatVnd(data.totals.discount)}` : ''} · Phí giao {formatVnd(data.totals?.deliveryFee)}
        </Text>
        <Text variant="titleSm" style={styles.money}>
          Tổng cộng {formatVnd(data.totals?.grandTotal)}
        </Text>
        <Text variant="bodySm" muted>
          {data.paymentMethod === 'COD' ? 'Tiền mặt khi nhận hàng' : 'Chuyển khoản cho bonbon'}
          {data.paymentStatus === 'PAID' ? ' · đã thanh toán' : ''}
        </Text>
      </View>
    </Card>

    {data.group ? <SplitCard orderId={data.id!} host={!!data.group.host} /> : null}

    <Card>
      <Text variant="titleSm">Giao đến</Text>
      <Text>{data.delivery?.name}</Text>
      <Text variant="bodySm" muted>
        {data.delivery?.phone}
      </Text>
      <Text variant="bodySm" muted>
        {data.delivery?.address}
      </Text>
      {data.delivery?.note ? (
        <Text variant="bodySm" muted>
          Ghi chú: {data.delivery.note}
        </Text>
      ) : null}
    </Card>
    </>
  )
}

/** Who owes what in a group order: information only, the host paid the whole order and asks the others for their share. */
function SplitCard({ orderId, host }: { orderId: string; host: boolean }) {
  const split = useOrderSplit(orderId, true)
  const shares = split.data?.shares ?? []
  if (shares.length === 0) return null
  return (
    <Card>
      <Text variant="titleSm">Phần của từng người</Text>
      {shares.map((share) => (
        <View key={share.customerId} style={styles.shareRow}>
          <View style={styles.flex}>
            <Text>
              {share.name}
              {share.host ? ' · người đặt' : ''}
            </Text>
            <Text variant="caption" muted>
              Món {formatVnd(share.itemsTotal)}
              {share.discount ? ` · giảm ${formatVnd(share.discount)}` : ''} · phí giao {formatVnd(share.deliveryFee)}
            </Text>
          </View>
          <Text style={styles.money}>{formatVnd(share.total)}</Text>
        </View>
      ))}
      <Text variant="caption" muted>
        {host ? 'Bạn đã trả cả đơn; hãy gửi phần này cho từng người.' : 'Người đặt trả cả đơn; bạn trả phần của mình cho họ.'}
      </Text>
    </Card>
  )
}

/** The order on its way: number, shop and status, then the progress, the dishes and the address. */
function OrderSkeleton() {
  return (
    <SkeletonGroup style={styles.skeleton}>
      <Skeleton width={190} height={32} />
      <Skeleton width={140} height={18} />
      <View style={styles.row}>
        <Skeleton width={88} height={24} radius={radius.pill} />
        <Skeleton width={150} height={14} />
      </View>
      <Card>
        <Skeleton width={100} height={20} />
        {['65%', '50%', '58%'].map((width, step) => (
          <View key={step} style={styles.row}>
            <Skeleton width={12} height={12} radius={radius.pill} />
            <Skeleton width={width as `${number}%`} height={14} />
          </View>
        ))}
      </Card>
      <Card>
        <Skeleton width={120} height={20} />
        {[0, 1].map((dish) => (
          <View key={dish} style={styles.row}>
            <Skeleton width="60%" height={14} />
            <View style={styles.skeletonSpace} />
            <Skeleton width={64} height={14} />
          </View>
        ))}
      </Card>
      <Card>
        <Skeleton width={90} height={20} />
        <Skeleton height={14} />
        <Skeleton width="55%" height={14} />
      </Card>
    </SkeletonGroup>
  )
}

const styles = StyleSheet.create({
  skeleton: { gap: spacing.md },
  skeletonSpace: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flex: 1 },
  head: { gap: spacing.xs },
  step: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  current: { fontFamily: fonts.semibold },
  line: { flexDirection: 'row', gap: spacing.md, borderTopWidth: 1, paddingTop: spacing.sm },
  money: { fontVariant: ['tabular-nums'] },
  pair: { flexDirection: 'row', gap: spacing.sm },
  totals: { gap: spacing.xs, alignItems: 'flex-end' },
  shareRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
})

/** On the way: the expected time, and what the shop reported or that the order is late (report-delivery-incident.md). */
function DeliveryWatchNotice({ watch }: { watch: NonNullable<OrderDetail['deliveryWatch']> }) {
  const incident = watch.incident
  const reason = incident?.reason ? DELIVERY_INCIDENT_REASONS[incident.reason as DeliveryIncidentReason] : null
  if (reason) {
    const note = incident?.note ? ` Quán nhắn: “${incident.note}”.` : ''
    return <Notice tone="warning" message={`Quán báo sự cố: ${reason}. Dự kiến tới lúc ${formatTime(watch.expectedBy)}.${note} Bạn có thể chờ hoặc huỷ miễn phí.`} />
  }
  if (watch.late) return <Notice tone="warning" message={`Đơn đang trễ so với dự kiến (${formatTime(watch.expectedBy)}). Bạn có thể chờ thêm hoặc huỷ miễn phí.`} />
  const shared = watch.runStop && watch.runSize ? ` Quán đang giao ghép ${watch.runSize} đơn gần nhau, đơn của bạn là điểm số ${watch.runStop}.` : ''
  return (
    <Text variant="bodySm" tone="secondary">
      Dự kiến tới lúc {formatTime(watch.expectedBy)}.{shared}
    </Text>
  )
}
