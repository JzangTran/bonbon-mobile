import { useState } from 'react'
import { z } from 'zod'
import { api, problemMessage } from '@/shared/api'
import { Button, Input, Notice } from '@/shared/ui'
import { AuthLink, AuthSheet } from '@/widgets/auth-sheet'

/** The emailed link opens the web reset page, which works from any phone browser. */
export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [emailError, setEmailError] = useState(false)

  const submit = async () => {
    setError(null)
    if (!z.email().safeParse(email.trim()).success) {
      setEmailError(true)
      return
    }
    setEmailError(false)
    setSubmitting(true)
    const { error: problem, response } = await api.POST('/api/auth/forgot-password', { body: { email: email.trim() } })
    setSubmitting(false)
    if (!response.ok) setError(problemMessage(problem))
    else setSent(true)
  }

  return (
    <AuthSheet
      title={'Quên mật khẩu'}
      footer={<AuthLink dismiss href="/login" action={'Về đăng nhập'} />}
    >
      {sent ? (
        <Notice
          tone="success"
          message={'Nếu email này có tài khoản, chúng tôi đã gửi liên kết đặt lại mật khẩu (hiệu lực 1 giờ).'}
        />
      ) : (
        <>
          <Input
            label="Email"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
            error={emailError ? 'Email không hợp lệ' : undefined}
          />
          <Notice tone="error" message={error} />
          <Button title={'Gửi liên kết'} size="lg" fullWidth loading={submitting} onPress={submit} />
        </>
      )}
    </AuthSheet>
  )
}
