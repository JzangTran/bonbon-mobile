import { useLocalSearchParams, useRouter } from 'expo-router'
import { ChevronLeft } from 'lucide-react-native'
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { OsmMap, Text, fonts, overlayShadow, radius, spacing, useTheme } from '@/shared/ui'

/** bonbon's own map with the shop's pin, opened from the map on its details page (owner 2026-12-11). */
export default function ShopMapScreen() {
  const { lat, lng, name } = useLocalSearchParams<{ lat: string; lng: string; name?: string }>()
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <OsmMap lat={Number(lat)} lng={Number(lng)} height={height} pinColor={theme.accent} />
      <View style={[styles.bar, { top: insets.top + spacing.sm }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/customer'))}
          style={[styles.back, overlayShadow, { backgroundColor: theme.surface }]}
        >
          <ChevronLeft size={22} color={theme.text} />
        </Pressable>
        {name ? (
          <View style={[styles.name, overlayShadow, { backgroundColor: theme.surface }]}>
            <Text variant="bodySm" numberOfLines={1} style={styles.strong}>
              {name}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  strong: { fontFamily: fonts.semibold },
  bar: { position: 'absolute', left: spacing.lg, right: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  back: { width: 40, height: 40, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  name: { flexShrink: 1, height: 40, borderRadius: radius.full, paddingHorizontal: spacing.lg, justifyContent: 'center' },
})
