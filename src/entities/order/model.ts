export const ORDER_STATUSES = [
  'PENDING_PAYMENT',
  'PLACED',
  'CONFIRMED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
  'REJECTED',
  'NOT_DELIVERED',
] as const

export type OrderStatus = (typeof ORDER_STATUSES)[number]

/** What can go wrong on the way, as the shop reports it (report-delivery-incident.md). */
export const DELIVERY_INCIDENT_REASONS = {
  VEHICLE: 'Xe hỏng',
  ACCIDENT: 'Tai nạn',
  TRAFFIC: 'Kẹt đường',
  WEATHER: 'Thời tiết xấu',
  LOST: 'Không tìm thấy địa chỉ',
  OTHER: 'Lý do khác',
} as const

export type DeliveryIncidentReason = keyof typeof DELIVERY_INCIDENT_REASONS
