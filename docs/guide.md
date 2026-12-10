# Hướng dẫn chạy E-PACK

## Chạy giao diện frontend

1. Mở terminal tại thư mục gốc của repository.
2. Khởi động máy chủ tĩnh bằng Python, gắn vào IPv4 loopback và dùng cổng `5500`:

   ```powershell
   py -m http.server 5500 --bind 127.0.0.1 --directory frontend
   ```

3. Mở `http://127.0.0.1:5500/index.html` trong Chrome.
4. Để dừng máy chủ, quay lại terminal và nhấn `Ctrl+C`.

Dùng đúng địa chỉ và cổng mà máy chủ thông báo. Nếu trình duyệt báo
`ERR_CONNECTION_REFUSED` hoặc `ERR_EMPTY_RESPONSE`, thử lệnh và địa chỉ IPv4 ở
trên, đồng thời kiểm tra cổng chưa bị chương trình khác chiếm. Không cần bật
backend để xem giao diện mock.

## Kết nối API backend (tùy chọn)

Xem [hướng dẫn tích hợp ASP.NET Core](./ASPNET_CORE_INTEGRATION_GUIDE.md) để chạy
API và cấu hình frontend gọi backend.
