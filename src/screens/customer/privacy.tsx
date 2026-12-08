import { useMutation } from '@tanstack/react-query'
import { StyleSheet, View } from 'react-native'
import { api } from '@/shared/api'
import { confirm } from '@/shared/lib/confirm'
import { Button, Screen, Text, spacing, useFeedback, useTheme } from '@/shared/ui'
import { PrivacyCard } from '@/widgets/account-panel'

/** "Quyền riêng tư và dữ liệu": a copy of the data, requests and their history, then the activity the app records and a way to clear it. */
export default function CustomerPrivacyScreen() {
  const theme = useTheme()
  const feedback = useFeedback()
  const clear = useMutation({
    mutationFn: async () => {
      const { data, error } = await api.DELETE('/api/activity/events')
      if (error) throw error
      return data
    },
    onSuccess: () => feedback.success('Đã xoá lịch sử hoạt động. Gợi ý trên trang chủ sẽ không còn dựa trên thói quen cũ.'),
    onError: (e) => feedback.error(e),
  })
  const askAndClear = async () => {
    const ok = await confirm('Xoá lịch sử hoạt động?', 'Những gì bạn đã tìm, đã xem và đã thêm vào giỏ sẽ bị xoá. Đơn hàng không bị ảnh hưởng.', 'Xoá')
    if (ok) clear.mutate()
  }

  return (
    <Screen>
      <PrivacyCard bare />
      <View style={[styles.section, { borderColor: theme.divider }]}>
        <Text variant="titleSm" accessibilityRole="header">
          Lịch sử hoạt động
        </Text>
        <Text variant="bodySm" muted>
          bonbon ghi lại bạn tìm gì, xem quán và món nào, thêm bớt gì trong giỏ, để sắp xếp quán và món hợp ý bạn hơn. Dữ liệu chỉ dùng trong
          bonbon, giữ tối đa 180 ngày và có trong tệp tải dữ liệu.
        </Text>
        <Button title={clear.isPending ? 'Đang xoá…' : 'Xoá lịch sử hoạt động'} variant="outline" onPress={askAndClear} disabled={clear.isPending} />
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm, marginTop: spacing.lg, paddingTop: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth },
})
