import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { useSession } from '@/entities/session'
import { useJoinGroupCart } from '@/entities/group-cart'
import { problemMessage } from '@/shared/api'
import { Button, Card, Input, Notice, Screen, Text } from '@/shared/ui'

/** Joins a group cart with the code a friend shared (group-order.md); a code in the link fills the box. */
export default function GroupJoinScreen() {
  const router = useRouter()
  const { code: linked } = useLocalSearchParams<{ code?: string }>()
  const { session } = useSession()
  const join = useJoinGroupCart()
  const [code, setCode] = useState(linked ?? '')

  const submit = () =>
    join.mutate(code.trim(), { onSuccess: (cart) => router.replace({ pathname: '/customer/group-cart', params: { id: cart.id } }) })

  return (
    <Screen>
      <Card>
        <Text variant="titleSm">Vào giỏ nhóm</Text>
        <Text muted>Nhập mã bạn được bạn bè chia sẻ để cùng chọn món từ một quán. Người tạo giỏ sẽ đặt và trả tiền.</Text>
        <Input label="Mã giỏ nhóm" value={code} onChangeText={(v) => setCode(v.toUpperCase())} autoCapitalize="characters" autoCorrect={false} maxLength={12} />
        {join.isError ? <Notice tone="error" message={problemMessage(join.error)} /> : null}
        {session ? (
          <Button title="Vào giỏ" size="lg" fullWidth disabled={code.trim().length < 4} loading={join.isPending} onPress={submit} />
        ) : (
          <Button title="Đăng nhập để vào giỏ" size="lg" fullWidth onPress={() => router.push('/login')} />
        )}
      </Card>
    </Screen>
  )
}
