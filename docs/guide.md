# Hướng dẫn khởi động E-PACK

Hướng dẫn này chạy Frontend và Backend Node.js/Express trên máy Windows. Mở **hai cửa sổ PowerShell riêng**: một cửa sổ cho API, một cửa sổ cho giao diện.

## 1. Chuẩn bị môi trường

- Cài Node.js 20 trở lên và npm.
- Cài Python 3 (chỉ dùng module `http.server` có sẵn để chạy Frontend, không cần cài package Python), hoặc dùng Live Server trong VS Code.
- Mở PowerShell tại thư mục gốc repository, nơi có `backend/`, `frontend/` và `Database/`.

Kiểm tra phiên bản:

```powershell
node --version
npm --version
py --version
```

## 2. Cài và cấu hình Backend (làm một lần)

Trong PowerShell thứ nhất:

```powershell
Set-Location .\backend
npm ci
```

`package.json` và `package-lock.json` là danh sách dependency chính thức của Backend Node.js; `npm ci` sẽ tự cài đúng các phiên bản đã khóa. Không cần `requirements.txt` (file đó dành cho dự án Python). Tạo `.env` cục bộ từ mẫu nếu chưa có file này:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Trong `backend/.env`, đặt `JWT_SECRET` thành chuỗi ngẫu nhiên dài tối thiểu 32 ký tự. Có thể tạo chuỗi bằng lệnh dưới đây rồi dán vào `.env`:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Để chạy demo cơ bản, giữ `DB_PATH=../Database/epack.db`; để trống Gemini và VNPay keys nếu chưa có key. Chat sẽ dùng câu trả lời dự phòng khi thiếu Gemini key; thanh toán dùng demo mode khi chưa cấu hình `VNPAY_TMN_CODE` và `VNPAY_HASH_SECRET`. Để gọi VNPay sandbox, đặt đúng bộ credentials do VNPay cấp, chọn đúng `VNPAY_URL` tương ứng với merchant, và đặt `VNPAY_RETURN_URL` trỏ về trang Dashboard không có fragment `#...`. Secret chỉ nằm trong `backend/.env`, không dán vào Frontend hoặc commit.

VNPay gọi IPN server-to-server tới URL đã đăng ký trong merchant portal, thường là `https://<api-domain>/api/payments/ipn`; URL `localhost` không nhận được callback từ Internet. Khi thử local, cần một HTTPS tunnel đã đăng ký với VNPay để nhận IPN; kết quả trả về trình duyệt cũng được Backend xác minh chữ ký trước khi cập nhật trạng thái. Môi trường VNPay chỉ dùng để thử nghiệm.

## 3. Khởi động Backend

Trong PowerShell thứ nhất, tại `backend/`:

```powershell
npm start
```

Khi thấy thông báo `E-PACK Node API listening at http://127.0.0.1:5000`, kiểm tra API bằng PowerShell thứ hai:

```powershell
Invoke-RestMethod http://127.0.0.1:5000/api/health
```

Kết quả mong đợi:

```text
status database
------ --------
ok     ok
```

Để dừng Backend, quay lại PowerShell thứ nhất và nhấn `Ctrl+C`.

## 4. Cấu hình Frontend gọi Backend (làm một lần)

Frontend dùng file cấu hình cục bộ `frontend/js/config.js`. Nếu chưa có, tạo từ mẫu tại thư mục gốc:

```powershell
if (-not (Test-Path .\frontend\js\config.js)) {
  Copy-Item .\frontend\js\config.example.js .\frontend\js\config.js
}
notepad .\frontend\js\config.js
```

Trong `config.js`, đặt `BACKEND_TYPE: "node"`, `API_BASE_URL: "http://127.0.0.1:5000/api"` và bật các cờ cần dùng trong `FEATURE_FLAGS`. Để kiểm thử các API đã tích hợp, bật các cờ `USE_REAL_*_API` có trong file. Giữ `config.example.js` làm mẫu mặc định; không đưa key bí mật vào bất kỳ file Frontend nào.

## 5. Khởi động giao diện

Máy chủ phải phục vụ thư mục `frontend`. Tham số `--directory` được tính từ **thư mục hiện tại của PowerShell**, không phải tự động từ repository root.

Nếu terminal đang ở thư mục gốc repository:

```powershell
py -m http.server 5500 --bind 127.0.0.1 --directory .\frontend
```

Nếu terminal đang ở `...\ecommerce-printing3D-project\backend` (ví dụ terminal đã chạy `cd backend`), dùng `..\frontend`, **không dùng `.\frontend`**:

```powershell
py -m http.server 5500 --bind 127.0.0.1 --directory ..\frontend
```

Mở [http://127.0.0.1:5500/index.html](http://127.0.0.1:5500/index.html) trong Chrome hoặc tab trình duyệt VS Code. Nếu không có lệnh `py`, thay `py` bằng `python`, giữ nguyên đường dẫn `--directory` tương ứng với thư mục hiện tại.

Khi tải đúng, terminal server phải trả `200` cho `/index.html`, `/js/app.js`, `/js/apiService.js` và `/img/logo.jpg`. `js/app.js` dựng thanh điều hướng/header dùng chung; nếu file này trả `404`, header có thể biến mất dù một phần nội dung HTML vẫn hiện. Có thể thay máy chủ Python bằng VS Code Live Server; khi đó dùng URL/port mà Live Server hiển thị. Giữ Backend chạy đồng thời để Frontend gọi API. Dừng máy chủ Frontend bằng `Ctrl+C`.

## 6. Chạy kiểm thử (tùy chọn)

Trong PowerShell tại thư mục gốc:

```powershell
Set-Location .\backend
npm test
```

Integration tests chạy trên bản sao tạm của SQLite database, kiểm tra URL VNPay được ký, format tham số, xác minh callback/IPN, amount và xử lý idempotent. Chúng không tạo giao dịch VNPay thật; việc đó cần credentials của merchant sandbox và endpoint/return URL/IPN đúng theo tài khoản.

## 7. Đăng ký thành viên

Trang `register.html` yêu cầu người đăng ký tích chọn đồng ý Điều khoản dịch vụ trước khi tạo tài khoản. Khi bật `USE_REAL_AUTH_API`, Frontend gửi phiên bản nội dung điều khoản cùng xác nhận; Backend kiểm tra đó là phiên bản hiện hành và lưu phiên bản cùng thời điểm chấp thuận vào `users.terms_version` và `users.terms_accepted_at`. Nếu điều khoản vừa được Admin cập nhật, hãy tải lại trang đăng ký, đọc nội dung mới và xác nhận lại.

Trang Điều khoản có sẵn nội dung cơ bản ngay cả khi Frontend đang chạy mock mode. Khi cấu hình Node API, nội dung do Admin quản lý sẽ thay thế bản mặc định. Sau khi cập nhật frontend, tải lại Chrome bằng `Ctrl+F5` để tránh dùng bản HTML cũ từ cache; checkbox và liên kết Điều khoản nằm ngay dưới trường Mật khẩu.

Nếu trang đăng ký báo Backend đang chạy dữ liệu điều khoản cũ, dừng rồi khởi động lại Backend bằng `Ctrl+C` và `npm start` trong thư mục `backend`; sau đó tải lại trang bằng `Ctrl+F5`. Backend thay placeholder mặc định bằng điều khoản cơ bản khi khởi động, nhưng giữ nguyên nội dung Admin đã chỉnh sửa.

## Xử lý sự cố thường gặp

- **Mất thanh công cụ/header hoặc `404` cho `/index.html`, `/js/app.js`, `/js/apiService.js` hay `/img/...` trên cổng `5500`:** máy chủ đang phục vụ sai thư mục. Dừng bằng `Ctrl+C`, rồi dùng lệnh đúng với prompt hiện tại: từ repository root là `py -m http.server 5500 --bind 127.0.0.1 --directory .\frontend`; từ `backend\` là `py -m http.server 5500 --bind 127.0.0.1 --directory ..\frontend`. Không dùng `.\frontend` khi prompt đã ở `backend\` vì khi đó Python tìm nhầm `backend\frontend`. Mở lại `http://127.0.0.1:5500/index.html`; kiểm tra log các file JS và ảnh trả `200`. Lỗi này là đường dẫn static Frontend, không phải lỗi database/upload ảnh.
- **`404` cho `/images/variants/...` khi sản phẩm đã hiện nhưng ảnh trống:** catalog SQLite mẫu chứa đường dẫn ảnh cũ không có file tương ứng trong `frontend/`. Giao diện hiện dùng ảnh category có sẵn làm fallback; để dùng ảnh riêng, mở `admin.html#products`, sửa sản phẩm và tải ảnh mới lên.
- **`ERR_CONNECTION_REFUSED` khi mở giao diện:** xác nhận máy chủ Frontend còn chạy và mở đúng URL/cổng đã in trong terminal.
- **Không kết nối được API:** xác nhận Backend đang chạy tại cổng `5000`, healthcheck trả `ok`, và `API_BASE_URL` trong `frontend/js/config.js` trỏ tới `http://127.0.0.1:5000/api`.
- **Cổng 5000 hoặc 5500 đã được sử dụng:** đóng tiến trình đang chiếm cổng hoặc đổi `PORT` trong `backend/.env` / cổng máy chủ Frontend; cập nhật `API_BASE_URL` tương ứng nếu đổi cổng Backend.
- **Lỗi không có database:** kiểm tra `Database/epack.db` tồn tại và `DB_PATH` trong `.env` vẫn là `../Database/epack.db`.
- **VNPay báo `Invalid data format` (`code=03`):** kiểm tra `VNPAY_URL` đúng endpoint được cấp cho merchant; `vnp_TmnCode` đủ 8 ký tự; amount là số nguyên VND nhân 100; ngày tạo/hết hạn đúng `yyyyMMddHHmmss`; `vnp_OrderInfo` không dấu/không ký tự đặc biệt; `VNPAY_RETURN_URL` không có fragment. Không chia sẻ query URL còn `vnp_SecureHash`; xem hướng dẫn merchant nếu cần đối chiếu.
- **VNPay không cập nhật đơn sau khi trả về:** xác nhận `PAYMENT_IPN_URL` là HTTPS public, đúng `/api/payments/ipn`, và đã đăng ký trong portal; localhost chỉ dùng để mở giao diện, không nhận server callback.
- **Đơn hàng báo có giao dịch đang chờ:** mở Dashboard khách hàng → **Đơn hàng của tôi** và nhấn **Tiếp tục thanh toán** trên thẻ đơn. Hệ thống mở lại giao dịch hiện có, không tạo giao dịch mới; nếu giao dịch đã được VNPay xử lý, tải lại trang để nhận trạng thái mới.
- **Không hủy được đơn hàng:** chỉ đơn chưa thanh toán mới được hủy trực tiếp. Nếu VNPay còn giao dịch pending, tiếp tục mở VNPay và hủy giao dịch trước; đơn đã thanh toán không thể hủy trực tiếp trong giao diện.

## Lưu ý bảo mật

Các file `backend/.env`, `frontend/js/config.js`, `node_modules/`, `backend/uploads/` và tài liệu nội bộ trong `docs/` được `.gitignore` bảo vệ; riêng `docs/guide.md` được phép chia sẻ. Giữ key thật trong `.env` phía Backend; không công khai máy chủ local hoặc dùng chế độ mô phỏng như bằng chứng thanh toán thực tế.

## Triển khai lên cloud

Ứng dụng cần một Node.js service chạy liên tục và nơi lưu SQLite bền vững. Trên nền tảng cloud, cấu hình `HOST=0.0.0.0`, `PORT` theo giá trị nền tảng cấp, `CORS_ORIGINS` thành origin chính xác của Frontend (không kèm dấu `/` cuối), `VNPAY_RETURN_URL` thành URL HTTPS đúng với website đã khai báo cho merchant, `UPLOADS_DIRECTORY` và `DB_PATH` trỏ vào persistent volume, `UPLOADS_PUBLIC_BASE_URL` thành URL HTTPS công khai kết thúc bằng `/uploads`, và đưa `JWT_SECRET`, VNPay credentials cùng key AI vào secret manager/environment variables của nền tảng. Đăng ký chính xác URL `https://<api-domain>/api/payments/ipn` với merchant VNPay. Không nên dùng serverless/ephemeral disk với SQLite hiện tại vì database và file upload có thể mất khi deploy hoặc restart.
