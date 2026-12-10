import { Image } from 'expo-image'
import { Check } from 'lucide-react-native'
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { useDisplayCategories } from '@/entities/feed'
import { Skeleton, SkeletonGroup, Text, fonts, radius, spacing, useTheme } from '@/shared/ui'

/**
 * The display categories: a round picture with its name under it, swiped sideways. The chosen ones get a blue ring and a white tick
 * on a blue dot at the lower right of the ring (owner 2026-11-19). Pressing one again clears it.
 */
export function CategoryStrip({ selected, onSelect, style }: { selected: string[]; onSelect: (id: string) => void; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme()
  const categories = useDisplayCategories()
  const list = categories.data ?? []
  if (categories.isLoading) {
    return (
      <SkeletonGroup style={[styles.categories, styles.categoriesLoading, style]}>
        {[0, 1, 2, 3, 4, 5].map((c) => (
          <View key={c} style={styles.category}>
            <Skeleton width={PICTURE} height={PICTURE} radius={radius.full} />
            <Skeleton width={48} height={12} />
          </View>
        ))}
      </SkeletonGroup>
    )
  }
  if (list.length === 0) return null
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.categories, style]}>
      {list.map((c) => {
        const on = selected.includes(c.id)
        return (
          <Pressable key={c.id} accessibilityRole="button" aria-pressed={on} accessibilityLabel={c.name} onPress={() => onSelect(c.id)} style={styles.category}>
            <View style={[styles.ring, { borderColor: on ? theme.accent : 'transparent' }]}>
              <View style={[styles.categoryPicture, { backgroundColor: theme.imageSlot }]}>
                {c.imageUrl ? <Image source={{ uri: c.imageUrl }} accessibilityLabel="" contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
              </View>
              {on ? (
                <View style={[styles.tick, { backgroundColor: theme.accent, borderColor: theme.background }]}>
                  <Check size={11} color="#FFFFFF" strokeWidth={3} />
                </View>
              ) : null}
            </View>
            <Text variant="caption" numberOfLines={1} color={on ? theme.text : theme.textSecondary} style={on ? styles.categoryOn : undefined}>
              {c.name}
            </Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

const PICTURE = 52

const styles = StyleSheet.create({
  categories: { paddingHorizontal: spacing.lg, paddingTop: spacing.xl, paddingBottom: spacing.xxl, gap: spacing.md },
  categoriesLoading: { flexDirection: 'row', overflow: 'hidden' },
  category: { width: 72, alignItems: 'center', gap: spacing.sm },
  ring: { width: PICTURE + 8, height: PICTURE + 8, borderRadius: radius.full, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  categoryPicture: { width: PICTURE, height: PICTURE, borderRadius: radius.full, overflow: 'hidden' },
  tick: { position: 'absolute', right: -1, bottom: -1, width: 20, height: 20, borderRadius: radius.full, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  categoryOn: { fontFamily: fonts.semibold },
})
