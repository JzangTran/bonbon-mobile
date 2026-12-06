import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Linking } from 'react-native'
import { useSession, type Role } from '@/entities/session'
import { api, problemCode, problemMessage } from '@/shared/api'
import { env } from '@/shared/config/env'
import { Button, Card, Checkbox, Input, Notice, Screen, Text, spacing, useTheme } from '@/shared/ui'

function useDocument(type: 'SELLER_TERMS' | 'PRIVACY_POLICY') {
  return useQuery({
    queryKey: ['legal-document', type],
    queryFn: async () => {
      const { data, error } = await api.GET('/api/legal/documents/{type}', { params: { path: { type } } })
      if (error || !data) throw error
      return data
    },
  })
}

/**
 * "Đăng ký trở thành người bán hàng": the signed-in customer opens a seller account with the same email and a password of its own.
 * The seller account is linked to this one, so the app switches to it without signing in again and the shop application starts
 * there. When the email already has a seller account, its password links the two instead (link-accounts.md).
 */
export default function BecomeSellerScreen() {
  const theme = useTheme()
  const { session, signIn } = useSession()
  const terms = useDocument('SELLER_TERMS')
  const privacy = useDocument('PRIVACY_POLICY')
  const [accepted, setAccepted] = useState(false)
  const [password, setPassword] = useState('')
  const [linkExisting, setLinkExisting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const switchToSeller = async () => {
    if (!session) return
    const switched = await api.POST('/api/auth/switch-role', { body: { role: 'SELLER' } })
    const tokens = switched.data?.tokens
    const user = switched.data?.user
    if (!tokens?.accessToken || !tokens.refreshToken || !user?.id) {
      setError(problemMessage(switched.error))
      return
    }
    // The seller route group replaces this one through the root layout's guards.
    await signIn({
      userId: user.id,
      email: user.email ?? session.email,
      name: user.name ?? session.name,
      role: 'SELLER',
      availableRoles: (user.availableRoles ?? ['CUSTOMER', 'SELLER']) as Role[],
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    })
  }

  const submit = async () => {
    if (!session || !terms.data?.id || !privacy.data?.id || !password) return
    setError(null)
    setBusy(true)
    if (linkExisting) {
      const linked = await api.POST('/api/auth/link', { body: { password } })
      if (!linked.data) {
        setBusy(false)
        setError(problemMessage(linked.error))
        return
      }
    } else {
      const created = await api.POST('/api/auth/register', {
        body: { email: session.email, password, role: 'SELLER', acceptedDocumentIds: [terms.data.id, privacy.data.id] },
      })
      if (!created.data) {
        setBusy(false)
        if (problemCode(created.error) === 'ACCOUNT_EXISTS_LINK_INSTEAD') {
          setLinkExisting(true)
          setPassword('')
        }
        setError(problemMessage(created.error))
        return
      }
    }
    await switchToSeller()
    setBusy(false)
  }

  return (
    <Screen>
      <Text variant="headline" accessibilityRole="header">
        Trở thành người bán hàng
      </Text>
      <Text muted>Mở quán trên bonbon bằng một tài khoản bán hàng riêng, cùng email này nhưng có mật khẩu riêng. Hai tài khoản được liên kết nên bạn chuyển qua lại trong app mà không cần đăng nhập lại, và vẫn đặt món như bình thường.</Text>
      <Card>
        <Text variant="titleSm">Sau khi đăng ký</Text>
        <Text muted>1. Điền hồ sơ quán bằng tài khoản bán hàng.</Text>
        <Text muted>2. bonbon duyệt hồ sơ.</Text>
        <Text muted>3. Bạn nhận đơn ngay trong app này, ở chế độ người bán.</Text>
      </Card>
      <Checkbox checked={accepted} onChange={setAccepted}>
        Tôi đồng ý với{' '}
        <Text variant="bodySm" color={theme.link} onPress={() => Linking.openURL(`${env.webUrl}/legal/SELLER_TERMS`)}>
          {terms.data?.title ?? 'Điều khoản dành cho người bán'}
        </Text>{' '}
        và đã đọc{' '}
        <Text variant="bodySm" color={theme.link} onPress={() => Linking.openURL(`${env.webUrl}/legal/PRIVACY_POLICY`)}>
          {privacy.data?.title ?? 'Chính sách quyền riêng tư'}
        </Text>
        .
      </Checkbox>
      <Input
        label={linkExisting ? 'Mật khẩu tài khoản bán hàng hiện có' : 'Mật khẩu cho tài khoản bán hàng'}
        secureTextEntry
        autoComplete={linkExisting ? 'current-password' : 'new-password'}
        value={password}
        onChangeText={setPassword}
      />
      <Notice tone="error" message={error} />
      <Button title={linkExisting ? 'Liên kết tài khoản bán hàng' : 'Đăng ký trở thành người bán hàng'} size="lg" fullWidth style={{ marginTop: spacing.md }} disabled={!accepted || !password || !terms.data || !privacy.data} loading={busy} onPress={() => void submit()} />
    </Screen>
  )
}
