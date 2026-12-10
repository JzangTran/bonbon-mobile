import AsyncStorage from '@react-native-async-storage/async-storage'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, Share, StyleSheet, View } from 'react-native'
import { useAddresses, useDeliveryPoint } from '@/entities/address'
import { voucherDiscount, type CartLine } from '@/entities/cart'
import { STATUS_LABEL, useGroupCart, useGroupCartActions, usePlaceGroupOrder, type GroupCartItem } from '@/entities/group-cart'
import { canPayOnline, newIdempotencyKey, useCustomerLive } from '@/entities/order'
import { useSession } from '@/entities/session'
import { useShopMenu, useShopVouchers, voucherCondition, voucherTitle, type ShopDish } from '@/entities/vendor'
import { problemCode, problemMessage } from '@/shared/api'
import { confirm } from '@/shared/lib/confirm'
import { formatVnd } from '@/shared/lib/format'
import { Button, Card, Notice, Screen, Sheet, Text, fonts, radius, spacing, touchTarget, useTheme } from '@/shared/ui'
import { DishSheet } from './dish-sheet'

const PAY_KEY = 'bonbon.lastPaymentMethod'
const DEADLINES = [
  { label: 'Không hạn', minutes: null },
  { label: '15 phút nữa', minutes: 15 },
  { label: '30 phút nữa', minutes: 30 },
  { label: '1 giờ nữa', minutes: 60 },
  { label: '2 giờ nữa', minutes: 120 },
]

const clock = (iso: string) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })

/**
 * A group cart (group-order.md): everybody chooses their own dishes while it is open; the host locks it, picks the address and the
 * way to pay, and places one order for all of it. Prices shown are the shop's current ones; the server checks again when it is placed.
 */
export default function GroupCartScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const theme = useTheme()
  const { session } = useSession()
  const cart = useGroupCart(id, useCustomerLive() === 'live')
  const actions = useGroupCartActions(id)
  const place = usePlaceGroupOrder(id)
  const addresses = useAddresses({ enabled: true })
  const { position } = useDeliveryPoint(true)
  const data = cart.data
  const menu = useShopMenu(data?.shop?.id ?? '', position)
  const [menuOpen, setMenuOpen] = useState(false)
  const [dish, setDish] = useState<ShopDish | null>(null)
  const [deadlineOpen, setDeadlineOpen] = useState(false)
  const [chosenAddress, setChosenAddress] = useState<string | null>(null)
  const [method, setMethod] = useState<'COD' | 'ONLINE'>('COD')
  const vouchers = useShopVouchers(data?.shop?.id ?? '')
  const [voucherCode, setVoucherCode] = useState<string | null>(null)
  const [key, setKey] = useState(newIdempotencyKey)
  useEffect(() => {
    void AsyncStorage.getItem(PAY_KEY).then((v) => {
      if (v === 'COD' || v === 'ONLINE') setMethod(v)
    })
  }, [])

  if (cart.isError) {
    return (
      <Screen>
        <Notice tone="error" message={problemMessage(cart.error)} />
        <Button title="Về trang chủ" variant="outline" onPress={() => router.dismissTo('/customer')} />
      </Screen>
    )
  }
  if (!data) return <Screen>{null}</Screen>

  const me = session?.userId
  const host = !!data.host
  const open = data.status === 'OPEN'
  const locked = data.status === 'LOCKED'
  const live = open || locked
  const items = data.items ?? []
  const members = data.members ?? []
  const addressList = addresses.data ?? []
  const address = addressList.find((a) => a.id === chosenAddress) ?? addressList.find((a) => a.isDefault) ?? addressList[0]
  const total = data.itemsTotal ?? 0
  const fee = data.freeDeliveryThreshold != null && total >= data.freeDeliveryThreshold ? 0 : (data.deliveryFee ?? 0)
  const belowMinimum = data.minOrderValue != null && total < data.minOrderValue
  const voucher = (vouchers.data ?? []).find((v) => v.code === voucherCode) ?? null
  const voucherShort = voucher?.minOrderValue != null && total < voucher.minOrderValue ? voucher.minOrderValue - total : 0
  const discount = voucher && voucherShort === 0 ? voucherDiscount({ discountType: voucher.discountType ?? '', discountValue: voucher.discountValue ?? 0, maxDiscount: voucher.maxDiscount }, total) : 0
  const grand = total - discount + fee
  const payMethod = method === 'ONLINE' && !canPayOnline(grand) ? 'COD' : method
  const canPlace = host && live && items.length > 0 && !data.hasProblems && !belowMinimum && !!address && data.shop?.open !== false
  const error = [actions.add, actions.change, actions.remove, actions.lock, actions.reopen, actions.cancel, actions.rotate, actions.deadline, actions.kick, actions.leave]
    .map((m) => (m.isError ? m.error : null))
    .find(Boolean)

  const addDish = (line: Omit<CartLine, 'key'>) => {
    actions.add.mutate(
      { menuItemId: line.menuItemId, quantity: line.quantity, optionIds: line.options.map((o) => o.id), ...(line.note ? { note: line.note } : {}) },
      { onSuccess: () => setDish(null) },
    )
  }
  const setQuantity = (item: GroupCartItem, quantity: number) => {
    if (quantity < 1) return actions.remove.mutate(item.id!)
    actions.change.mutate({ itemId: item.id!, body: { menuItemId: item.menuItemId!, quantity, ...(item.note ? { note: item.note } : {}) } })
  }
  const submit = () => {
    if (!address?.id) return
    place.mutate(
      { idempotencyKey: key, body: { addressId: address.id, paymentMethod: payMethod, ...(discount > 0 && voucherCode ? { voucherCode } : {}) } },
      {
        onSuccess: (order) => router.replace({ pathname: '/customer/order', params: { id: order.id } }),
        onError: (problem) => {
          setKey(newIdempotencyKey())
          // a voucher that no longer applies comes off, so the next try shows the real total
          if (problemCode(problem)?.startsWith('VOUCHER_')) setVoucherCode(null)
        },
      },
    )
  }

  return (
    <Screen>
      <Card>
        <Text variant="titleSm">{data.shop?.name}</Text>
        <Text variant="bodySm" muted>
          {STATUS_LABEL[data.status ?? ''] ?? data.status} · {members.length} người
          {data.closesAt && open ? ` · chốt lúc ${clock(data.closesAt)}` : ''}
        </Text>
        {open && members.length >= (data.crowdedFrom ?? 10) ? <Text variant="bodySm">Nhóm đông, nên đặt trước để quán chuẩn bị kịp.</Text> : null}
        {data.shop?.open === false && live ? <Notice tone="warning" message="Quán đang đóng cửa. Giỏ vẫn được giữ, bạn đặt khi quán mở lại." /> : null}
        {host && open && data.code ? (
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text variant="caption" muted>
                Mã mời
              </Text>
              <Text variant="title" style={styles.code} selectable>
                {data.code}
              </Text>
            </View>
            <Button
              title="Chia sẻ"
              variant="outline"
              onPress={() => void Share.share({ message: `Cùng đặt món tại ${data.shop?.name} trên bonbon: mở app, chọn Hoạt động > Vào giỏ nhóm và nhập mã ${data.code}` })}
            />
          </View>
        ) : null}
      </Card>

      {error ? <Notice tone="error" message={problemMessage(error)} /> : null}
      {data.hasProblems && live ? <Notice tone="warning" message="Có món không còn bán. Hãy xoá món đó trước khi đặt." /> : null}

      {members.map((m) => {
        const lines = items.filter((i) => i.memberId === m.customerId)
        return (
          <Card key={m.customerId}>
            <View style={styles.row}>
              <Text variant="titleSm" style={styles.flex}>
                {m.name}
                {m.host ? ' · người tạo' : ''}
                {m.customerId === me ? ' (bạn)' : ''}
              </Text>
              <Text style={styles.money}>{formatVnd(m.itemsTotal ?? 0)}</Text>
              {host && open && !m.host ? (
                <Button
                  title="Mời ra"
                  variant="ghost"
                  onPress={async () => {
                    if (await confirm('Mời ra khỏi giỏ?', `${m.name} và các món của họ sẽ bị xoá khỏi giỏ.`, 'Mời ra')) actions.kick.mutate(m.customerId!)
                  }}
                />
              ) : null}
            </View>
            {lines.length === 0 ? (
              <Text variant="bodySm" muted>
                Chưa chọn món.
              </Text>
            ) : null}
            {lines.map((line) => {
              const mine = line.memberId === me
              return (
                <View key={line.id} style={[styles.line, { borderTopColor: theme.divider }]}>
                  <View style={styles.flex}>
                    <Text style={line.available === false ? { color: theme.danger } : undefined}>{line.name}</Text>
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
                    <Text variant="bodySm" style={styles.money}>
                      {line.available === false ? 'Không còn bán' : `${formatVnd(line.unitPrice ?? 0)} × ${line.quantity} = ${formatVnd(line.lineTotal ?? 0)}`}
                    </Text>
                  </View>
                  {open && mine ? (
                    <View style={styles.stepper}>
                      <Button title="−" variant="outline" accessibilityLabel={`Giảm ${line.name}`} onPress={() => setQuantity(line, (line.quantity ?? 1) - 1)} />
                      <Text style={styles.qty}>{line.quantity}</Text>
                      <Button title="+" variant="outline" accessibilityLabel={`Tăng ${line.name}`} onPress={() => setQuantity(line, (line.quantity ?? 1) + 1)} />
                    </View>
                  ) : open && host ? (
                    <Button title="Xoá" variant="ghost" onPress={() => actions.remove.mutate(line.id!)} />
                  ) : (
                    <Text style={styles.qty}>×{line.quantity}</Text>
                  )}
                </View>
              )
            })}
          </Card>
        )
      })}

      {open ? <Button title="+ Thêm món của tôi" size="lg" fullWidth onPress={() => setMenuOpen(true)} /> : null}

      <Card>
        <View style={styles.sum}>
          <Text muted>Tiền món cả nhóm</Text>
          <Text style={styles.money}>{formatVnd(total)}</Text>
        </View>
        {discount > 0 ? (
          <View style={styles.sum}>
            <Text muted>Ưu đãi {voucherCode}</Text>
            <Text color={theme.link} style={styles.money}>
              −{formatVnd(discount)}
            </Text>
          </View>
        ) : null}
        <View style={styles.sum}>
          <Text muted>Phí giao</Text>
          <Text style={styles.money}>{fee === 0 ? 'Miễn phí' : formatVnd(fee)}</Text>
        </View>
        <View style={styles.sum}>
          <Text variant="titleSm">Tổng cộng</Text>
          <Text variant="titleSm" style={styles.money}>
            {formatVnd(grand)}
          </Text>
        </View>
        {belowMinimum && data.minOrderValue != null ? (
          <Text variant="bodySm" color={theme.onWarningSubtle}>
            Đơn tối thiểu của quán là {formatVnd(data.minOrderValue)}, còn thiếu {formatVnd(data.minOrderValue - total)}.
          </Text>
        ) : null}
        <Text variant="caption" muted>
          Người tạo trả cả đơn rồi chia lại với mọi người ngoài ứng dụng. Phần của từng người hiện ở trang đơn sau khi đặt.
        </Text>
      </Card>

      {host && live ? (
        <Card>
          <Text variant="titleSm">Đặt đơn</Text>
          {addressList.map((a) => {
            const selected = a.id === address?.id
            return (
              <Pressable
                key={a.id}
                accessibilityRole="radio"
                aria-checked={selected}
                onPress={() => setChosenAddress(a.id ?? null)}
                style={[styles.option, { borderColor: selected ? theme.primary : theme.borderInput, backgroundColor: selected ? theme.primarySubtle : theme.surface }]}
              >
                <Text variant="bodySm" style={styles.bold}>
                  {a.label}
                </Text>
                <Text variant="bodySm" numberOfLines={2}>
                  {a.detail ? `${a.detail} · ` : ''}
                  {a.formattedAddress}
                </Text>
              </Pressable>
            )
          })}
          {addressList.length === 0 && !addresses.isPending ? <Button title="+ Thêm địa chỉ" fullWidth onPress={() => router.push('/customer/address-form')} /> : null}
          {(['COD', 'ONLINE'] as const).map((m) => {
            const enabled = m === 'COD' || canPayOnline(grand)
            const selected = payMethod === m
            return (
              <Pressable
                key={m}
                accessibilityRole="radio"
                aria-checked={selected}
                aria-disabled={!enabled}
                disabled={!enabled}
                onPress={() => setMethod(m)}
                style={[styles.option, { borderColor: selected ? theme.primary : theme.borderInput, backgroundColor: selected ? theme.primarySubtle : theme.surface, opacity: enabled ? 1 : 0.5 }]}
              >
                <Text variant="bodySm" style={styles.bold}>
                  {m === 'COD' ? 'Tiền mặt khi nhận hàng' : 'Chuyển khoản ngân hàng'}
                </Text>
              </Pressable>
            )
          })}
          {(vouchers.data ?? []).length > 0 ? (
            <>
              <Text variant="bodySm" style={styles.bold}>
                Ưu đãi của quán
              </Text>
              {[null, ...(vouchers.data ?? [])].map((v) => {
                const selected = (v?.code ?? null) === voucherCode
                return (
                  <Pressable
                    key={v?.code ?? 'none'}
                    accessibilityRole="radio"
                    aria-checked={selected}
                    onPress={() => setVoucherCode(v?.code ?? null)}
                    style={[styles.option, { borderColor: selected ? theme.primary : theme.borderInput, backgroundColor: selected ? theme.primarySubtle : theme.surface }]}
                  >
                    <Text variant="bodySm" style={styles.bold}>
                      {v ? `${voucherTitle(v)} · ${v.code}` : 'Không dùng ưu đãi'}
                    </Text>
                    {v ? (
                      <Text variant="caption" muted>
                        {voucherCondition(v)}
                      </Text>
                    ) : null}
                  </Pressable>
                )
              })}
              {voucherShort > 0 ? (
                <Text variant="bodySm" color={theme.onWarningSubtle}>
                  Ưu đãi này cần thêm {formatVnd(voucherShort)} tiền món. Tiền giảm được chia cho mọi người theo phần món của họ.
                </Text>
              ) : discount > 0 ? (
                <Text variant="caption" muted>
                  Tiền giảm được chia cho mọi người theo phần món của họ.
                </Text>
              ) : null}
            </>
          ) : null}
          {place.isError ? <Notice tone="error" message={problemMessage(place.error)} /> : null}
          <Button title={`Đặt đơn nhóm · ${formatVnd(grand)}`} size="lg" fullWidth disabled={!canPlace} loading={place.isPending} onPress={submit} />
        </Card>
      ) : null}

      {data.status === 'PLACED' && data.orderId ? (
        <Button title="Xem đơn" size="lg" fullWidth onPress={() => router.replace({ pathname: '/customer/order', params: { id: data.orderId } })} />
      ) : null}

      {host && live ? (
        <View style={styles.actions}>
          {open ? <Button title="Chốt giỏ" variant="outline" loading={actions.lock.isPending} onPress={() => actions.lock.mutate()} /> : null}
          {locked ? <Button title="Mở lại" variant="outline" loading={actions.reopen.isPending} onPress={() => actions.reopen.mutate()} /> : null}
          {open ? <Button title="Giờ chốt" variant="outline" onPress={() => setDeadlineOpen(true)} /> : null}
          {open ? <Button title="Đổi mã" variant="ghost" onPress={() => actions.rotate.mutate()} /> : null}
          <Button
            title="Huỷ giỏ"
            variant="ghost"
            onPress={async () => {
              if (await confirm('Huỷ giỏ nhóm?', 'Mọi người sẽ được báo và không có đơn nào được đặt.', 'Huỷ giỏ')) actions.cancel.mutate()
            }}
          />
        </View>
      ) : null}
      {!host && open ? (
        <Button
          title="Rời giỏ"
          variant="ghost"
          onPress={async () => {
            if (await confirm('Rời giỏ nhóm?', 'Các món của bạn sẽ bị xoá khỏi giỏ.', 'Rời giỏ')) actions.leave.mutate(undefined, { onSuccess: () => router.dismissTo('/customer') })
          }}
        />
      ) : null}

      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)} title="Chọn món">
        {(menu.data?.sections ?? []).map((section) => (
          <View key={section.id} style={styles.section}>
            <Text variant="titleSm">{section.name}</Text>
            {(section.items ?? []).map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                disabled={item.soldOut}
                onPress={() => {
                  setMenuOpen(false)
                  setDish(item)
                }}
                style={[styles.dish, { borderTopColor: theme.divider, opacity: item.soldOut ? 0.5 : 1 }]}
              >
                <Text style={styles.flex}>{item.name}</Text>
                <Text style={styles.money}>{item.soldOut ? 'Hết món' : formatVnd(item.price ?? 0)}</Text>
              </Pressable>
            ))}
          </View>
        ))}
      </Sheet>
      <DishSheet
        dish={dish}
        shop={data.shop?.id ? { id: data.shop.id, name: data.shop.name ?? '', deliveryFee: 0 } : null}
        canOrder={!dish?.soldOut}
        onAdd={addDish}
        onClose={() => setDish(null)}
      />
      <Sheet visible={deadlineOpen} onClose={() => setDeadlineOpen(false)} title="Giờ chốt giỏ">
        {DEADLINES.map((d) => (
          <Pressable
            key={d.label}
            accessibilityRole="button"
            onPress={() => {
              actions.deadline.mutate(d.minutes === null ? null : new Date(Date.now() + d.minutes * 60_000).toISOString())
              setDeadlineOpen(false)
            }}
            style={styles.dish}
          >
            <Text>{d.label}</Text>
          </Pressable>
        ))}
      </Sheet>
    </Screen>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  code: { fontFamily: fonts.bold, letterSpacing: 2 },
  bold: { fontFamily: fonts.semibold },
  money: { fontVariant: ['tabular-nums'] },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderTopWidth: 1, paddingTop: spacing.sm },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  qty: { minWidth: 24, textAlign: 'center', fontVariant: ['tabular-nums'] },
  sum: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  option: { minHeight: touchTarget.min, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  section: { gap: spacing.xs },
  dish: { minHeight: touchTarget.min, flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderTopWidth: 1 },
})
