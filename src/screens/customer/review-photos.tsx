import { Image } from 'expo-image'
import { ImagePlus, X } from 'lucide-react-native'
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import { uploadReviewPhoto } from '@/entities/review'
import { problemMessage } from '@/shared/api'
import { pickImages } from '@/shared/lib/pick-image'
import { Text, radius, spacing, useFeedback, useTheme } from '@/shared/ui'

export const MAX_REVIEW_PHOTOS = 5
const TILE = 72

/** A photo on the review form: shown at once from the phone, its key once the upload has finished. */
export type ReviewPhotoDraft = { id: string; uri: string; key?: string; failed?: boolean }

/**
 * Up to five photos for a review (owner 2026-12-11): each one goes up as soon as it is picked and shows a spinner until then; the
 * cross takes it off, a failed one says so and can be taken off. The last tile adds more.
 */
export function ReviewPhotoPicker({ photos, onChange }: { photos: ReviewPhotoDraft[]; onChange: (update: (current: ReviewPhotoDraft[]) => ReviewPhotoDraft[]) => void }) {
  const theme = useTheme()
  const feedback = useFeedback()
  const room = MAX_REVIEW_PHOTOS - photos.length

  const add = async () => {
    const { images, problems } = await pickImages({ limit: room })
    if (problems.length > 0) feedback.error(problems.join('\n'))
    const drafts = images.slice(0, room).map((image, i) => ({ id: `${Date.now()}-${i}`, uri: image.uri, image }))
    if (drafts.length === 0) return
    onChange((current) => [...current, ...drafts.map(({ id, uri }) => ({ id, uri }))])
    for (const d of drafts) {
      uploadReviewPhoto(d.image)
        .then(({ key }) => onChange((current) => current.map((p) => (p.id === d.id ? { ...p, key } : p))))
        .catch((e: unknown) => {
          onChange((current) => current.map((p) => (p.id === d.id ? { ...p, failed: true } : p)))
          feedback.error(problemMessage(e, 'Chưa tải được ảnh, hãy thử lại.'))
        })
    }
  }

  return (
    <View style={styles.wrap}>
      <Text variant="bodySm" muted>
        Ảnh (không bắt buộc, tối đa {MAX_REVIEW_PHOTOS})
      </Text>
      <View style={styles.row}>
        {photos.map((p) => (
          <View key={p.id} style={[styles.tile, { backgroundColor: theme.imageSlot }]}>
            <Image source={{ uri: p.uri }} accessibilityLabel="Ảnh đã chọn" contentFit="cover" style={StyleSheet.absoluteFill} />
            {!p.key && !p.failed ? (
              <View style={[StyleSheet.absoluteFill, styles.veil]}>
                <ActivityIndicator color="#FFFFFF" />
              </View>
            ) : null}
            {p.failed ? (
              <View style={[StyleSheet.absoluteFill, styles.veil]}>
                <Text variant="caption" color="#FFFFFF">
                  Lỗi
                </Text>
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Bỏ ảnh này"
              hitSlop={8}
              onPress={() => onChange((current) => current.filter((x) => x.id !== p.id))}
              style={[styles.remove, { backgroundColor: theme.surface }]}
            >
              <X size={12} color={theme.text} strokeWidth={3} />
            </Pressable>
          </View>
        ))}
        {room > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Thêm ảnh" onPress={() => void add()} style={[styles.tile, styles.add, { borderColor: theme.borderStrong }]}>
            <ImagePlus size={22} color={theme.textTertiary} />
          </Pressable>
        ) : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { width: TILE, height: TILE, borderRadius: radius.lg, overflow: 'hidden' },
  add: { borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  veil: { backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  remove: { position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
})
