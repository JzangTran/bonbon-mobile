import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'expo-router'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { StyleSheet, View } from 'react-native'
import { z } from 'zod'
import { loadLastRole, useSession, type Role } from '@/entities/session'
import { GoogleSignIn } from '@/features/google-sign-in'
import { api, problemCode, problemMessage, type components } from '@/shared/api'
import { Button, Captcha, Checkbox, Input, Notice, Text, spacing, useTheme, useFeedback } from '@/shared/ui'
import { AuthLink, AuthSheet, OrDivider } from '@/widgets/auth-sheet'


const schemaFor = () =>
  z.object({
    email: z
      .string()
      .trim()
      .refine((v) => z.email().safeParse(v).success, 'Email không hợp lệ'),
    password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
  })
type Values = z.infer<ReturnType<typeof schemaFor>>
type LoginResponse = components['schemas']['LoginResponse']

export default function LoginScreen() {
  const theme = useTheme()
  const { signIn } = useSession()
  const feedback = useFeedback()
  const [error, setError] = useState<string | null>(null)
  const [needsCaptcha, setNeedsCaptcha] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null)
  const [resent, setResent] = useState(false)
  const [role, setRole] = useState<Role>('CUSTOMER')
  const [remember, setRemember] = useState(true)
  const form = useForm<Values>({ mode: 'onTouched', resolver: zodResolver(schemaFor()), defaultValues: { email: '', password: '' } })
  // the account the person used last time is the one offered first
  useEffect(() => {
    void loadLastRole().then((last) => last && setRole(last))
  }, [])
  // a message left from the other language would not change with the rest of the screen

  const finish = async (data: LoginResponse) => {
    if (data.deletionCancelled) feedback.success('Việc xoá tài khoản đã được huỷ vì bạn đăng nhập lại.')
    const { tokens, user } = data
    const active = (user?.activeRole ?? tokens?.role ?? role) as Role
    if (!tokens?.accessToken || !tokens.refreshToken || !user?.id) return
    await signIn({
      userId: user.id,
      email: user.email ?? '',
      name: user.name ?? '',
      role: active,
      availableRoles: ((user.availableRoles ?? [active]) as Role[]).filter((r) => r !== ('ADMIN' as Role)),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    }, { remember })
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null)
    setUnverifiedEmail(null)
    const { data, error: problem } = await api.POST('/api/auth/login', {
      body: { ...values, role, captchaToken: captchaToken ?? undefined },
    })
    if (!data) {
      if (problemCode(problem) === 'CAPTCHA_REQUIRED') setNeedsCaptcha(true)
      if (problemCode(problem) === 'EMAIL_NOT_VERIFIED') setUnverifiedEmail(values.email)
      setError(problemMessage(problem))
      return
    }
    await finish(data)
  })

  const resend = async () => {
    if (!unverifiedEmail) return
    await api.POST('/api/auth/resend-verification', { body: { email: unverifiedEmail } })
    setResent(true)
  }

  return (
    <AuthSheet
      title={'Đăng nhập'}
      footer={<AuthLink text={'Bạn chưa có tài khoản?'} action={'Tạo tài khoản ngay'} href="/register" />}
    >
      <View style={styles.roles}>
        {(['CUSTOMER', 'SELLER'] as Role[]).map((r) => (
          <View key={r} style={styles.flex}>
            <Button title={r === 'CUSTOMER' ? 'Khách hàng' : 'Người bán'} variant={role === r ? 'primary' : 'outline'} fullWidth onPress={() => setRole(r)} />
          </View>
        ))}
      </View>
      <Controller control={form.control} name="email" render={({ field, fieldState }) => (
        <Input label={'Email'} keyboardType="email-address" autoCapitalize="none" autoComplete="username" textContentType="username"
          value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} />
      )} />
      <Controller control={form.control} name="password" render={({ field, fieldState }) => (
        <Input label={'Mật khẩu'} secureTextEntry autoComplete="current-password" textContentType="password"
          value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} />
      )} />
      <View style={styles.options}>
        <View style={styles.flex}>
          <Checkbox checked={remember} onChange={setRemember}>{'Ghi nhớ đăng nhập'}</Checkbox>
        </View>
        <Link href="/forgot-password">
          <Text variant="bodySm" color={theme.link}>{'Quên mật khẩu?'}</Text>
        </Link>
      </View>
      {needsCaptcha ? <Captcha token={captchaToken} onToken={setCaptchaToken} /> : null}
      <Notice tone="error" message={error} />
      {unverifiedEmail && !resent ? <Button title={'Gửi lại email xác thực'} variant="outline" onPress={resend} /> : null}
      <Notice tone="success" message={resent ? 'Nếu tài khoản cần xác thực, chúng tôi đã gửi lại liên kết.' : null} />
      <Button title={form.formState.isSubmitting ? 'Đang đăng nhập…' : 'Đăng nhập'} size="lg" fullWidth
        loading={form.formState.isSubmitting} onPress={() => void onSubmit()} />
      <OrDivider />
      <GoogleSignIn icon role={role} remember={remember} />
    </AuthSheet>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  roles: { flexDirection: 'row', gap: spacing.sm },
  options: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
})
