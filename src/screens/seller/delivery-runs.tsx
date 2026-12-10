import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { ArrowDown, ArrowUp, Truck, X } from 'lucide-react-native'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { SHOP_ORDERS_KEY, useShopOrders } from '@/entities/order'
import { api, problemCode, problemMessage, type components } from '@/shared/api'
import { Badge, Button, Card, Checkbox, IconButton, Notice, Text, spacing, useTheme } from '@/shared/ui'

type Run = components['schemas']['DeliveryRun']
type Stop = components['schemas']['DeliveryRunStop']

const RUNS_KEY = ['merchant', 'delivery-runs'] as const
/** Above this many orders a run gets a gentle reminder (the backend says so too). */
const ADVISED_SIZE = 4
const RISK: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' }> = {
  OK: { label: 'Kịp giờ', tone: 'success' },
  TIGHT: { label: 'Sát giờ', tone: 'warning' },
  LATE: { label: 'Sẽ trễ', tone: 'danger' },
}

type Risk = { ids: string[]; message: string } | null

function useRefresh() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: RUNS_KEY })
    void queryClient.invalidateQueries({ queryKey: SHOP_ORDERS_KEY })
  }
}

/** The shop's delivery runs on the phone (order-batching.md): what could go together, building a run, and the runs under way. */
export function DeliveryRuns({ live }: { live: boolean }) {
  const runs = useQuery({
    queryKey: [...RUNS_KEY, 'active'],
    refetchInterval: live ? false : 10_000,
    queryFn: async () => {
      const { data, error } = await api.GET('/api/merchant/delivery-runs')
      if (error || !data) throw error
      return data
    },
  })
  const suggestions = useQuery({
    queryKey: [...RUNS_KEY, 'suggestions'],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await api.GET('/api/merchant/delivery-runs/suggestions')
      if (error || !data) throw error
      return data
    },
  })
  const candidates = useShopOrders(['CONFIRMED', 'PREPARING'], true, live)
  const refresh = useRefresh()
  const [picked, setPicked] = useState<string[]>([])
  const [risk, setRisk] = useState<Risk>(null)

  const create = useMutation({
    mutationFn: async ({ ids, acknowledge }: { ids: string[]; acknowledge: boolean }) => {
      const { data, error } = await api.POST('/api/merchant/delivery-runs', { body: { orderIds: ids, acknowledgeRisk: acknowledge } })
      if (error || !data) throw error
      return data
    },
    onSuccess: () => {
      setPicked([])
      setRisk(null)
      refresh()
    },
    onError: (error, { ids }) => {
      if (problemCode(error) === 'RUN_RISK_UNCONFIRMED') setRisk({ ids, message: problemMessage(error) })
    },
  })
  const build = (ids: string[]) => {
    setRisk(null)
    create.mutate({ ids, acknowledge: false })
  }

  const busy = new Set((runs.data ?? []).flatMap((r) => (r.stops ?? []).map((s) => s.orderId)))
  const free = (candidates.data?.items ?? []).filter((o) => !busy.has(o.id))

  return (
    <View style={styles.stack}>
      {(suggestions.data ?? []).length > 0 ? (
        <Card>
          <View style={styles.stack}>
            <Text variant="titleSm">Gợi ý đi chung</Text>
            {(suggestions.data ?? []).map((s) => (
              <View key={(s.orderIds ?? []).join()} style={styles.stackSm}>
                <Text variant="bodySm">
                  {(s.numbers ?? []).map((n) => `#${n}`).join(', ')} · giao hết trong khoảng {s.maxEtaMinutes} phút
                </Text>
                <Button title={`Gom ${(s.orderIds ?? []).length} đơn`} loading={create.isPending} onPress={() => build(s.orderIds ?? [])} />
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      <Card>
        <View style={styles.stack}>
          <Text variant="titleSm">Tự chọn đơn để gom</Text>
          {free.length === 0 ? (
            <Text variant="bodySm" muted>
              Chưa có đơn đã nhận nào ngoài chuyến.
            </Text>
          ) : (
            free.map((o) => (
              <Checkbox
                key={o.id}
                checked={picked.includes(o.id!)}
                onChange={(on) => setPicked((p) => (on ? [...p, o.id!] : p.filter((x) => x !== o.id)))}
              >
                #{o.number} · {o.customerName} · {o.itemsPreview}
              </Checkbox>
            ))
          )}
          {picked.length > ADVISED_SIZE ? <Notice tone="warning" message={`Nên giao tối đa khoảng ${ADVISED_SIZE} đơn mỗi chuyến để đồ ăn không nguội.`} /> : null}
          <RiskPrompt risk={risk} busy={create.isPending} confirm="Vẫn gom" onConfirm={(ids) => create.mutate({ ids, acknowledge: true })} onDismiss={() => setRisk(null)} />
          {create.isError && !risk ? <Notice tone="error" message={problemMessage(create.error)} /> : null}
          <Button title={`Tạo chuyến (${picked.length} đơn)`} disabled={picked.length < 2} loading={create.isPending} onPress={() => build(picked)} />
        </View>
      </Card>

      {runs.isError ? <Notice tone="error" message={problemMessage(runs.error)} /> : null}
      {runs.data && runs.data.length === 0 ? (
        <Text variant="bodySm" muted>
          Chưa có chuyến giao nào đang chuẩn bị hoặc đang chạy.
        </Text>
      ) : null}
      {(runs.data ?? []).map((run) => (
        <RunCard key={run.id} run={run} />
      ))}
    </View>
  )
}

function RiskPrompt({ risk, busy, confirm, onConfirm, onDismiss }: { risk: Risk; busy: boolean; confirm: string; onConfirm: (ids: string[]) => void; onDismiss: () => void }) {
  if (!risk) return null
  return (
    <View style={styles.stackSm}>
      <Notice tone="warning" message={risk.message} />
      <View style={styles.row}>
        <Button title={confirm} variant="outline" loading={busy} onPress={() => onConfirm(risk.ids)} />
        <Button title="Thôi" variant="ghost" onPress={onDismiss} />
      </View>
    </View>
  )
}

type Action = { kind: 'start' } | { kind: 'cancel' } | { kind: 'delivered'; orderId: string } | { kind: 'stops'; ids: string[]; acknowledge: boolean }

function RunCard({ run }: { run: Run }) {
  const theme = useTheme()
  const refresh = useRefresh()
  const planned = run.status === 'PLANNED'
  const stops = run.stops ?? []
  const [risk, setRisk] = useState<Risk>(null)

  const act = useMutation({
    mutationFn: async (action: Action) => {
      const id = run.id!
      const path = { params: { path: { id } } }
      const result =
        action.kind === 'start'
          ? await api.POST('/api/merchant/delivery-runs/{id}/start', path)
          : action.kind === 'cancel'
            ? await api.POST('/api/merchant/delivery-runs/{id}/cancel', path)
            : action.kind === 'delivered'
              ? await api.POST('/api/merchant/delivery-runs/{id}/stops/{orderId}/delivered', { params: { path: { id, orderId: action.orderId } } })
              : await api.PUT('/api/merchant/delivery-runs/{id}/stops', { ...path, body: { orderIds: action.ids, ordered: true, acknowledgeRisk: action.acknowledge } })
      if (result.error) throw result.error
      return result.data
    },
    onSuccess: () => {
      setRisk(null)
      refresh()
    },
    onError: (error, action) => {
      if (action.kind === 'stops' && problemCode(error) === 'RUN_RISK_UNCONFIRMED') setRisk({ ids: action.ids, message: problemMessage(error) })
    },
  })

  const ids = stops.map((s) => s.orderId!)
  const move = (index: number, by: -1 | 1) => {
    const next = [...ids]
    ;[next[index], next[index + by]] = [next[index + by], next[index]]
    act.mutate({ kind: 'stops', ids: next, acknowledge: false })
  }

  return (
    <Card>
      <View style={styles.stack}>
        <View style={styles.row}>
          <Truck size={18} color={theme.text} strokeWidth={1.5} />
          <Text variant="titleSm">
            {planned ? 'Chuyến đang chuẩn bị' : 'Chuyến đang giao'} · {stops.length} đơn
          </Text>
        </View>
        {stops.map((s, i) => (
          <StopRow
            key={s.orderId}
            stop={s}
            planned={planned}
            busy={act.isPending}
            first={i === 0}
            last={i === stops.length - 1}
            canDrop={stops.length > 2}
            onUp={() => move(i, -1)}
            onDown={() => move(i, 1)}
            onDrop={() => act.mutate({ kind: 'stops', ids: ids.filter((x) => x !== s.orderId), acknowledge: false })}
            onDelivered={() => act.mutate({ kind: 'delivered', orderId: s.orderId! })}
          />
        ))}
        {run.advice ? <Notice tone="warning" message={run.advice} /> : null}
        {(run.warnings ?? []).map((w) => (
          <Notice key={w} tone="warning" message={w} />
        ))}
        <RiskPrompt risk={risk} busy={act.isPending} confirm="Vẫn đổi" onConfirm={(next) => act.mutate({ kind: 'stops', ids: next, acknowledge: true })} onDismiss={() => setRisk(null)} />
        {act.isError && !risk ? <Notice tone="error" message={problemMessage(act.error)} /> : null}
        {planned ? (
          <View style={styles.stackSm}>
            <Button title="Bắt đầu giao chuyến" loading={act.isPending} onPress={() => act.mutate({ kind: 'start' })} />
            <Button title="Bỏ chuyến" variant="outline" disabled={act.isPending} onPress={() => act.mutate({ kind: 'cancel' })} />
          </View>
        ) : null}
      </View>
    </Card>
  )
}

function StopRow(props: {
  stop: Stop
  planned: boolean
  busy: boolean
  first: boolean
  last: boolean
  canDrop: boolean
  onUp: () => void
  onDown: () => void
  onDrop: () => void
  onDelivered: () => void
}) {
  const theme = useTheme()
  const router = useRouter()
  const { stop, planned, busy } = props
  const risk = stop.risk ? RISK[stop.risk] : undefined
  const minutes = planned ? stop.etaMinutes : stop.expectedMinutes
  return (
    <View style={[styles.stop, { borderColor: theme.border }]}>
      <View style={styles.row}>
        <Text variant="titleSm" style={styles.number}>
          {stop.stop}
        </Text>
        <View style={styles.flex}>
          <Text variant="bodySm" onPress={() => router.push({ pathname: '/seller/order-detail', params: { id: stop.orderId! } })}>
            #{stop.number} · {stop.customerName}
          </Text>
          <Text variant="caption" muted numberOfLines={1}>
            {stop.address}
          </Text>
        </View>
        {minutes != null ? (
          <Text variant="caption" muted style={styles.number}>
            ~{minutes} phút
          </Text>
        ) : null}
        {risk ? <Badge label={risk.label} tone={risk.tone} /> : null}
      </View>
      {planned ? (
        <View style={styles.row}>
          <IconButton label="Lên trước" icon={<ArrowUp size={18} color={theme.text} />} disabled={busy || props.first} onPress={props.onUp} />
          <IconButton label="Xuống sau" icon={<ArrowDown size={18} color={theme.text} />} disabled={busy || props.last} onPress={props.onDown} />
          <IconButton label="Bỏ khỏi chuyến" icon={<X size={18} color={theme.text} />} disabled={busy || !props.canDrop} onPress={props.onDrop} />
        </View>
      ) : stop.status === 'OUT_FOR_DELIVERY' ? (
        <Button title="Đã giao điểm này" variant="outline" disabled={busy} onPress={props.onDelivered} />
      ) : (
        <Badge label={stop.status === 'DELIVERED' ? 'Đã giao' : 'Đã kết thúc'} />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  stackSm: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  number: { fontVariant: ['tabular-nums'] },
  stop: { gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm },
})
