# Kịch bản demo (Maestro)

Mỗi file `.yaml` là một chức năng; Maestro tự bấm và gõ trên điện thoại thật.

## Chuẩn bị một lần
1. Cài Java 17+ (đã có), Maestro CLI và `adb` (Android Platform Tools), thêm vào PATH.
2. Điện thoại Android: bật Tùy chọn nhà phát triển → Gỡ lỗi USB, cắm cáp, chạy `adb devices` thấy máy.
3. Cài bản dev build của app (`com.jzangtran.bonbon`). Nếu dùng Expo Go thì thêm `-e APP_ID=host.exp.exponent`.
4. Dữ liệu demo: một tài khoản khách hàng đã xác thực có địa chỉ giao, một quán đang mở trong bán kính giao và còn món.

## Chạy
Đăng nhập tài khoản khách hàng một lần (app nhớ phiên), tự tay hoặc bằng:
```powershell
maestro test demo/dang-nhap-khach.yaml -e EMAIL=khach@example.com -e PASSWORD=...
```
Rồi chạy demo đặt món:
```powershell
maestro test demo/dat-mon.yaml -e SHOP="Bếp Nhà Lan" -e DISH="Cơm tấm sườn"
```
Quay video để dự phòng: `maestro record demo/dat-mon.yaml -e ...`.

## Nhận hàng (nối tiếp giao đơn trên web)
Sau khi quán bấm Giao đi (`npm run demo:giao-don` trong `web`):
```powershell
maestro test demo/nhan-hang.yaml -e SHOP="Bếp Nhà Lan"
```
Khách mở đơn ở tab Hoạt động, bấm "Đã nhận được món", đơn chuyển sang Đã giao.

## Đánh giá quán (nối tiếp nhận hàng)
```powershell
maestro test demo/danh-gia.yaml -e SHOP="Bếp Nhà Lan" -e STARS=5 -e COMMENT="Cơm nóng, giao nhanh"
```
Khách mở đơn đã giao, chọn số sao, viết nhận xét và gửi; đánh giá hiện trên trang quán. Mỗi đơn chỉ đánh giá một lần, muốn chạy lại thì xoá đánh giá trong 24 giờ hoặc dùng đơn khác.

## Chat với quán
Chạy trên điện thoại trước, khi app đang chờ thì chạy phía quán trên web (`npm run demo:tra-loi-chat` trong `web`).
```powershell
maestro test demo/chat-voi-quan.yaml -e SHOP="Bếp Nhà Lan"
```
- `MESSAGE`: câu khách hỏi. `REPLY`: câu quán trả lời, phải trùng với `REPLY` bên web; cả hai đều có câu mặc định giống nhau.

## Huỷ đơn
Tự đặt một đơn mới bằng `dat-mon.yaml` rồi huỷ ngay, nên không cần chạy gì trên web.
```powershell
maestro test demo/huy-don.yaml -e SHOP="Bếp Nhà Lan" -e DISH="Cơm tấm sườn"
```
Khách huỷ được miễn phí đến khi quán bấm Bắt đầu chuẩn bị; sau đó nút Huỷ đơn biến mất.

## Chuỗi demo đầy đủ
1. Web `npm run demo:dang-ky-nguoi-ban` (người bán đăng ký)
2. Web `npm run demo:mo-quan` (người bán gửi hồ sơ mở quán)
3. Web `npm run demo:duyet-quan` (quản trị duyệt quán)
4. Web `npm run demo:them-mon` (quán thêm món)
5. `demo/dat-mon.yaml` (khách đặt món)
6. Web `npm run demo:xac-nhan-don` (quán nhận đơn)
7. Web `npm run demo:giao-don` (quán làm món và giao đi)
8. `demo/nhan-hang.yaml` (khách xác nhận đã nhận món)
9. `demo/danh-gia.yaml` (khách đánh giá quán)
10. Web `npm run demo:tra-loi-danh-gia` (quán trả lời đánh giá)
11. `demo/chat-voi-quan.yaml` cùng lúc với web `npm run demo:tra-loi-chat` (khách chat với quán)
12. `demo/huy-don.yaml` (khách huỷ đơn khi quán chưa chuẩn bị)
13. Web `npm run demo:thong-ke-quan` (quán xem thống kê)
14. Web `npm run demo:thong-ke-nen-tang` (quản trị xem thống kê nền tảng)
