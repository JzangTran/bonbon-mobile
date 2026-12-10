import { Image } from 'expo-image'
import { Check, Minus, Plus, X } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MAX_LINE_QUANTITY, type CartLine, type CartShop } from '@/entities/cart'
import type { ShopDish } from '@/entities/vendor'
import { formatVnd } from '@/shared/lib/format'
import { mockPhoto } from '@/shared/lib/mock-photos'
import { Sheet, Text, fonts, radius, spacing, touchTarget, useTheme } from '@/shared/ui'

type Group = NonNullable<ShopDish['optionGroups']>[number]

/** The options a customer starts with: the shop's defaults, as far as each group's maximum allows. */
function initialSelection(dish: ShopDish): string[] {
  const picked: string[] = []
  for (const group of dish.optionGroups ?? []) {
    const defaults = (group.options ?? []).filter((o) => o.defaultChoice && o.available).slice(0, group.max ?? 1)
    picked.push(...defaults.map((o) => o.id!))
  }
  return picked
}

function rule(group: Group) {
  const range = group.min === group.max ? `${group.max}` : `${group.min}–${group.max}`
  return `${group.min === 0 ? 'Tuỳ chọn' : 'Bắt buộc'}, chọn ${range}`
}

/**
 * A dish with its option groups, rising to fill the screen (owner 2026-12-10): the dish's picture across the top with a white round
 * close button on it, the name and price, the description, a light divider, the option groups (black marks with white ticks), a
 * note for the shop and the quantity (round minus and plus), then along the bottom the add button, black once every required
 * group is chosen and grey before. The server checks everything again when the order is placed.
 */
export function DishSheet({
  dish,
  shop,
  canOrder,
  onAdd,
  onClose,
  editing = null,
}: {
  dish: ShopDish | null
  shop: CartShop | null
  /** False when the shop is closed or the dish is sold out: the customer may look, not add. */
  canOrder: boolean
  onAdd: (line: Omit<CartLine, 'key'>) => void
  onClose: () => void
  /** The dish's line already in the cart: the sheet starts from its choices and quantity and saves over it. */
  editing?: CartLine | null
}) {
  // The body is keyed by dish, so choices start over for every dish that is opened.
  return (
    <Sheet visible={dish !== null} onClose={onClose} title={dish?.name ?? ''} fullScreen bare>
      {dish && shop ? <DishForm key={`${dish.id}:${editing?.key ?? ''}`} dish={dish} canOrder={canOrder} onAdd={onAdd} onClose={onClose} editing={editing} /> : null}
    </Sheet>
  )
}

function DishForm({ dish, canOrder, onAdd, onClose, editing }: { dish: ShopDish; canOrder: boolean; onAdd: (line: Omit<CartLine, 'key'>) => void; onClose: () => void; editing: CartLine | null }) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const [selected, setSelected] = useState<string[]>(() => (editing ? editing.options.map((o) => o.id) : initialSelection(dish)))
  const [quantity, setQuantity] = useState(editing?.quantity ?? 1)
  const [note, setNote] = useState(editing?.note ?? '')
  const groups = dish.optionGroups ?? []
  const photo = dish.photoUrl ? { uri: dish.photoUrl } : mockPhoto(dish.id ?? '', dish.name ?? '')

  const chosen = groups.flatMap((g) => (g.options ?? []).filter((o) => selected.includes(o.id!)).map((o) => ({ group: g, option: o })))
  const unit = (dish.price ?? 0) + chosen.reduce((sum, c) => sum + (c.option.priceDelta ?? 0), 0)
  const problem = groups.find((g) => {
    const count = (g.options ?? []).filter((o) => selected.includes(o.id!)).length
    return count < (g.min ?? 0) || count > (g.max ?? 1)
  })

  const toggle = (group: Group, optionId: string) => {
    setSelected((current) => {
      if (current.includes(optionId)) return current.filter((id) => id !== optionId)
      const inGroup = (group.options ?? []).map((o) => o.id!)
      if ((group.max ?? 1) === 1) return [...current.filter((id) => !inGroup.includes(id)), optionId]
      const count = current.filter((id) => inGroup.includes(id)).length
      return count >= (group.max ?? 1) ? current : [...current, optionId]
    })
  }

  const add = () =>
    onAdd({
      menuItemId: dish.id!,
      name: dish.name ?? '',
      basePrice: dish.price ?? 0,
      quantity,
      note: note.trim() || undefined,
      options: chosen.map((c) => ({ id: c.option.id!, group: c.group.name ?? '', name: c.option.name ?? '', priceDelta: c.option.priceDelta ?? 0 })),
    })

  return (
    <View style={styles.page}>
      <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={[styles.picture, { backgroundColor: theme.imageSlot }]}>
          <Image source={photo} accessibilityLabel="" contentFit="cover" style={StyleSheet.absoluteFill} />
        </View>
        <View style={styles.content}>
          <View style={styles.head}>
            <Text variant="title" style={styles.flex} accessibilityRole="header">
              {dish.name}
            </Text>
            <Text variant="titleSm" style={styles.money}>
              {formatVnd(dish.price ?? 0)}
            </Text>
          </View>
          {dish.description ? <Text muted>{dish.description}</Text> : null}
          <View style={[styles.divider, { backgroundColor: theme.divider }]} />
          {groups.map((group) => (
            <View key={group.id} style={styles.group}>
              <Text variant="bodySm" style={styles.groupName}>
                {group.name}{' '}
                <Text variant="caption" muted>
                  {rule(group)}
                </Text>
              </Text>
              {(group.options ?? []).map((option) => {
                const on = selected.includes(option.id!)
                const single = group.max === 1
                return (
                  <Pressable
                    key={option.id}
                    accessibilityRole={single ? 'radio' : 'checkbox'}
                    aria-checked={on}
                    aria-disabled={!option.available}
                    disabled={!option.available || !canOrder}
                    onPress={() => toggle(group, option.id!)}
                    style={styles.option}
                  >
                    <View style={[styles.mark, single ? styles.round : styles.square, { borderColor: on ? theme.text : theme.borderInput, backgroundColor: on ? theme.text : theme.surface }]}>
                      {on ? single ? <View style={styles.dot} /> : <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
                    </View>
                    <Text variant="body" muted={!option.available} style={styles.flex}>
                      {option.name}
                      {option.available ? '' : ' · hết'}
                    </Text>
                    <Text variant="bodySm" muted style={styles.money}>
                      {option.priceDelta ? `+${formatVnd(option.priceDelta)}` : ''}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          ))}
          {canOrder ? (
            <View style={styles.group}>
              <View style={styles.noteHead}>
                <Text variant="bodySm" style={[styles.groupName, styles.flex]}>
                  Thêm lưu ý cho quán
                </Text>
                <View style={[styles.optional, { backgroundColor: theme.surfaceMuted }]}>
                  <Text variant="caption" color={theme.text}>
                    Không bắt buộc
                  </Text>
                </View>
              </View>
              <TextInput
                value={note}
                onChangeText={setNote}
                maxLength={200}
                multiline
                placeholder="Ví dụ: ít cay"
                placeholderTextColor={theme.textDisabled}
                accessibilityLabel="Thêm lưu ý cho quán"
                style={[styles.note, { borderColor: theme.border, color: theme.text }]}
              />
            </View>
          ) : null}
          {canOrder ? (
            // the quantity, under the note (owner 2026-12-10)
            <View style={styles.stepper}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Giảm số lượng"
                disabled={quantity <= 1}
                onPress={() => setQuantity((q) => q - 1)}
                style={[styles.step, { backgroundColor: theme.surfaceMuted, opacity: quantity <= 1 ? 0.5 : 1 }]}
              >
                <Minus size={18} color={theme.text} strokeWidth={2.5} />
              </Pressable>
              <Text variant="titleSm" style={styles.qty}>
                {quantity}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tăng số lượng"
                disabled={quantity >= MAX_LINE_QUANTITY}
                onPress={() => setQuantity((q) => q + 1)}
                style={[styles.step, { backgroundColor: theme.text, opacity: quantity >= MAX_LINE_QUANTITY ? 0.5 : 1 }]}
              >
                <Plus size={18} color="#FFFFFF" strokeWidth={2.5} />
              </Pressable>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* over the picture, where a thumb finds it */}
      <Pressable accessibilityRole="button" accessibilityLabel="Đóng" hitSlop={8} onPress={onClose} style={[styles.close, { top: insets.top + spacing.sm, backgroundColor: theme.surface }]}>
        <X size={20} color={theme.text} />
      </Pressable>

      <View style={[styles.footer, { backgroundColor: theme.surface, paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        {canOrder ? (
          <View style={styles.footerRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={problem ? `Chọn ${problem.name} trước khi thêm` : `${editing ? 'Cập nhật giỏ hàng' : 'Thêm vào giỏ'}, ${formatVnd(unit * quantity)}`}
              disabled={Boolean(problem)}
              onPress={add}
              style={[styles.add, { backgroundColor: problem ? theme.textDisabled : theme.text }]}
            >
              <Text color="#FFFFFF" numberOfLines={1} style={styles.addText}>
                {editing ? 'Cập nhật giỏ hàng' : 'Thêm vào giỏ'} · {formatVnd(unit * quantity)}
              </Text>
            </Pressable>
          </View>
        ) : (
          <Text variant="bodySm" muted>
            {dish.soldOut ? 'Món này đang hết.' : 'Quán đang đóng cửa nên chưa đặt được.'}
          </Text>
        )}
      </View>
    </View>
  )
}

const PICTURE = 280
const STEP = 36

const styles = StyleSheet.create({
  page: { flex: 1 },
  flex: { flex: 1 },
  scroll: { paddingBottom: spacing.xl },
  picture: { height: PICTURE, overflow: 'hidden' },
  content: { padding: spacing.lg, gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  divider: { height: StyleSheet.hairlineWidth },
  group: { gap: spacing.xs },
  groupName: { fontFamily: fonts.semibold },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget.min },
  mark: { width: 22, height: 22, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  round: { borderRadius: radius.full },
  square: { borderRadius: radius.sm + 2 },
  dot: { width: 8, height: 8, borderRadius: radius.full, backgroundColor: '#FFFFFF' },
  money: { fontVariant: ['tabular-nums'] },
  noteHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  optional: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.sm + 2 },
  note: { minHeight: 72, borderWidth: 1, borderRadius: radius.lg, padding: spacing.md, fontFamily: fonts.regular, fontSize: 15, textAlignVertical: 'top', outlineWidth: 0, outlineStyle: 'solid', outlineColor: 'transparent' },
  close: { position: 'absolute', left: spacing.lg, width: 36, height: 36, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', shadowColor: '#000000', shadowOpacity: 0.16, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, shadowColor: '#000000', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: -2 }, elevation: 8 },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  step: { width: STEP, height: STEP, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingTop: spacing.sm },
  qty: { minWidth: 28, textAlign: 'center', fontVariant: ['tabular-nums'] },
  add: { flex: 1, height: touchTarget.large, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
  addText: { fontFamily: fonts.semibold },
})
