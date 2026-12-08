import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { ChevronRight, Send, Store } from 'lucide-react-native'
import { useRef, useState } from 'react'
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useDeliveryPoint } from '@/entities/address'
import { ASSISTANT_MAX_TURNS, useAskAssistant, type AssistantLink, type AssistantSuggestion } from '@/entities/assistant'
import { useSession } from '@/entities/session'
import { problemMessage } from '@/shared/api'
import { formatVnd } from '@/shared/lib/format'
import { Button, MascotArt, Notice, Text, fonts, radius, spacing, touchTarget, typography, useTheme } from '@/shared/ui'

type Line = { id: string; fromCustomer: boolean; text: string; dishes?: AssistantSuggestion[]; link?: AssistantLink; failed?: boolean }

const MARK = require('../../../assets/brand/bonbon-mark-128.webp')

const MAX_CHARS = 500
const WELCOME = 'Chào bạn! Bạn đang thèm gì, ăn mấy người, tầm bao nhiêu tiền? Mình chọn giúp vài món từ các quán giao tới chỗ bạn. Bạn cũng có thể hỏi về quán, đơn hàng hay cách dùng app.'
const STARTERS = ['Trưa nay ăn gì dưới 50k?', 'Quán nào gần nhất?', 'Đơn của tôi đâu rồi?', 'Một món nước nóng hổi']

/**
 * "Hỏi AI" (owner 2026-12-07): a chat with the dish assistant. Each answer may come with a few dishes, every one from a shop that
 * delivers to the current delivery point; a dish opens its shop. The conversation lives on this page only.
 */
export default function CustomerAssistantScreen() {
  const theme = useTheme()
  const router = useRouter()
  const { session } = useSession()
  const point = useDeliveryPoint(!!session)
  const ask = useAskAssistant()
  const list = useRef<FlatList<Line>>(null)
  const [lines, setLines] = useState<Line[]>([])
  const [text, setText] = useState('')
  const counter = useRef(0)
  const nextId = () => String(++counter.current)

  const send = (question: string) => {
    const position = point.position
    const asked = question.trim()
    if (!position || !asked || ask.isPending) return
    const mine: Line = { id: nextId(), fromCustomer: true, text: asked }
    // a question that failed before is asked again rather than kept twice
    const before = lines.filter((l) => !l.failed)
    const history = [...before, mine].slice(-ASSISTANT_MAX_TURNS)
    setLines([...before, mine])
    setText('')
    ask.mutate(
      { lat: position.lat, lng: position.lng, messages: history.map((l) => ({ role: l.fromCustomer ? 'USER' : 'ASSISTANT', text: l.text })) },
      {
        onSuccess: (reply) =>
          setLines((now) => [...now, { id: nextId(), fromCustomer: false, text: reply.reply ?? '', dishes: reply.dishes ?? [], link: reply.link }]),
        onError: (error) =>
          setLines((now) => [...now, { id: nextId(), fromCustomer: false, failed: true, text: problemMessage(error, 'Trợ lý chưa trả lời được, bạn thử lại nhé.') }]),
      },
    )
  }

  // where an answer points: a shop, one of the customer's orders, or a help article (the help center opened at it)
  const openLink = (link: AssistantLink) => {
    if (!link.id) return
    if (link.kind === 'ORDER') router.push({ pathname: '/customer/order', params: { id: link.id } })
    else if (link.kind === 'HELP_ARTICLE') router.push({ pathname: '/customer/help', params: { article: link.id } })
    else router.push({ pathname: '/customer/vendor', params: { id: link.id } })
  }

  const retry = () => {
    const last = [...lines].reverse().find((l) => l.fromCustomer)
    if (!last) return
    setLines((now) => now.filter((l) => !l.failed && l.id !== last.id))
    send(last.text)
  }

  if (!point.loading && !point.position) {
    return (
      <SafeAreaView edges={['bottom']} style={[styles.root, styles.padded, { backgroundColor: theme.background }]}>
        <Notice tone="warning" message="Chọn địa chỉ giao hàng trước: trợ lý chỉ gợi ý món từ các quán giao tới địa chỉ của bạn." />
        <Button title="Chọn địa chỉ" onPress={() => router.push('/customer/delivery-address')} fullWidth />
      </SafeAreaView>
    )
  }

  const canSend = !!point.position && !!text.trim() && !ask.isPending
  return (
    <SafeAreaView edges={['bottom']} style={[styles.root, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 96 : 0}>
        <FlatList
          ref={list}
          data={lines}
          keyExtractor={(l) => l.id}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
          ListHeaderComponent={
            <View style={styles.welcome}>
              <AssistantBubble text={WELCOME} />
              {point.text ? (
                <Text variant="caption" muted numberOfLines={1}>
                  Giao tới: {point.text}
                </Text>
              ) : null}
              {lines.length === 0 ? (
                <View style={styles.starters}>
                  {STARTERS.map((s) => (
                    <Pressable
                      key={s}
                      accessibilityRole="button"
                      onPress={() => send(s)}
                      style={({ pressed }) => [styles.starter, { borderColor: theme.accentBorder, backgroundColor: pressed ? theme.accentSubtle : theme.surface }]}
                    >
                      <Text variant="bodySm">{s}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          }
          renderItem={({ item }) =>
            item.fromCustomer ? (
              <View style={[styles.mine, { backgroundColor: theme.primary }]}>
                <Text color={theme.onPrimary}>{item.text}</Text>
              </View>
            ) : (
              <View style={styles.answer}>
                <AssistantBubble text={item.text} failed={item.failed} />
                {item.failed ? <Button title="Thử lại" variant="outline" onPress={retry} /> : null}
                {item.link?.id ? <LinkChip link={item.link} onPress={() => openLink(item.link!)} /> : null}
                {item.dishes && item.dishes.length > 0 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dishes}>
                    {item.dishes.map((s) => (
                      <DishCard key={s.dish?.id} suggestion={s} onPress={() => s.shop?.id && router.push({ pathname: '/customer/vendor', params: { id: s.shop.id } })} />
                    ))}
                  </ScrollView>
                ) : null}
              </View>
            )
          }
          ListFooterComponent={ask.isPending ? <Thinking /> : undefined}
        />
        <View style={[styles.composer, { borderTopColor: theme.border, backgroundColor: theme.surface }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Hỏi món gì cũng được…"
            placeholderTextColor={theme.textMuted}
            maxLength={MAX_CHARS}
            multiline
            style={[styles.input, typography.body, { borderColor: theme.borderInput, color: theme.text, backgroundColor: theme.background }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Gửi"
            accessibilityState={{ disabled: !canSend }}
            disabled={!canSend}
            onPress={() => send(text)}
            style={[styles.sendButton, { backgroundColor: theme.accent, opacity: canSend ? 1 : 0.4 }]}
          >
            <Send size={20} color="#FFFFFF" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

function AssistantBubble({ text, failed }: { text: string; failed?: boolean }) {
  const theme = useTheme()
  return (
    <View style={styles.assistantRow}>
      <Image source={MARK} style={styles.avatar} contentFit="contain" accessible={false} />
      <View style={[styles.theirs, { backgroundColor: failed ? theme.dangerSubtle : theme.surfaceMuted }]}>
        <Text color={failed ? theme.onDangerSubtle : theme.text}>{text}</Text>
      </View>
    </View>
  )
}

/** While the assistant answers: the bonbon bear looking through its box. */
function Thinking() {
  return (
    <View style={styles.thinking} accessibilityRole="progressbar" accessibilityLabel="Đang tìm câu trả lời">
      <MascotArt pose="discover" width={84} />
      <Text variant="bodySm" muted>
        Đang tìm câu trả lời…
      </Text>
    </View>
  )
}

function LinkChip({ link, onPress }: { link: AssistantLink; onPress: () => void }) {
  const theme = useTheme()
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => [styles.link, { borderColor: theme.accentBorder, backgroundColor: pressed ? theme.accentSubtle : theme.surface }]}
    >
      <Text variant="bodySm" style={styles.dishName}>
        {link.label}
      </Text>
      <ChevronRight size={16} color={theme.text} />
    </Pressable>
  )
}

function DishCard({ suggestion: { dish, shop }, onPress }: { suggestion: AssistantSuggestion; onPress: () => void }) {
  const theme = useTheme()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${dish?.name}, ${shop?.name}`} onPress={onPress} style={({ pressed }) => [styles.card, { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.8 : 1 }]}>
      {dish?.photoUrl ? (
        <Image source={{ uri: dish.photoUrl }} style={styles.photo} contentFit="cover" />
      ) : (
        <View style={[styles.photo, styles.noPhoto, { backgroundColor: theme.surfaceMuted }]}>
          <Store size={28} color={theme.textMuted} />
        </View>
      )}
      <View style={styles.cardBody}>
        <Text variant="bodySm" numberOfLines={2} style={styles.dishName}>
          {dish?.name}
        </Text>
        <Text variant="bodySm" color={theme.accent} style={styles.dishName}>
          {formatVnd(dish?.price)}
        </Text>
        <Text variant="caption" muted numberOfLines={1}>
          {shop?.name}
          {shop?.distanceKm != null ? ` · ${shop.distanceKm.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km` : ''}
          {shop?.open === false ? ' · Đang đóng' : ''}
        </Text>
      </View>
    </Pressable>
  )
}

const CARD_WIDTH = 168
const AVATAR = 28

const styles = StyleSheet.create({
  root: { flex: 1 },
  padded: { padding: spacing.lg, gap: spacing.md },
  list: { padding: spacing.md, gap: spacing.md },
  welcome: { gap: spacing.sm, marginBottom: spacing.md },
  starters: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginLeft: AVATAR + spacing.sm },
  starter: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  mine: { alignSelf: 'flex-end', maxWidth: '85%', borderRadius: radius.media, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  answer: { gap: spacing.sm, alignItems: 'flex-start' },
  assistantRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, maxWidth: '90%' },
  avatar: { width: AVATAR, height: AVATAR },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: AVATAR + spacing.sm, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.md, minHeight: touchTarget.min - 8 },
  theirs: { flexShrink: 1, borderRadius: radius.media, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  dishes: { gap: spacing.sm, paddingLeft: AVATAR + spacing.sm },
  card: { width: CARD_WIDTH, borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  photo: { width: CARD_WIDTH, height: 104 },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  cardBody: { padding: spacing.sm, gap: 2 },
  dishName: { fontFamily: fonts.semibold },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, padding: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, minHeight: touchTarget.min, maxHeight: 120, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, fontFamily: fonts.regular },
  sendButton: { width: touchTarget.min, height: touchTarget.min, borderRadius: touchTarget.min / 2, alignItems: 'center', justifyContent: 'center' },
})
