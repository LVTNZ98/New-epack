# E-PACK — Trạng thái tích hợp UI / Frontend / Backend

> “Đã nối thật” ở tài liệu này nghĩa là frontend gọi được HTTP endpoint ASP.NET mock; dữ liệu vẫn có thể chỉ nằm trong RAM và chưa phải dịch vụ production. RFQ backend reset khi process restart.

## Quy ước trạng thái

| Trạng thái | Ý nghĩa |
|---|---|
| 🟢 Đã nối thật UI-FE-BE | Frontend service gửi/nhận HTTP với endpoint ASP.NET hiện có. |
| 🟡 Đã chuẩn hóa Contract - Chờ nối | Shape hoặc trạng thái đã được mô tả ở frontend, nhưng endpoint/DTO backend chưa hoàn tất. |
| ⚪ Đang Mock thuần tại FE | Chỉ hoạt động bằng dữ liệu/hành vi demo phía trình duyệt; chưa có backend contract/API. |

## Bảng trạng thái hiện tại

| Phân hệ | Trạng thái | Luồng hiện tại | Giới hạn |
|---|---|---|---|
| Chatbot | 🟢 Đã nối thật UI-FE-BE | `frontend/js/app.js` → `chatService.js` → FAQ trước, sau đó `apiService.sendChatMessage()` → `POST /api/chat` hoặc Gemini cá nhân local | Backend hiện trả lời mock. Gemini trực tiếp chỉ dùng `DEMO_AI_API_KEY` local tùy chọn, có thể lộ trong trình duyệt; khóa production phải nằm ở Backend. |
| Gửi/lấy RFQ | 🟢 Đã nối thật UI-FE-BE | `product-detail.html`/dashboard → `frontend/js/apiService.js` → `POST /api/rfqs`, `GET /api/rfqs` → `RfqController` | Bật bằng `FEATURE_FLAGS.USE_REAL_RFQ_API`; `static List<RfqDto>` chỉ lưu RAM. Tắt cờ hoặc lỗi request thì dùng localStorage mock. |
| Gửi bid và chốt xưởng | 🟡 Đã chuẩn hóa Contract - Chờ nối | `submitBid()` / `acceptBid()` dùng rule từ `frontend/js/businessRules/rfqOrderRules.js`; cập nhật RFQ và order trong `epack.marketplace.v1.workflow` | Có shape bid/order, kiểm tra trạng thái và role ở frontend, nhưng chưa có endpoint/controller C#; thao tác không đồng bộ giữa browser. |
| Voucher / Khuyến mãi | 🟡 Đã chuẩn hóa Contract - Chờ nối | Dữ liệu campaign ở `frontend/js/data/vouchers.js`; `frontend/js/businessRules/voucherRules.js` chọn ngẫu nhiên tối đa 3 mã, kiểm tra điều kiện/tính giảm; `mockDb.js` lưu tồn kho và lượt dùng theo user; trang chủ và giỏ hàng dùng chung rule | Frontend mock/localStorage; chưa có `Voucher` entity, `VoucherService`, endpoint, transaction hoặc kiểm tra phía server. |
| Cập nhật tiến độ đơn hàng | 🟡 Đã chuẩn hóa Contract - Chờ nối | `updateOrderStatus()` dùng rule từ `rfqOrderRules.js` theo `Confirmed` → `InProduction` → `Shipping` → `Completed` | Status và kiểm tra chuyển từng bước chạy ở frontend; chưa có HTTP endpoint và DTO C# cho order/status. |
| Mock DB tài khoản / xác thực | ⚪ Đang Mock thuần tại FE | `frontend/js/mockDb.js` lưu tối đa 8 thành viên trong `epack.marketplace.v1.users`; `authRules.js` xác thực, kiểm tra trùng email/SĐT và role; session demo lưu riêng trong localStorage. Admin cố định `admin` / `1`, không chiếm slot. | Mật khẩu mock đang lưu dạng rõ để phục vụ demo/reset và hiển thị trong trang Admin; không dùng production. Không có backend identity, hash, token, session server hoặc phân quyền API. |
| Luật nghiệp vụ frontend | 🟡 Đã chuẩn hóa Contract - Chờ nối | `frontend/js/businessRules/` tách auth, pricing và RFQ/order; `index.js` gom thành `window.EPackBusinessRules` | Dùng JavaScript thuần tương thích script hiện tại; chưa chuyển thành ASP.NET Core Services. Mọi kiểm tra role phía trình duyệt chỉ phục vụ demo. |
| Thanh toán MoMo / VNPay | 🟡 Đã chuẩn hóa Contract - Chờ nối | `paymentRules.js` + `paymentModal.js` tạo mock payment record, QR minh họa, đếm ngược 15 phút và mô phỏng kết quả; checkout và buyer dashboard có CTA sau guard đăng nhập. API thật dự kiến `POST /api/payments/create` và `POST /api/payments/verify`. | `USE_REAL_PAYMENT_API` mặc định `false`; controller ví dụ hiện trả 501, chưa gọi gateway/persistence. Sandbox callback chỉ để demo. Server bắt buộc tự tính tiền và xác minh chữ ký MoMo HMAC-SHA256/VNPay HMAC-SHA512 trước khi cập nhật `payments`/`orders`. |
| Guest / thanh toán | ⚪ Đang Mock thuần tại FE | Guest được xem, thiết kế, lưu logo, thêm giỏ và ước tính; checkout/chốt bid yêu cầu đăng nhập và chuyển tới `register.html` với đích quay lại. | Thanh toán sandbox chỉ dùng dữ liệu demo/localStorage, không chuyển tiền thật; authorization và quyền quyết định cuối cùng phải ở server. |
| Upload logo nhị phân (`IFormFile`) | ⚪ Đang Mock thuần tại FE | Browser đọc PNG/SVG bằng `FileReader`, preview và lưu Data URL trong localStorage | Chưa có multipart endpoint, file storage server hoặc trường liên kết file trong RFQ. |
| Lưu trữ database SQL Server / EF Core | ⚪ Đang Mock thuần tại FE / RAM | FE dùng localStorage; tài khoản thử nghiệm tối đa 8 bản ghi; ASP.NET RFQ mock dùng `static List<RfqDto>` | Không có `DbContext`, entity mapping, migration, transaction hoặc persistence sau restart. |

## Ghi chú kiến trúc tài khoản và nghiệp vụ

- `frontend/js/mockDb.js` quản lý collection `users`, seed 4 member mẫu (2 cá nhân, 2 nhà cung ứng), chặn bản ghi thứ 9 và cung cấp CRUD phục vụ Admin. Tài khoản Admin `admin` / `1` là hằng số riêng, không tính vào 8 member.
- `frontend/js/businessRules/authRules.js`, `pricingRules.js`, `rfqOrderRules.js`, `voucherRules.js`, `matchingRules.js` và `paymentRules.js` là các module độc lập; `businessRules/index.js` gom chúng vào `window.EPackBusinessRules` để UI và service frontend dùng thống nhất, có thể ánh xạ sang Backend sau này.
- Voucher tách dữ liệu campaign tại `frontend/js/data/vouchers.js`, luật tại `frontend/js/businessRules/voucherRules.js` và trạng thái tồn kho/lượt dùng mock trong `frontend/js/mockDb.js`; camelCase là contract mục tiêu cho bảng `Vouchers`/ASP.NET Core.
- `frontend/register.html` tạo tài khoản Customer/Supplier và đăng nhập; `admin-dashboard.html#members` hiển thị dung lượng, dữ liệu thành viên, reset mật khẩu về `123456` hoặc xóa để giải phóng slot. Dữ liệu mock lưu trong localStorage của từng browser.
- Đây là prototype thuần frontend: mật khẩu hiển thị/lưu dạng rõ là chỉ để chấm demo; không chứa dữ liệu nhạy cảm. Trước khi triển khai thật phải chuyển identity, hash mật khẩu, phân quyền và kiểm tra mọi giao dịch sang backend.

## Các bước tiếp theo để chuyển sang 🟢

### Đã có contract FE, đang chờ nối (🟡)

1. **Bid và chốt xưởng:** định nghĩa C# request/response DTO khớp bid hiện tại; thêm endpoint gửi bid và endpoint accept bid; lưu trạng thái ở server; cập nhật `submitBid()`/`acceptBid()` trong `frontend/js/apiService.js` sang async HTTP và giữ local fallback khi API tắt/lỗi. Kiểm tra hai trình duyệt độc lập thấy cùng bid và order.
2. **Tiến độ đơn hàng:** định nghĩa DTO status và endpoint cập nhật; kiểm tra role/ownership phía server; chuyển `updateOrderStatus()` sang gọi API, giữ rule tiến từng bước và cập nhật cả hai dashboard từ response/server GET.

### Còn mock tại frontend hoặc RAM (⚪)

1. **Tài khoản demo:** xác định user/role contract, tạo endpoint đăng ký/đăng nhập và cơ chế session/token an toàn; chuyển credential và CRUD member ra backend; bỏ lưu/hiển thị mật khẩu rõ và bảo vệ endpoint theo role trước khi dùng production.
2. **Voucher / Khuyến mãi:** tạo `Voucher` entity/DTO, `VoucherService` và endpoint; chuyển campaign/tồn kho/lượt dùng từ `frontend/js/data/vouchers.js`/`mockDb.js` sang database với transaction để giới hạn phát hành và lượt mỗi user; bật `USE_REAL_VOUCHER_API` sau khi server kiểm tra lại mọi điều kiện và tổng giảm.
3. **Logo:** tạo endpoint `multipart/form-data` nhận `IFormFile`; validate kích thước, MIME/content và extension ở server; lưu vào storage phù hợp; trả file ID an toàn và bổ sung trường liên kết vào contract RFQ; thay Data URL localStorage bằng luồng upload/preview.
4. **SQL Server / EF Core:** tạo entity, `DbContext`, cấu hình connection string qua secrets/environment, migrations và repository/service; thay `static List<RfqDto>` bằng persistence; kiểm tra dữ liệu tồn tại sau restart và xử lý nhiều instance trước khi dùng production.

## Cách chạy thử kết nối hiện tại

1. Cài .NET 9 SDK, sau đó chạy `dotnet dev-certs https --trust` và `dotnet run --project backend/EPack.Api.csproj`.
2. Dùng Live Server ở `http://localhost:5500` hoặc `http://127.0.0.1:5500`; các origin này đã có trong CORS policy của `backend/Program.cs`.
3. Copy `frontend/js/config.example.js` thành `frontend/js/config.js`, chọn `BACKEND_TYPE`, rồi chỉ bật `FEATURE_FLAGS.USE_REAL_RFQ_API` hoặc `USE_REAL_CHAT_API` sau khi API tương ứng sẵn sàng.
4. Gửi RFQ từ trang cấu hình, kiểm tra buyer/supplier dashboard và gọi `GET /api/rfqs`; refresh trang để xác nhận dữ liệu ở server RAM vẫn còn, restart API để xác nhận server mock reset.
5. Tắt API hoặc chuyển cờ RFQ về `false` để xác nhận giao diện vẫn dùng được localStorage mock.

## Kết quả kiểm chứng trong workspace

- `dotnet build backend/EPack.Api.csproj`: thành công, 0 warning và 0 error.
- HTTP smoke test: `GET /api/rfqs`, `POST /api/rfqs`, `POST /api/chat` và CORS preflight từ `http://localhost:5500` đều trả kết quả mong đợi.
- Trình duyệt: gửi RFQ qua form trang chi tiết, đọc lại bằng GET, gửi câu hỏi chatbot tới mock backend; tắt API khi cờ bật và xác nhận fallback localStorage cùng thông báo UI.
- Khi `FEATURE_FLAGS.USE_REAL_RFQ_API: false`, tạo/lấy RFQ dùng localStorage và không phát sinh request đến API.
- Kiểm tra liên kết `href`/`src` và CSS URL nội bộ trên cả 8 trang HTML; không phát hiện file tĩnh bị thiếu hoặc ảnh lỗi.

Để `USE_REAL_PAYMENT_API: false` khi API payment chưa triển khai. Không lưu MoMo/VNPay secrets hoặc khóa AI production ở Frontend; chỉ dùng Gemini demo key cá nhân có thể thu hồi trong file `config.js` local bị ignore.
