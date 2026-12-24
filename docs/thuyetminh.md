# THUYẾT MINH HỆ THỐNG E-PACK

## 1. Tổng quan bài toán và kiến trúc

E-PACK là sàn kết nối B2B giữa khách hàng doanh nghiệp/cá nhân có nhu cầu đặt sản xuất bao bì và các xưởng in/sản xuất. Khách hàng tìm mẫu, thiết kế hoặc mô tả quy cách, gửi yêu cầu báo giá và lựa chọn xưởng; xưởng giới thiệu năng lực, nhận RFQ, gửi báo giá và thực hiện đơn hàng. Hệ thống hỗ trợ các bước thanh toán, duyệt file in và theo dõi sản xuất.

Kiến trúc Backend chính thức được chọn duy nhất là Node.js/Express, không vận hành ASP.NET Core hay FastAPI song song:

```text
Khách hàng / Xưởng / Admin
          |
          v
Frontend HTML, CSS, JavaScript
          |
          v
Node.js + Express API (backend/)
          |
          +---- SQLite: Database/epack.db (18 bảng sau migration)
          |
          +---- Kho file: backend/uploads/
          |
          +---- VNPay sandbox (thanh toán; secret chỉ ở backend)
          +---- Gemini API (key chỉ ở backend/.env)
```

Frontend gọi API Node cho Auth, Pricing, Voucher, upload, chat, thiết kế/RFQ, đơn hàng, preflight, cập nhật tiến độ và thanh toán theo feature flags. Trang chủ/danh mục, đánh giá sản phẩm và một số công cụ Dashboard/Admin vẫn có dữ liệu hoặc xử lý local. Payment hiện chỉ dùng VNPay; MoMo và Stripe không tham gia luồng thanh toán. Khi Backend thiếu bộ VNPay credentials, hệ thống dùng demo mô phỏng và ghi rõ không phát sinh giao dịch thật. Key VNPay và Gemini chỉ được cấu hình ở môi trường Backend, không đưa vào mã nguồn hoặc Frontend.

Frontend chịu trách nhiệm giao diện, preview và thu thập yêu cầu. Express xác thực JWT, kiểm tra vai trò/quyền sở hữu, xác thực lại dữ liệu và tính lại giá. SQLite là nguồn lưu trữ dữ liệu quan hệ; file nhị phân nằm trong thư mục uploads riêng và DB lưu URL/metadata cần thiết. Migration bổ sung hồ sơ ngân hàng của xưởng và bảng `workshop_products`; số tài khoản đầy đủ chỉ nhà cung cấp/Admin xem được, khách hàng chỉ thấy tên ngân hàng và chủ tài khoản.
-----------------------------------------------------
## 2. Hành trình đặt hàng theo góc nhìn người dùng

### Bước 1 — Tôi vào xem mẫu bao bì

Là khách mới, tôi mở trang chủ, vào thư viện/danh mục và chọn hộp, túi, tube hoặc nhãn. Tôi mở trang chi tiết để xem mô tả, thông số, giá tham khảo và mẫu đánh giá. Catalogue, một số chỉ số và đánh giá hiện còn dùng dữ liệu mẫu/local; chúng chưa chứng minh sản phẩm còn hàng hay là đánh giá giao dịch thật.

### Bước 2 — Tôi bắt đầu thiết kế hoặc tùy chỉnh mẫu

Tôi có thể mở một mẫu có sẵn hoặc nhấn **Thiết kế bao bì** để bắt đầu từ phôi trắng của một loại bao bì. Đây là tùy chỉnh mẫu/phôi có sẵn, không phải công cụ CAD tự do hay xuất khuôn bế sản xuất. Tôi chọn kích thước, chất liệu, số lượng và gia công; tải logo hoặc artwork lên; đặt logo ở mặt trước/nắp; bật White-label nếu muốn bỏ dấu E-PACK (phụ phí 200.000đ). Tôi xem preview 2D/3D và giá dự kiến. Preview chỉ giúp hình dung, xưởng vẫn cần duyệt file in.

Khi nhấn **Thêm vào giỏ hàng** hoặc **Yêu cầu báo giá**, hệ thống lưu cấu hình thiết kế. Không có nút “Lưu thiết kế” riêng ở màn hình này; thiết kế đã lưu có thể xem tại Dashboard khách hàng → **Mẫu thiết kế đã lưu**. Tải file và lưu thiết kế/RFQ cần Backend hoạt động và tài khoản phù hợp.

### Bước 3 — Tôi đăng ký hoặc đăng nhập

Khi thực hiện thao tác cần danh tính như gửi RFQ, tạo đơn hoặc thanh toán, tôi đăng ký/đăng nhập tài khoản Customer. API xác thực mật khẩu và trả JWT; các thao tác tiếp theo gắn với tài khoản này. Nếu chưa đăng nhập, giao diện chuyển tới luồng đăng nhập/đăng ký rồi mới tiếp tục.

### Bước 4 — Tôi chọn cách đặt hàng

**A. Đặt theo yêu cầu, chờ xưởng báo giá:** từ trang chi tiết, tôi nhấn **Yêu cầu báo giá**, chọn ngày cần nhận và ghi chú rồi gửi. RFQ xuất hiện ở Dashboard khách hàng → **Yêu cầu báo giá**. Các xưởng phù hợp gửi đơn giá, thời gian dự kiến và ghi chú; tôi xem hồ sơ năng lực, sản phẩm xưởng giới thiệu cùng thông tin ngân hàng công khai giới hạn, so sánh các báo giá rồi nhấn **Chọn xưởng này**. Mỗi sản phẩm giới thiệu có mã riêng gắn với xưởng; hệ thống tạo đơn từ quote đã chọn.

**B. Mua mẫu có giá cố định:** tôi thêm sản phẩm vào giỏ, mở checkout, kiểm tra quy cách/số lượng, nhập liên hệ và địa chỉ/ghi chú giao hàng, áp voucher nếu đủ điều kiện rồi nhấn **Mua mẫu có giá cố định & thanh toán**. Backend tạo đơn và tính lại giá từ DB; đây là đường mua mẫu, không chờ quote của xưởng.

### Bước 5 — Tôi mở đơn hàng và thanh toán

Sau khi tạo đơn, tôi vào Dashboard khách hàng → **Đơn hàng của tôi** (hoặc dùng liên kết từ checkout). Nếu chưa muốn tiếp tục, tôi có thể chọn **Hủy đơn hàng** khi đơn chưa thanh toán và chưa có giao dịch đang chờ. Nếu đã rời VNPay khi giao dịch vẫn pending, tôi cần quay lại VNPay và hủy giao dịch trước; hệ thống không cho hủy đơn khi chưa biết giao dịch đã được thanh toán hay chưa. Khi tiếp tục, tôi chọn **Đặt cọc 50%** hoặc **Thanh toán toàn bộ**. Backend tự tính tiền từ đơn, tạo giao dịch pending, ký URL và chuyển tôi tới VNPay. Sau khi thanh toán/hủy, VNPay trả trình duyệt về `VNPAY_RETURN_URL`; Frontend gửi nguyên các tham số `vnp_*` tới Backend xác minh chữ ký, amount, mã giao dịch và trạng thái. VNPay cũng gọi IPN server-to-server để cập nhật đơn nếu tôi đóng trình duyệt. Nếu thiếu credentials, hệ thống chỉ mô phỏng và không phát sinh thanh toán thật.

Nếu tôi rời trang VNPay trước khi hoàn tất, đơn sẽ hiển thị giao dịch đang chờ cùng số tiền và mã giao dịch. Tôi nhấn **Tiếp tục thanh toán** ngay trên thẻ đơn để mở lại VNPay cho giao dịch hiện có; hệ thống không tạo giao dịch trùng. Với đơn đã đặt cọc, tại **Đơn hàng của tôi** tôi có thể chọn **Thanh toán số dư**; Backend tính phần còn lại thay vì tin số tiền do trình duyệt gửi. Chạy local với VNPay cần đúng endpoint/credentials của sandbox; IPN yêu cầu URL HTTPS công khai đã đăng ký, nên `localhost` không đủ để nhận callback.

**Lỗi đang kiểm tra:** trang VNPay trong ảnh trả `code=03 / Invalid data format`. Khi trang lỗi đã mở, URL không còn query request gốc nên ảnh chưa chỉ ra được tham số nào sai. Source hiện đã chuyển sang VNPay sandbox; request mới cần được kiểm tra bằng test tích hợp cục bộ và đối chiếu host/merchant được VNPay cấp. Tài liệu công khai VNPay nêu endpoint `sandbox.vnpayment.vn`, còn ảnh dùng `sandbox.vnpaytest.vn`; phải dùng đúng endpoint cùng bộ `TmnCode`/`HashSecret` của portal đã đăng ký.

### Bước 6 — Tôi theo dõi sản xuất và giao hàng

Sau khi payment được xác thực, đơn chuyển sang **Chờ duyệt file in**. Xưởng kiểm tra file; nếu đạt, trạng thái tiếp tục **Đang sản xuất → Đang giao hàng → Hoàn thành**. Tôi quay lại Dashboard khách hàng → **Đơn hàng của tôi** để xem trạng thái. Nếu preflight phát hiện lỗi RGB/bleed, xưởng cần báo khách sửa file trước khi vào sản xuất.

### Các điểm còn thiếu hoặc dễ gây hiểu nhầm trong hành trình

1. **Thanh toán sau khi đặt cọc:** giao diện hiện có thể khởi tạo thanh toán số dư qua VNPay; chưa có nghiệp vụ refund, đối soát hoặc chia tiền/payout cho xưởng.
2. **Địa chỉ/giao hàng:** checkout mẫu lưu địa chỉ chung trong ghi chú; luồng RFQ không có bước xác nhận địa chỉ chuẩn. Phí giao hàng của đơn catalog hiện là 0, chưa có báo giá vận chuyển hoặc xác nhận địa chỉ có cấu trúc.
3. **IPN và đơn pending:** nếu chưa khai báo `PAYMENT_IPN_URL` HTTPS public, VNPay không thể gọi server để cập nhật trạng thái khi người dùng rời trang. Người dùng có thể tiếp tục giao dịch pending từ thẻ đơn; hệ thống chưa có quy trình đối soát/refund hoàn chỉnh.
4. **Merchant VNPay:** cần xác nhận host sandbox, `TmnCode`, `HashSecret`, website/domain đăng ký và IPN URL thuộc cùng merchant.
5. **Thông tin sản phẩm:** catalogue, số lượng đã bán, rating/nhận xét còn có dữ liệu mẫu; giá hiển thị là ước tính và chưa thay thế báo giá cuối cùng/chi phí vận chuyển từ xưởng.
6. **Thiết kế:** preview 2D/3D không tạo file khuôn bế hoặc xác nhận khả năng in; người dùng cần biết xưởng sẽ duyệt artwork trước sản xuất.
-------------------------------------------------------------
### Các xử lý hệ thống phía sau giao diện

Customer tạo RFQ tại `POST /api/rfqs`; Supplier chỉ xem yêu cầu phù hợp và gửi `unitPrice`, thời gian dự kiến, ghi chú tại `/api/rfqs/:id/quotes`. Customer chỉ chốt quote thuộc RFQ của mình; việc chốt tạo `orders`/`order_items` trong transaction. `matchingService` lọc theo danh mục, MOQ biến thể và công suất xưởng; hiện không có region hay MOQ riêng theo từng xưởng.

`POST /api/pricing/calculate` và `/api/orders/from-catalog` tính giá lại phía server. Voucher được xác thực khi áp dụng và kiểm tra lại lúc settle payment; usage được ghi một lần. `POST /api/payments/create` chỉ nhận đơn thuộc Customer hiện tại, tự tính tiền cọc/toàn bộ/số dư từ DB và tạo transaction reference. Backend tạo URL VNPay, chuẩn hóa các tham số và ký HMAC-SHA512; IPN/return được xác minh chữ ký, số tiền, trạng thái và giao dịch pending trước khi cập nhật payment/order. Callback lặp được xử lý idempotent.

Sau payment, Supplier của đơn hoặc Admin gửi preflight qua `PATCH /api/orders/:id/preflight`; chỉ `PASSED` mới chuyển sang `in_production`. Supplier chỉ cập nhật đơn của xưởng mình theo thứ tự `IN_PRODUCTION` → `SHIPPING` → `COMPLETED`. Admin có thể vô hiệu hóa tài khoản nhưng một số KPI/quản lý hồ sơ vẫn còn local/Sandbox.

Trợ lý AI hoạt động theo ba tầng: FAQ local, `POST /api/chat` gọi Gemini qua key ở Backend, rồi fallback an toàn khi thiếu key/lỗi/quota. Không đưa key thật vào cấu hình Frontend hoặc nội dung chat.

## 3. Lưu ý kỹ thuật: validation, đồng thời và an toàn

### Kiểm tra đầu vào (Validation)

Không tin dữ liệu gửi từ trình duyệt, kể cả khi UI đã validation. Backend phải kiểm tra schema, kiểu, giới hạn và quyền cho mọi request: số lượng là số nguyên dương và đạt MOQ; kích thước/vật liệu/variant hợp lệ; file đúng loại và giới hạn; giá, discount, shipping, deposit và amount được tính lại từ DB; voucher còn hạn/tồn và chưa vượt giới hạn user; RFQ/order/workshop thuộc đúng người gọi. Các trạng thái phải chuyển theo lifecycle và chỉ role phù hợp mới được thao tác. Không phản hồi thành công khi validation hoặc xử lý thất bại.

### Xử lý đồng thời (Concurrency)

Nếu chỉ còn một lượt voucher nhưng hai khách cùng dùng gần như đồng thời, việc đọc rồi trừ tồn bằng hai thao tác riêng có thể cho cả hai cùng thành công. Vì vậy, khi settle payment, Backend chạy trong SQLite transaction: đọc lại payment/order/voucher, kiểm tra điều kiện, ghi usage và trừ tồn đúng một lần cùng cập nhật trạng thái. Callback lặp được xử lý idempotent; nếu không còn tồn hoặc trạng thái đã thay đổi, transaction không được để dữ liệu dở dang hay số tồn âm. Tạo order từ quote/catalog và tạo payment pending cũng dùng transaction để các bản ghi liên quan được ghi nhất quán.

### Giới hạn schema và mức độ sẵn sàng

DB hiện có 18 bảng sau migration và bật `PRAGMA foreign_keys = ON`; các tên cột được ánh xạ thành DTO `camelCase`. `FILE_REVIEW` là trạng thái DTO, còn DB lưu `confirmed`; preflight lưu tại `saved_designs`. DB không có region riêng của xưởng. Các integration test chạy trên bản sao tạm của `Database/epack.db`; không dùng file DB thật làm fixture ghi.

Đợt kiểm tra hiện tại: **26/27 integration tests đạt**. Kiểm thử giao dịch chờ và mở lại VNPay dùng cùng mã giao dịch đã đạt; một kiểm thử Admin hiện lệch dữ liệu fixture (thực tế có 7 người dùng, kiểm thử kỳ vọng 5). Test dùng bản sao tạm của `Database/epack.db`, kiểm tra format URL, chữ ký, amount, callback/IPN và demo mode; chưa thực hiện giao dịch VNPay thật. Kết quả test cũng không thay thế security review, kiểm thử tải, backup/recovery, quét file, cấu hình HTTPS, rate limiting hoặc quản lý secrets.

## 4. Kết luận

E-PACK số hóa luồng kết nối bên đặt hàng với xưởng bao bì từ cấu hình sản phẩm và RFQ đến quote, order, thanh toán, kiểm duyệt file và tiến độ sản xuất. Node.js/Express là backend duy nhất được chọn; SQLite `epack.db` lưu dữ liệu quan hệ và kho file được quản lý phía server. VNPay sandbox là payment provider duy nhất đang dùng; cần hoàn tất xác minh đúng endpoint/merchant và thử giao dịch đầu-cuối trước khi kết luận luồng đã hoạt động. Chế độ demo chỉ mô phỏng; một số UI vẫn dùng dữ liệu mẫu, chưa có refund/đối soát đầy đủ nên chưa nên mô tả hệ thống là sẵn sàng production.
