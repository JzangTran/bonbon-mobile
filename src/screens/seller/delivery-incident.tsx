import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { DELIVERY_INCIDENT_REASONS, useDeliveryIncident, type DeliveryIncidentReason, type ShopOrderDetail } from '@/entities/order'
import { formatTime } from '@/shared/lib/format'
import { Button, Card, Chip, Input, Notice, Sheet, Text, spacing } from '@/shared/ui'

const DELAYS = [10, 15, 30, 45, 60] as const

/**
 * On the way (report-delivery-incident.md): when the order should arrive, whether it is late, the last problem reported, and a
 * "Báo sự cố" sheet. The customer hears the new time and may cancel for free; a delivery that cannot go on is cancelled with a reason.
 */
export function DeliveryIncidentCard({ orderId, watch }: { orderId: string; watch: ShopOrderDetail['deliveryWatch'] }) {
  const report = useDeliveryIncident(orderId)
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<DeliveryIncidentReason | null>(null)
  const [delay, setDelay] = useState<number>(15)
  const [note, setNote] = useState('')
  const incident = watch?.incident
  const label = incident?.reason ? DELIVERY_INCIDENT_REASONS[incident.reason as DeliveryIncidentReason] : null

  const submit = () => {
    if (!reason) return
    report.mutate(
      { reason, delayMinutes: delay, note: note.trim() || undefined },
      {
        onSuccess: () => {
          setOpen(false)
          setReason(null)
          setNote('')
        },
      },
    )
  }

  return (
    <Card>
      <View style={styles.body}>
        <Text variant="bodySm" muted>
          Dự kiến tới lúc {formatTime(watch?.expectedBy)}
        </Text>
        {watch?.late ? <Notice tone="warning" message="Đơn đang trễ. Khách được huỷ miễn phí; nếu còn giao được, hãy báo sự cố để khách biết giờ mới." /> : null}
        {label ? (
          <Text variant="bodySm">
            Đã báo: {label}, thêm {incident?.delayMinutes} phút{incident?.note ? ` · ${incident.note}` : ''}
          </Text>
        ) : null}
        <Button title="Báo sự cố khi giao" variant="outline" fullWidth onPress={() => setOpen(true)} />
      </View>
      <Sheet visible={open} onClose={() => setOpen(false)} title="Báo sự cố khi giao">
        <Text variant="bodySm" muted>
          Khách nhận thông báo kèm giờ dự kiến mới và được huỷ miễn phí. Không giao được nữa thì huỷ đơn kèm lý do.
        </Text>
        <Text variant="label">Chuyện gì xảy ra?</Text>
        <View style={styles.chips}>
          {(Object.keys(DELIVERY_INCIDENT_REASONS) as DeliveryIncidentReason[]).map((key) => (
            <Chip key={key} label={DELIVERY_INCIDENT_REASONS[key]} selected={reason === key} onPress={() => setReason(key)} />
          ))}
        </View>
        <Text variant="label">Cần thêm bao lâu?</Text>
        <View style={styles.chips}>
          {DELAYS.map((minutes) => (
            <Chip key={minutes} label={`${minutes} phút`} selected={delay === minutes} onPress={() => setDelay(minutes)} />
          ))}
        </View>
        <Input label="Ghi chú cho khách (không bắt buộc)" value={note} onChangeText={setNote} maxLength={300} multiline />
        <Button title="Gửi cho khách" size="lg" fullWidth disabled={!reason} loading={report.isPending} onPress={submit} />
      </Sheet>
    </Card>
  )
}

const styles = StyleSheet.create({
  body: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
})
