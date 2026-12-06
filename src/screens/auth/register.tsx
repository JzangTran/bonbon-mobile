import { zodResolver } from '@hookform/resolvers/zod'
import { isEmail, isPersonName, passwordProblem } from '@/shared/lib/validate'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Linking, StyleSheet, View } from 'react-native'
import { z } from 'zod'
import { GoogleSignIn } from '@/features/google-sign-in'
import { api, problemCode, problemMessage } from '@/shared/api'
import { env } from '@/shared/config/env'
import { Button, Captcha, Checkbox, Input, Notice, PasswordStrength, Text, spacing, useTheme } from '@/shared/ui'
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
type Field = keyof Values
type Step = 0 | 1 | 2
type DocType = 'CUSTOMER_TERMS' | 'PRIVACY_POLICY'

/** Sign-up one question at a time: the email and the agreements, then the password, then the name. */
const STEPS: { fields: Field[]; vi: string; en: string }[] = [
  { fields: ['email'], vi: 'Email và điều khoản', en: 'Email and terms' },
  { fields: ['password', 'confirmPassword'], vi: 'Mật khẩu', en: 'Password' },
  { fields: ['name'], vi: 'Thông tin cơ bản', en: 'About you' },
]
const stepOf = (field: Field) => STEPS.findIndex((s) => s.fields.includes(field)) as Step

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
  const [step, setStep] = useState<Step>(0)
  const [accepted, setAccepted] = useState(false)
  const [marketing, setMarketing] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<{ email: string; roleAdded: boolean } | null>(null)
  const form = useForm<Values>({ mode: 'onTouched',
    resolver: zodResolver(schemaFor()),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  })
  // a message left from the other language would not change with the rest of the screen

  const openDocument = (type: DocType) => Linking.openURL(`${env.webUrl}/legal/${type}`)

  // the checks of one step only: later fields are still empty, so the whole schema would refuse every step
  const stepProblems = (at: Step): { field: Field; message: string }[] => {
    const v = form.getValues()
    if (at === 0 && !isEmail(v.email.trim())) return [{ field: 'email', message: 'Email không hợp lệ' }]
    if (at === 1) {
      const problem = v.password.length < 8 ? 'Mật khẩu tối thiểu 8 ký tự' : passwordProblem(v.password, v.email, '')
      if (problem) return [{ field: 'password', message: problem }]
      if (v.password !== v.confirmPassword) return [{ field: 'confirmPassword', message: 'Mật khẩu nhập lại không khớp' }]
    }
    return []
  }

  const goNext = () => {
    setError(null)
    const problems = stepProblems(step)
    problems.forEach((p) => form.setError(p.field, { message: p.message }))
    if (problems.length > 0) return
    if (step === 0) {
      if (!accepted) {
        setError('Bạn cần đồng ý với điều khoản và chính sách quyền riêng tư.')
        return
      }
      if (!captchaToken) {
        setError('Vui lòng xác nhận bạn không phải robot.')
        return
      }
    }
    setStep((step + 1) as Step)
  }

  const goBack = () => {
    setError(null)
    setStep((step - 1) as Step)
  }

  // the whole form once more on the last step; a problem sends the user back to the step it belongs to
  const onSubmit = form.handleSubmit(
    async (values) => {
      setError(null)
      if (!accepted || !captchaToken) {
        setStep(0)
        setError(
          !accepted
            ? 'Bạn cần đồng ý với điều khoản và chính sách quyền riêng tư.'
            : 'Lượt xác minh đã hết hạn, vui lòng xác minh lại.',
        )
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
        // a reCAPTCHA token is good for one try only
        setCaptchaToken(null)
        if (problemCode(problem) === 'LEGAL_DOCUMENTS_CHANGED') {
          setAccepted(false)
          await Promise.all([terms.refetch(), privacy.refetch()])
          setStep(0)
        }
        setError(problemMessage(problem))
        return
      }
      setDone({ email: values.email, roleAdded: data?.status === 'ACCOUNT_LINKED' })
    },
    (errors) => {
      const first = (Object.keys(errors) as Field[]).map(stepOf).sort()[0]
      if (first !== undefined) setStep(first)
    },
  )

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

  const last = step === 2
  const renderField = (name: Field) => (
    <Controller key={name} control={form.control} name={name} render={({ field, fieldState }) => (
      <View style={styles.field}>
        <Input
          label={{ name: 'Họ tên', email: 'Email', password: 'Mật khẩu', confirmPassword: 'Nhập lại mật khẩu' }[name]}
          secureTextEntry={name === 'password' || name === 'confirmPassword'}
          keyboardType={name === 'email' ? 'email-address' : 'default'}
          autoCapitalize={name === 'name' ? 'words' : 'none'}
          autoComplete={name === 'name' ? 'name' : name === 'email' ? 'email' : 'new-password'}
          textContentType={name === 'name' ? 'name' : name === 'email' ? 'emailAddress' : 'newPassword'}
          maxLength={name === 'email' ? 255 : 100}
          returnKeyType={last ? 'done' : 'next'}
          onSubmitEditing={name === 'password' ? undefined : last ? () => void onSubmit() : goNext}
          value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message}
        />
        {name === 'password' && !fieldState.error ? <PasswordStrength password={field.value} email={form.getValues('email')} name={form.getValues('name')} /> : null}
      </View>
    )} />
  )

  return (
    <AuthSheet
      title={'Tạo tài khoản'}
      intro={`Bước ${step + 1}/3 · ${STEPS[step].vi}`}
      footer={signInLink}
    >
      {STEPS[step].fields.map(renderField)}
      {/* kept mounted on every step so the check's two-minute expiry keeps running; shown on the first step only */}
      <View style={step === 0 ? styles.group : styles.hidden}>
        <Checkbox checked={accepted} onChange={setAccepted}>
          {'Tôi đồng ý với'}{' '}
          <Text variant="bodySm" color={theme.link} onPress={() => openDocument('CUSTOMER_TERMS')}>
            {terms.data?.title ?? 'Điều khoản sử dụng'}
          </Text>{' '}
          {'và đã đọc'}{' '}
          <Text variant="bodySm" color={theme.link} onPress={() => openDocument('PRIVACY_POLICY')}>
            {privacy.data?.title ?? 'Chính sách quyền riêng tư'}
          </Text>
          .
        </Checkbox>
        <Checkbox checked={marketing} onChange={setMarketing} muted>
          {'Nhận tin khuyến mãi qua email nếu bạn muốn.'}
        </Checkbox>
        <Captcha token={captchaToken} onToken={setCaptchaToken} />
      </View>
      <Notice tone="error" message={error} />
      {last ? (
        <Button title={form.formState.isSubmitting ? 'Đang tạo tài khoản…' : 'Đăng ký'} size="lg" fullWidth
          loading={form.formState.isSubmitting} disabled={terms.isLoading || privacy.isLoading} onPress={() => void onSubmit()} />
      ) : (
        <Button title={'Tiếp tục'} size="lg" fullWidth disabled={terms.isLoading || privacy.isLoading} onPress={goNext} />
      )}
      {step > 0 ? <Button title={'Quay lại'} variant="ghost" fullWidth onPress={goBack} /> : null}
      {step === 0 ? (
        <>
          <OrDivider />
          <GoogleSignIn role="CUSTOMER" icon />
        </>
      ) : null}
    </AuthSheet>
  )
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  group: { gap: spacing.lg },
  hidden: { display: 'none' },
})
