import { StyleSheet, View } from 'react-native'
import { passwordProblem, passwordStrength } from '@/shared/lib/validate'
import { Text } from './text'
import { radius, spacing } from './tokens'
import { useTheme } from './theme'

/** A four-step bar under a new password, with the reason the server would refuse it, updated while typing. */
export function PasswordStrength({ password, email, name }: { password: string; email?: string; name?: string }) {
  const theme = useTheme()
  if (!password) return null
  const score = passwordStrength(password, email, name)
  const problem = passwordProblem(password, email, name)
  const color = score <= 1 ? theme.danger : score === 2 ? theme.warning : theme.success
  const labels = ['', 'Yếu', 'Tạm được', 'Mạnh', 'Rất mạnh']
  return (
    <View style={styles.root} accessibilityLiveRegion="polite">
      <View style={styles.bars}>
        {[1, 2, 3, 4].map((i) => (
          <View key={i} style={[styles.bar, { backgroundColor: i <= score ? color : theme.border }]} />
        ))}
      </View>
      <Text variant="caption" color={problem ? theme.danger : theme.textMuted}>
        {problem ?? `Độ mạnh: ${labels[score]}`}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  bars: { flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 4, borderRadius: radius.pill },
})
