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
