import { useMutation, useQuery } from '@tanstack/react-query'
import { CircleAlert } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, TextInput, View } from 'react-native'
import Animated, { SlideInRight, SlideOutLeft } from 'react-native-reanimated'
import { api, problemMessage } from '@/shared/api'
import { Sheet, Text, fonts, radius, spacing, touchTarget, useTheme } from '@/shared/ui'
import type { ReportTarget } from './index'

/** A light red for an armed report button, with dark red words (owner 2026-12-11). */
const SOFT_RED = '#FDE7E9'
const THANKS_MS = 2600

export type ReportReason = { code: string; label: string; needsNote: boolean }

/** The reasons offered for this kind of content, in the admins' order, "Khác" last. */
export function useReportReasons(type: ReportTarget['type'] | null) {
  return useQuery({
    queryKey: ['report-reasons', type],
    enabled: type !== null,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<ReportReason[]> => {
      const { data, error } = await api.GET('/api/reports/reasons', { params: { query: { targetType: type! } } })
      if (error || !data) throw error
      return data.map((r) => ({ code: r.code ?? '', label: r.label ?? '', needsNote: !!r.needsNote }))
    },
  })
}

type Step = 'reasons' | 'confirm' | 'note' | 'thanks'

/**
 * The three dots of a review (owner 2026-12-11): a small sheet with "Báo cáo bài nhận xét", then the report itself rising in its place.
 */
export function ReviewMenuSheet({ reviewId, onClose }: { reviewId: string | null; onClose: () => void }) {
  const theme = useTheme()
  const [reporting, setReporting] = useState<string | null>(null)
  return (
    <>
      <Sheet visible={reviewId !== null && reporting === null} onClose={onClose}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setReporting(reviewId)}
          style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: theme.surfaceMuted }]}
        >
          <CircleAlert size={22} color={theme.text} />
          <Text variant="body">Báo cáo bài nhận xét</Text>
        </Pressable>
      </Sheet>
      <ReviewReportSheet
        reviewId={reporting}
        onClose={() => {
          setReporting(null)
          onClose()
        }}
      />
    </>
  )
}

/**
 * Reporting a review (owner 2026-12-11). One reason from the admins' list; the button stays grey until one is picked, then light
 * red. "Báo cáo" splits into "Huỷ" and "Xác nhận", which sends. "Khác" slides a text box in from the right instead, with "Quay lại"
 * and "Xác nhận" (red once something is written). Once sent, a thank-you slides in the same way and the sheet goes by itself.
 */
export function ReviewReportSheet({ reviewId, onClose }: { reviewId: string | null; onClose: () => void }) {
  return (
    <Sheet visible={reviewId !== null} onClose={onClose}>
      {reviewId ? <ReportBody key={reviewId} reviewId={reviewId} onClose={onClose} /> : null}
    </Sheet>
  )
}

function ReportBody({ reviewId, onClose }: { reviewId: string; onClose: () => void }) {
  const theme = useTheme()
  const reasons = useReportReasons('REVIEW')
  const [step, setStep] = useState<Step>('reasons')
  const [picked, setPicked] = useState<ReportReason | null>(null)
  const [note, setNote] = useState('')
  const send = useMutation({
    mutationFn: async () => {
      const { data, error } = await api.POST('/api/reports', {
        body: { targetType: 'REVIEW', targetId: reviewId, reasonCode: picked!.code, note: note.trim() || undefined },
      })
      if (error || !data) throw error
      return data
    },
    onSuccess: () => setStep('thanks'),
  })
  useEffect(() => {
    if (step !== 'thanks') return
    const id = setTimeout(onClose, THANKS_MS)
    return () => clearTimeout(id)
  }, [step, onClose])

  if (step === 'thanks') {
    return (
      <Animated.View key="thanks" entering={SlideInRight.duration(240)} style={styles.thanks}>
        <Text variant="titleSm" style={styles.strong}>
          Cảm ơn bạn đã báo cáo
        </Text>
        <Text variant="bodySm" muted>
          Chúng tôi sẽ xem xét bài nhận xét này sớm nhất có thể. Mỗi báo cáo của bạn giúp bonbon giữ cho những lời nhận xét luôn trung thực, tôn trọng và an toàn cho mọi người.
        </Text>
      </Animated.View>
    )
  }

  const error = send.isError ? <Text variant="caption" color={theme.danger}>{problemMessage(send.error, 'Chưa gửi được báo cáo, hãy thử lại.')}</Text> : null

  if (step === 'note') {
    const ready = note.trim().length > 0
    return (
      <Animated.View key="note" entering={SlideInRight.duration(240)} exiting={SlideOutLeft.duration(200)} style={styles.body}>
        <Text variant="titleSm" style={styles.strong}>
          Báo cáo bài nhận xét
        </Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          maxLength={500}
          multiline
          autoFocus
          placeholder="Cho chúng tôi biết bài nhận xét này có vấn đề gì"
          placeholderTextColor={theme.textDisabled}
          accessibilityLabel="Mô tả vấn đề"
          style={[styles.note, { borderColor: theme.border, color: theme.text }]}
        />
        {error}
        <View style={styles.pair}>
          <Pressable accessibilityRole="button" onPress={() => setStep('reasons')} style={styles.plain}>
            <Text style={styles.strong}>Quay lại</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={!ready || send.isPending}
            onPress={() => send.mutate()}
            style={[styles.button, styles.flex, { backgroundColor: ready ? theme.danger : theme.surfaceStrong }]}
          >
            <Text color={ready ? '#FFFFFF' : theme.textTertiary} style={styles.strong}>
              Xác nhận
            </Text>
          </Pressable>
        </View>
      </Animated.View>
    )
  }

  return (
    <View style={styles.body}>
      <Text variant="titleSm" style={styles.strong}>
        Báo cáo bài nhận xét
      </Text>
      <View accessibilityRole="radiogroup">
        {(reasons.data ?? []).map((r) => {
          const on = picked?.code === r.code
          return (
            <Pressable
              key={r.code}
              accessibilityRole="radio"
              aria-checked={on}
              onPress={() => {
                setPicked(r)
                setStep('reasons')
              }}
              style={styles.reason}
            >
              <View style={[styles.radio, { borderColor: on ? theme.text : theme.borderInput }]}>{on ? <View style={[styles.radioDot, { backgroundColor: theme.text }]} /> : null}</View>
              <Text variant="body" style={styles.flex}>
                {r.label}
              </Text>
            </Pressable>
          )
        })}
      </View>
      {reasons.isError ? <Text variant="caption" color={theme.danger}>Không tải được danh sách lý do.</Text> : null}
      {error}
      {step === 'confirm' ? (
        <View style={styles.pair}>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.plain}>
            <Text style={styles.strong}>Huỷ</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={send.isPending} onPress={() => send.mutate()} style={[styles.button, styles.flex, { backgroundColor: SOFT_RED }]}>
            <Text color={theme.onDangerSubtle} style={styles.strong}>
              Xác nhận
            </Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          disabled={!picked}
          onPress={() => setStep(picked?.needsNote ? 'note' : 'confirm')}
          style={[styles.button, { backgroundColor: picked ? SOFT_RED : theme.surfaceStrong }]}
        >
          <Text color={picked ? theme.onDangerSubtle : theme.textTertiary} style={styles.strong}>
            Báo cáo
          </Text>
        </Pressable>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  strong: { fontFamily: fonts.semibold },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget.large, paddingHorizontal: spacing.xs, borderRadius: radius.lg },
  body: { gap: spacing.md },
  reason: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget.min, paddingVertical: spacing.xs },
  radio: { width: 22, height: 22, borderRadius: radius.full, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: radius.full },
  button: { height: touchTarget.large, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
  plain: { height: touchTarget.large, paddingHorizontal: spacing.xl, alignItems: 'center', justifyContent: 'center' },
  pair: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  note: { minHeight: 120, borderWidth: 1, borderRadius: radius.lg, padding: spacing.md, fontFamily: fonts.regular, fontSize: 15, textAlignVertical: 'top', outlineWidth: 0, outlineStyle: 'solid', outlineColor: 'transparent' },
  thanks: { gap: spacing.sm, paddingVertical: spacing.md },
})
