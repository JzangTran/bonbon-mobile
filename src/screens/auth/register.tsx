import { zodResolver } from '@hookform/resolvers/zod'
import { isEmail, isPersonName, passwordProblem } from '@/shared/lib/validate'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Linking, View } from 'react-native'
import { z } from 'zod'
import { GoogleSignIn } from '@/features/google-sign-in'
import { api, problemCode, problemMessage } from '@/shared/api'
import { env } from '@/shared/config/env'
import { Button, Captcha, Checkbox, Input, Notice, PasswordStrength, Text, useTheme } from '@/shared/ui'
import { AuthLink, AuthSheet, OrDivider } from '@/widgets/auth-sheet'

const schemaFor = () =>
  z
    .object({
      name: z
        .string()
        .trim()
        .min(1, 'Vui lòng nhập họ tên')
        .max(100, 'Tối đa 100 ký tự')
        .refine(isPersonName, 'Họ tên chỉ gồm chữ cái và khoảng trắng'),
      email: z.string().trim().max(255).refine(isEmail, 'Email không hợp lệ'),
      password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự').max(100, 'Tối đa 100 ký tự'),
      confirmPassword: z.string(),
    })
    .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Mật khẩu nhập lại không khớp' })
    .superRefine((v, ctx) => {
      const problem = passwordProblem(v.password, v.email, v.name)
      if (problem) ctx.addIssue({ code: 'custom', path: ['password'], message: problem })
    })
type Values = z.infer<ReturnType<typeof schemaFor>>
type DocType = 'CUSTOMER_TERMS' | 'PRIVACY_POLICY'

function useCurrentDocument(type: DocType) {
  return useQuery({
    queryKey: ['legal-document', type],
    queryFn: async () => {
      const { data, error } = await api.GET('/api/legal/documents/{type}', { params: { path: { type } } })
      if (error || !data) throw error
      return data
    },
  })
}

/** Sign-up in the app makes a customer account; selling is added to it later from the account page, with the same email and password. */
export default function RegisterScreen() {
  const theme = useTheme()
  const terms = useCurrentDocument('CUSTOMER_TERMS')
  const privacy = useCurrentDocument('PRIVACY_POLICY')
  const [accepted, setAccepted] = useState(false)
  const [marketing, setMarketing] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<{ email: string; roleAdded: boolean } | null>(null)
  const form = useForm<Values>({
    resolver: zodResolver(schemaFor()),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  })
  // a message left from the other language would not change with the rest of the screen

  const openDocument = (type: DocType) => Linking.openURL(`${env.webUrl}/legal/${type}`)

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null)
    if (!accepted) {
      setError('Bạn cần đồng ý với điều khoản và chính sách quyền riêng tư.')
      return
    }
    if (!captchaToken) {
      setError('Vui lòng xác nhận bạn không phải robot.')
      return
    }
    if (!terms.data?.id || !privacy.data?.id) return
    const { data, error: problem, response } = await api.POST('/api/auth/register', {
      body: {
        email: values.email,
        password: values.password,
        name: values.name,
        role: 'CUSTOMER',
        acceptedDocumentIds: [terms.data.id, privacy.data.id],
        marketingConsent: marketing,
        captchaToken,
      },
    })
    if (!response.ok) {
      if (problemCode(problem) === 'LEGAL_DOCUMENTS_CHANGED') {
        setAccepted(false)
        await Promise.all([terms.refetch(), privacy.refetch()])
      }
      setError(problemMessage(problem))
      return
    }
    setDone({ email: values.email, roleAdded: false })
  })

  const signInLink = <AuthLink text={'Đã có tài khoản?'} action={'Đăng nhập ngay'} href="/login" dismiss />

  if (done) {
    return (
      <AuthSheet
        title={done.roleAdded ? 'Đã thêm vai trò' : 'Kiểm tra hộp thư của bạn'}
        footer={<AuthLink action={'Về đăng nhập'} href="/login" dismiss />}
      >
        <Notice
          tone="success"
          message={
            done.roleAdded
              ? `Tài khoản ${done.email} giờ có thêm vai trò khách hàng. Đăng nhập để chọn vai trò sử dụng.`
              : `Chúng tôi đã gửi liên kết xác thực tới ${done.email}. Mở liên kết, rồi quay lại đây để đăng nhập.`
          }
        />
      </AuthSheet>
    )
  }

  return (
    <AuthSheet
      title={'Tạo tài khoản'}
      intro={'Đặt món từ các quán ngay trong khu của bạn.'}
      footer={signInLink}
    >
      {(['name', 'email', 'password', 'confirmPassword'] as const).map((name) => (
        <Controller key={name} control={form.control} name={name} render={({ field, fieldState }) => (
          <View style={{ gap: 6 }}>
          <Input
            label={{ name: 'Họ tên', email: 'Email', password: 'Mật khẩu', confirmPassword: 'Nhập lại mật khẩu' }[name]}
            secureTextEntry={name === 'password' || name === 'confirmPassword'}
            keyboardType={name === 'email' ? 'email-address' : 'default'}
            autoCapitalize={name === 'name' ? 'words' : 'none'}
            autoComplete={name === 'name' ? 'name' : name === 'email' ? 'email' : 'new-password'}
            textContentType={name === 'name' ? 'name' : name === 'email' ? 'emailAddress' : 'newPassword'}
            maxLength={name === 'email' ? 255 : 100}
            value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message}
          />
          {name === 'password' && !fieldState.error ? <PasswordStrength password={field.value} email={form.getValues('email')} name={form.getValues('name')} /> : null}
          </View>
        )} />
      ))}
      <Checkbox checked={accepted} onChange={setAccepted}>
        {'Tôi đồng ý với'}{' '}
        <Text variant="bodySm" color={theme.primary} onPress={() => openDocument('CUSTOMER_TERMS')}>
          {terms.data?.title ?? 'Điều khoản sử dụng'}
        </Text>{' '}
        {'và đã đọc'}{' '}
        <Text variant="bodySm" color={theme.primary} onPress={() => openDocument('PRIVACY_POLICY')}>
          {privacy.data?.title ?? 'Chính sách quyền riêng tư'}
        </Text>
        .
      </Checkbox>
      <Checkbox checked={marketing} onChange={setMarketing} muted>
        {'Nhận tin khuyến mãi qua email (không bắt buộc).'}
      </Checkbox>
      <Captcha token={captchaToken} onToken={setCaptchaToken} />
      <Notice tone="error" message={error} />
      <Button title={form.formState.isSubmitting ? 'Đang tạo tài khoản…' : 'Đăng ký'} size="lg" fullWidth
        loading={form.formState.isSubmitting} disabled={terms.isLoading || privacy.isLoading} onPress={() => void onSubmit()} />
      <OrDivider />
      <GoogleSignIn role="CUSTOMER" icon />
    </AuthSheet>
  )
}
