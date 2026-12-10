import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { useSession } from '@/entities/session'
import { useJoinGroupCart } from '@/entities/group-cart'
import { afterSignIn } from '@/features/after-sign-in'
import { problemMessage } from '@/shared/api'
import { Button, Card, Input, Notice, Screen, Text } from '@/shared/ui'

/** Joins a group cart with the code a friend shared (group-order.md); a code in the link fills the box. */
export default function GroupJoinScreen() {
  const router = useRouter()
  const { code: linked } = useLocalSearchParams<{ code?: string }>()
  const { session } = useSession()
  const join = useJoinGroupCart()
  const [code, setCode] = useState(linked ?? '')

  const submit = (value = code) =>
    join.mutate(value.trim(), { onSuccess: (cart) => router.replace({ pathname: '/customer/group-cart', params: { id: cart.id } }) })

  // opened from an invitation link while signed in: join at once, once
  const tried = useRef(false)
  useEffect(() => {
    if (!linked || !session || tried.current) return
    tried.current = true
    submit(linked)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked, session])

  return (
    <Screen>
      <Card>
        <Text variant="titleSm">Vào giỏ nhóm</Text>
        <Text muted>Nhập mã bạn được bạn bè chia sẻ để cùng chọn món từ một quán. Người tạo giỏ sẽ đặt và trả tiền.</Text>
        <Input label="Mã giỏ nhóm" value={code} onChangeText={(v) => setCode(v.toUpperCase())} autoCapitalize="characters" autoCorrect={false} maxLength={12} />
        {join.isError ? <Notice tone="error" message={problemMessage(join.error)} /> : null}
        {session ? (
          <Button title="Vào giỏ" size="lg" fullWidth disabled={code.trim().length < 4} loading={join.isPending} onPress={() => submit()} />
        ) : (
          <Button title="Đăng nhập để vào giỏ" size="lg" fullWidth onPress={() => {
              afterSignIn({ pathname: '/customer/group-join', params: { code: code.trim() } })
              router.push('/login')
            }}
          />
        )}
      </Card>
    </Screen>
  )
}
