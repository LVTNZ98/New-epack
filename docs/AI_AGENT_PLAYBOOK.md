# 🧭 E-PACK: KIM CHỈ NAM KỸ THUẬT & CHIẾN THUẬT CHUYỂN ĐỔI MODULE (AI AGENT PLAYBOOK)

> **Mục đích tài liệu:** Tài liệu này là **Nguồn sự thật duy nhất (Single Source of Truth)** dành cho AI Agent. Bất cứ khi nào được yêu cầu phát triển thêm tính năng, sửa lỗi hoặc chuyển đổi logic sang Backend, Agent **BẮT BUỘC** đọc file này trước để giữ đúng kiến trúc, không tự ý thay đổi cấu trúc thư mục và không làm mất ngữ cảnh dự án.

---

## 1. TRIẾT LÝ KIẾN TRÚC: "SANDBOX LOGIC FIRST ➔ STRANGLER MIGRATION TO BACKEND"
Dự án E-PACK áp dụng chiến thuật **Thử nghiệm nghiệp vụ tại Frontend trước – Di cư từng phần (Strangler Fig) sang ASP.NET Core sau**:
1. **Giai đoạn hiện tại (Frontend Sandbox):** Toàn bộ luật nghiệp vụ (`businessRules/`) và cơ sở dữ liệu giả lập (`mockDb.js`, giới hạn tối đa 8 user) chạy trực tiếp trên trình duyệt để kiểm thử, gọt giũa logic nhanh chóng mà không tốn công sửa Database/Migration sớm.
2. **Giai đoạn chuyển đổi (Backend Migration):** Khi một module nghiệp vụ đã "chín", ta **bê nguyên logic** của module đó từ JS sang C# Service trong `backend/`, mở API Endpoint tương ứng, và bật cờ chuyển đổi (`Feature Flag`) ở `frontend/js/config.js` để giao diện gọi sang ASP.NET Core thay vì chạy hàm mock tại trình duyệt.

---

## 2. BẢN ĐỒ ÁNH XẠ MODULE 1-1 (FRONTEND SANDBOX ➔ ASP.NET CORE BACKEND)
Agent **KHÔNG ĐƯỢC** tự ý gộp file hoặc đổi tên quy ước. Mọi module nghiệp vụ phải tuân thủ bảng ánh xạ 1-1 dưới đây:

| Miền nghiệp vụ (Domain) | Frontend Business Rule (Sandbox) | Dữ liệu Mock (`mockDb.js`) | Backend C# Service (`backend/`) | Backend API Controller | Cờ chuyển đổi (`config.js`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Xác thực & Phân quyền** | `frontend/js/businessRules/authRules.js` | Bảng `users` (Max 8 + `admin`/`1`) | `Services/AuthService.cs` | `Controllers/AuthController.cs` (`/api/auth`) | `USE_REAL_AUTH_API` |
| **2. Tính giá & Cấu hình** | `frontend/js/businessRules/pricingRules.js` | Bảng `packagingTemplates` | `Services/PricingService.cs` | `Controllers/PricingController.cs` (`/api/pricing`) | `USE_REAL_PRICING_API` |
| **3. Báo giá (RFQ) & Đơn hàng** | `frontend/js/businessRules/rfqOrderRules.js` | Bảng `quoteRequests`, `quoteBids`, `orders` | `Services/RfqOrderService.cs` | `Controllers/RfqController.cs` (`/api/rfqs`) | `USE_REAL_RFQ_API` |
| **4. Trợ lý AI (Hybrid Chat)** | `frontend/js/chatService.js` | `FAQ_SCRIPTS` (FAQ trước, AI/backend sau) | `Services/ChatService.cs` | `Controllers/ChatController.cs` (`/api/chat`) | `USE_REAL_CHAT_API` |
| **5. Voucher / Khuyến mãi** | `frontend/js/businessRules/voucherRules.js` | `frontend/js/data/vouchers.js` + lượt dùng/tồn kho trong `frontend/js/mockDb.js` | `Services/VoucherService.cs` (dự kiến) | `Controllers/VoucherController.cs` (dự kiến) | `USE_REAL_VOUCHER_API` |
| **6. Thanh toán** | `frontend/js/businessRules/paymentRules.js` + `frontend/js/paymentModal.js` | Mock ledger `payments` trong `frontend/js/mockDb.js`; đơn từ store/workflow | `Services/PaymentService.cs` (dự kiến) | `Controllers/PaymentController.cs` (`/api/payments`, ví dụ hiện tại trả 501) | `USE_REAL_PAYMENT_API` |

---

## 3. QUY TRÌNH 5 BƯỚC BẮT BUỘC KHI CHUYỂN ĐỔI 1 MODULE SANG BACKEND
Khi người dùng yêu cầu: *"Chuyển module [X] sang backend ASP.NET Core"*, Agent phải thực hiện tuần tự đúng 5 bước sau:

1. **Bước 1 – Đọc luật gốc:** Mở file tương ứng trong `frontend/js/businessRules/[module]Rules.js` và đọc toàn bộ comment mô tả luật nghiệp vụ + cấu trúc dữ liệu đầu vào/đầu ra (`camelCase`).
2. **Bước 2 – Tạo DTOs & Entity C#:** Tạo/cập nhật file trong `backend/Contracts/[Module]Dto.cs` và `backend/Entities/`. Đảm bảo tên thuộc tính C# (`PascalCase`) khi serialize sang JSON (`camelCase`) **khớp 100%** với object JS đang dùng.
3. **Bước 3 – Dịch thuật Logic sang C# Service:** Dịch nguyên vẹn các hàm kiểm tra điều kiện, công thức tính toán và chuyển đổi trạng thái sang `backend/Services/[Module]Service.cs`. *(Lưu ý: Quyền quyết định cuối cùng thuộc về Server, không tin tưởng giá tiền hay trạng thái gửi từ Client).*
4. **Bước 4 – Mở Controller & Nối dây Frontend:** Tạo endpoint trong `backend/Controllers/`, đồng thời cập nhật hàm gọi `fetch()` trong `frontend/js/apiService.js` thông qua cờ `USE_REAL_[MODULE]_API` (giữ lại nhánh `else` chạy mock làm fallback an toàn).
5. **Bước 5 – Cập nhật sổ nhật ký:** Đánh dấu module vừa chuyển đổi sang trạng thái `🟢 Đã nối thật` trong file `docs/INTEGRATION_STATUS.md`.

---

## 4. CÁC RÀNG BUỘC KỸ THUẬT KHÔNG ĐƯỢC PHÁ VỠ (GUARDRAILS)
- **Thư mục `frontend/` & `backend/` tách biệt:** Tuyệt đối không để lẫn file `.html`/`.js` ra thư mục gốc hoặc nhét vào trong `backend/wwwroot` trừ khi có lệnh deploy đóng gói cuối cùng.
- **Bảo mật GitHub:** Không commit khóa AI, MoMo (`AccessKey`/`SecretKey`) hoặc VNPay (`HashSecret`). `frontend/js/config.js` bị ignore và chỉ được dùng khóa Gemini cá nhân tạm thời cho thử nghiệm cục bộ; không đặt khóa production trong trình duyệt. Secret thanh toán và khóa AI khi chạy thật chỉ nằm trong .NET User Secrets, biến môi trường hoặc secret manager ở Backend. `backend/appsettings.Development.json` cũng bị ignore.
- **Thanh toán:** `paymentRules.js` mô phỏng payment ledger và callback ở trình duyệt khi `USE_REAL_PAYMENT_API` tắt. Khi bật Backend thật, server phải tự tính lại số tiền, lưu payment và xác minh chữ ký MoMo HMAC-SHA256/VNPay HMAC-SHA512; tuyệt đối không tin callback hay số tiền do browser gửi. Khung `PaymentController.example.cs` hiện trả HTTP 501 cho tới khi gateway và persistence được triển khai.
- **Quy chuẩn giao diện (`docs/DESIGN_SYSTEM.md`):** Mọi màn hình mới sinh ra bắt buộc dùng hệ màu Xanh rừng (`#1B4332`), Nâu Kraft (`#A67C52`), Nền kem (`#F8F6F0`) và Font `Inter`.
- **Luồng Guest User:** Khách chưa đăng nhập được phép trải nghiệm thiết kế 2D/3D, tính giá, thêm giỏ hàng, nhưng **bắt buộc bị chặn tại nút Thanh toán / Chốt đơn** và điều hướng về `frontend/register.html`.

---

## 5. CÂU LỆNH KHÔI PHỤC NGỮ CẢNH NHANH CHO AGENT (PROMPT TEMPLATE)
*(Dành cho chủ dự án copy dán vào đầu mỗi phiên chat mới với VS Code Agent)*:
> `@docs/AI_AGENT_PLAYBOOK.md @docs/INTEGRATION_STATUS.md Hãy đọc 2 tài liệu này để nắm rõ kiến trúc hiện tại của dự án E-PACK. Dựa trên đúng quy tắc ánh xạ module và guardrails trong Playbook, hãy thực hiện nhiệm vụ tiếp theo sau đây: [Nhập yêu cầu của bạn]`
