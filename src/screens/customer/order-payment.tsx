import { useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { useRefundDestination, useRetryPayment, type OrderPayment, type OrderRefund } from '@/entities/order'
import { countdown, useNow } from '@/shared/lib/countdown'
import { formatVnd } from '@/shared/lib/format'
import { BANK_ACCOUNT, isPersonName } from '@/shared/lib/validate'
import { BankPicker } from '@/entities/bank'
import { Button, Card, CopyButton, Input, Notice, QrCode, Text, radius, spacing, useTheme } from '@/shared/ui'

/**
 * An online order that is still unpaid: bonbon's account, the amount, the message and the VietQR code, the time left and a
 * retry. The screen refreshes every few seconds, so the moment the bank transfer reaches the server (SePay confirms it) the
 * order moves on by itself.
 */
export function PaymentCard({ orderId, payment }: { orderId: string; payment: OrderPayment | undefined }) {
  const theme = useTheme()
  const now = useNow()
  const retry = useRetryPayment(orderId)
  const left = countdown(payment?.expiresAt, now)
  const lapsed = left?.text === 'Quá hạn'
  const waiting = payment?.attemptStatus === 'PENDING' && !lapsed

  if (!payment || !waiting) {
    return (
      <Card>
        <Text variant="titleSm">Chuyển khoản cho bonbon</Text>
        <Notice tone="error" message={lapsed ? 'Đã hết thời hạn thanh toán, đơn sắp tự huỷ. Bạn có thể đặt lại từ đầu.' : 'Chưa nhận được tiền chuyển khoản. Bạn có thể lấy lại thông tin chuyển khoản.'} />
        {!lapsed ? <Button title="Lấy lại thông tin chuyển khoản" size="lg" fullWidth loading={retry.isPending} onPress={() => retry.mutate()} /> : null}
      </Card>
    )
  }

  const rows: { label: string; value: string; copyLabel?: string; copy?: string }[] = [
    { label: 'Ngân hàng', value: payment.bankName ?? '' },
    { label: 'Số tài khoản', value: payment.accountNumber ?? '', copyLabel: 'số tài khoản' },
    { label: 'Chủ tài khoản', value: payment.accountName ?? '' },
    { label: 'Số tiền', value: formatVnd(payment.amount), copyLabel: 'số tiền', copy: String(payment.amount) },
    { label: 'Nội dung', value: payment.message ?? '', copyLabel: 'nội dung' },
  ]
  return (
    <Card>
      <Text variant="titleSm">Chuyển khoản cho bonbon</Text>
      <Text variant="bodySm">
        Mở ứng dụng ngân hàng, quét mã dưới đây trong <Text variant="bodySm" color={left?.urgent ? theme.danger : theme.text} style={styles.bold}>{left?.text}</Text> nếu không đơn sẽ tự huỷ.
      </Text>
      {payment.qrPayload ? (
        <View style={[styles.qr, { borderColor: theme.border }]}>
          <QrCode value={payment.qrPayload} size={220} />
        </View>
      ) : null}
      {rows.map((row) => (
        <View key={row.label} style={styles.line}>
          <Text variant="bodySm" muted style={styles.label}>
            {row.label}
          </Text>
          <Text variant="bodySm" style={[styles.value, styles.bold]} selectable>
            {row.value}
          </Text>
          {row.copyLabel ? <CopyButton label={row.copyLabel} value={row.copy ?? row.value} /> : null}
        </View>
      ))}
      <View style={styles.row}>
        <ActivityIndicator size="small" color={theme.primary} />
        <Text variant="bodySm" muted style={styles.flex}>
          Giữ đúng nội dung chuyển khoản. Tiền về, đơn tự cập nhật.
        </Text>
      </View>
    </Card>
  )
}

/** What happened to the money of a paid online order that did not go through (process-refund.md). */
export function RefundCard({ orderId, refund }: { orderId: string; refund: OrderRefund }) {
  const [bankName, setBankName] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [accountName, setAccountName] = useState('')
  const send = useRefundDestination(orderId)
  const amount = formatVnd(refund.amount)
  const accountProblem = accountNumber !== '' && !BANK_ACCOUNT.test(accountNumber) ? 'Số tài khoản gồm 6–19 chữ số.' : undefined
  const nameProblem = accountName.trim() !== '' && !isPersonName(accountName) ? 'Tên chủ tài khoản chỉ gồm chữ cái và khoảng trắng.' : undefined
  const valid = bankName !== '' && BANK_ACCOUNT.test(accountNumber) && accountName.trim().length > 0 && !nameProblem

  return (
    <Card>
      <Text variant="titleSm">Hoàn tiền</Text>
      {refund.status === 'COMPLETED' ? (
        <Text>
          Đã hoàn {amount} bằng chuyển khoản.
        </Text>
      ) : refund.needsDestination ? (
        <>
          <Text variant="bodySm">Chúng tôi cần số tài khoản ngân hàng để chuyển lại {amount} cho bạn. Tài khoản chỉ dùng cho khoản hoàn này.</Text>
          {refund.failureReason ? <Notice tone="error" message={`Lần chuyển trước không thành công: ${refund.failureReason}. Hãy nhập tài khoản khác.`} /> : null}
          <BankPicker value={bankName} onChange={setBankName} />
          <Input label="Số tài khoản" value={accountNumber} onChangeText={(t) => setAccountNumber(t.replace(/[^0-9]/g, ''))} keyboardType="number-pad" maxLength={19} error={accountProblem} />
          <Input label="Tên chủ tài khoản" value={accountName} onChangeText={setAccountName} maxLength={100} autoCapitalize="characters" error={nameProblem} />
          <Button
            title="Gửi tài khoản"
            size="lg"
            fullWidth
            disabled={!valid}
            loading={send.isPending}
            onPress={() => send.mutate({ bankName, accountNumber, accountName: accountName.trim() })}
          />
        </>
      ) : (
        <Text variant="bodySm">
          Quản trị viên sẽ chuyển {amount} tới tài khoản ••••{refund.destinationLast4} trong vòng 24 giờ. Bạn sẽ nhận thông báo khi xong.
        </Text>
      )}
    </Card>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
  qr: { alignSelf: 'center', padding: spacing.sm, borderWidth: 1, borderRadius: radius.sm, backgroundColor: '#FFFFFF' },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 28 },
  label: { width: 110 },
  value: { flex: 1 },
})
