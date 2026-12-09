import type { OrderStatus } from '@/entities/order'

/** What is happening now and what comes next, per status (design v5: every state says what next). */
export function orderCopy(status: OrderStatus, address?: string, payBy?: string): { now: string; next: string; tone: 'accent' | 'success' | 'danger' } {
  switch (status) {
    case 'PENDING_PAYMENT':
      return { now: 'Đơn đang chờ thanh toán', next: `Quán chỉ thấy đơn sau khi bạn thanh toán${payBy ? `; hạn chót ${payBy}` : ''}. Quá hạn, đơn tự huỷ và bạn không mất tiền.`, tone: 'accent' }
    case 'PLACED':
      return { now: 'Quán đang xem đơn của bạn', next: 'Quán xác nhận trong vài phút. Bạn có thể huỷ miễn phí cho tới khi quán bắt đầu chuẩn bị.', tone: 'accent' }
    case 'CONFIRMED':
      return { now: 'Quán đã nhận đơn', next: 'Quán sắp bắt đầu nấu. Bạn vẫn huỷ được cho tới khi quán bắt đầu chuẩn bị.', tone: 'accent' }
    case 'PREPARING':
      return { now: 'Quán đang chuẩn bị món', next: `Xong món, quán giao tới ${address ?? 'địa chỉ của bạn'}. Từ lúc này đơn không huỷ được nữa.`, tone: 'accent' }
    case 'OUT_FOR_DELIVERY':
      return { now: 'Món đang trên đường tới', next: 'Ra nhận món ở điểm giao, rồi bấm Đã nhận được món để quán biết.', tone: 'accent' }
    case 'DELIVERED':
      return { now: 'Đơn đã giao xong', next: 'Đánh giá quán để khách khác chọn món dễ hơn. Thiếu hay sai món thì báo vấn đề ngay bên dưới.', tone: 'success' }
    case 'CANCELLED':
      return { now: 'Đơn đã huỷ', next: 'Nếu bạn đã trả trước, bonbon hoàn tiền và báo bạn khi xong. Bạn có thể đặt lại đơn này.', tone: 'danger' }
    case 'REJECTED':
      return { now: 'Quán không nhận đơn này', next: 'Lý do nằm trong tiến trình bên dưới. Nếu bạn đã trả trước, bonbon hoàn tiền; bạn có thể đặt ở quán khác.', tone: 'danger' }
    case 'NOT_DELIVERED':
      return { now: 'Đơn chưa giao được', next: 'Xem trao đổi với quán bên dưới; cần giúp thì vào Tài khoản › Liên hệ hỗ trợ.', tone: 'danger' }
    default:
      return { now: '', next: '', tone: 'accent' }
  }
}
