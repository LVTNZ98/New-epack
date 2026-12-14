# E-PACK Node.js / Python Backend Playbook

Tài liệu này là kim chỉ nam để chuyển từng miền nghiệp vụ từ Frontend Sandbox sang **Node.js (Express)** hoặc **Python (FastAPI)** mà không viết lại giao diện, không làm lệch hợp đồng JSON và không tự ý thay đổi database hiện hữu.

## 0. Phạm vi và nguồn sự thật

- Đọc cùng [AI_AGENT_PLAYBOOK.md](./AI_AGENT_PLAYBOOK.md), [DATABASE_SCHEMA_REPORT.md](./DATABASE_SCHEMA_REPORT.md) và [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md). Playbook ASP.NET Core hiện hữu được giữ nguyên; tài liệu này chỉ bổ sung hai lựa chọn backend.
- Schema thực tế được xác nhận từ `Database/epack.db`: **16 bảng, 165 cột**. Báo cáo schema là nguồn tra cứu chi tiết về kiểu dữ liệu, constraint, default và trạng thái seed.
- `backend-node/` và `backend-python/` là **cấu trúc đích đề xuất**, chưa phải các backend đã triển khai. Không coi route hoặc service trong tài liệu này là mã nguồn hiện có.
- Khi tích hợp, không sửa `frontend/` để chuyển framework, không đổi layout, DOM, URL trang hoặc token giao diện. Chỉ thay cách dữ liệu được lấy/lưu phía sau API adapter và bật từng feature flag sau khi kiểm thử.
- Giữ nguyên `Database/epack.db`, 16 bảng và khóa ngoại. Không tạo một schema song song cho từng ngôn ngữ; thay đổi schema phải có migration SQL có thể rà soát, backup, kiểm thử nâng cấp và kế hoạch rollback.

## 1. Triết lý giữ nguyên Frontend (Zero-Touch UI)

### 1.1 Bất biến phía trình duyệt

- Giữ nguyên thư mục `frontend/`, các trang và trải nghiệm hiện tại.
- Giữ nguyên quy chuẩn giao diện trong `DESIGN_SYSTEM.md`: xanh rừng `#1B4332`, nâu kraft `#A67C52`, nền kem `#F8F6F0`, font Inter.
- Tiếp tục để Frontend gửi/nhận object JavaScript `camelCase`. Backend chịu trách nhiệm chuyển đổi schema SQLite `snake_case` sang API DTO `camelCase`.
- Duy trì mock/local fallback cho từng miền trong thời gian chuyển đổi. Cờ chỉ bật sau khi API đã tương thích với hợp đồng Frontend và có kiểm thử tích hợp.
- Không để Frontend giữ bí mật hoặc quyền quyết định cuối cùng: giá, quyền truy cập, hạn mức voucher và trạng thái đơn phải được xác minh lại tại Server.

### 1.2 Cấu hình và Feature Flags

Hợp đồng cấu hình chuẩn nằm trong `APP_CONFIG`:

| Khóa | Vai trò |
| --- | --- |
| `BACKEND_TYPE` | `mock`, `aspnet`, `node` hoặc `python`; `mock` luôn giữ mọi API ở chế độ local |
| `API_BASE_URL` | URL gốc `/api` của backend được chọn |
| `FEATURE_FLAGS.USE_REAL_AUTH_API` | Xác thực và phân quyền |
| `FEATURE_FLAGS.USE_REAL_PRICING_API` | Tính giá và cấu hình |
| `FEATURE_FLAGS.USE_REAL_RFQ_API` | RFQ và đơn hàng |
| `FEATURE_FLAGS.USE_REAL_VOUCHER_API` | Voucher |
| `FEATURE_FLAGS.USE_REAL_CHAT_API` | Chat tầng 2 qua backend; FAQ tầng 1 vẫn chạy ở Frontend |
| `FEATURE_FLAGS.USE_REAL_PAYMENT_API` | Tạo giao dịch và xác minh callback thanh toán qua Backend |
| `PAYMENT_CONFIG.DEFAULT_PROVIDER` / `RETURN_URL` | Cổng mặc định và URL trả về từ MoMo/VNPay |
| `DEMO_AI_API_KEY` | Khóa Gemini cá nhân tùy chọn, chỉ dùng thử trực tiếp ở máy local; không commit `config.js`, không dùng khóa production |

`frontend/js/config.example.js` là mẫu chuẩn và `frontend/js/config.js` là file local bị `.gitignore`. File local có thể không có trên checkout mới; các adapter phải fallback về backend `mock` cùng toàn bộ flags `false` nếu file bị thiếu hoặc không đọc được. Các adapter hiện dùng `FEATURE_FLAGS.USE_REAL_RFQ_API`, `USE_REAL_CHAT_API` và `USE_REAL_PAYMENT_API`; flags cho Auth/Pricing/Voucher chỉ có hiệu lực khi API adapter tương ứng được triển khai. Không dùng tên cũ `ENABLE_REAL_RFQ_API`, `USE_ASPNET_BACKEND` hoặc `ASPNET_API_URL`. `DEMO_AI_API_KEY` trong browser có thể lộ qua DevTools/network, vì vậy chỉ dùng khóa thử cá nhân có thể thu hồi; mọi khóa production/AI, MoMo và VNPay phải ở secret store phía Backend.

### 1.3 Quy tắc ánh xạ JSON / DTO

Mọi API phải phát JSON `camelCase`, không trả trực tiếp hàng SQLite. Dùng DTO/mapper có kiểm soát thay vì đổi tên cột bằng phép thay thế chuỗi tổng quát:

| SQLite | JSON API |
| --- | --- |
| `full_name` | `fullName` |
| `order_code` | `orderCode` |
| `remaining_quantity` | `remainingQuantity` |
| `created_at` | `createdAt` |
| `is_verified` | `isVerified` |

Các quy tắc bắt buộc:

1. Ánh xạ `role` hai chiều: `CUSTOMER` ↔ `Customer`, `WORKSHOP` ↔ `Supplier`, `ADMIN` ↔ `Admin`. Từ chối role không xác định; không tin role do client tự gửi để phân quyền.
2. Chuyển các cột cờ số nguyên như `is_active`, `is_verified`, `is_default`, `is_selected` thành Boolean trong response và kiểm tra đầu vào tương ứng.
3. Parse các cột JSON đã biết (`dimensions_json`, `supported_categories_json`, `specs_json`, `config_json`) thành object/array có cấu trúc; không parse mọi chuỗi một cách tùy tiện. Trả lỗi rõ ràng nếu JSON lưu trữ sai định dạng.
4. Giữ nguyên kiểu số tiền, mã định danh, timezone và nullability theo hợp đồng; định dạng ngày ISO 8601 nhất quán. Không biến `null` thành chuỗi `"null"`.
5. Dùng DTO riêng cho hợp đồng Frontend khi mô hình DB chuẩn hóa không khớp trực tiếp. Ví dụ RFQ Frontend dùng `id`, `buyerName`, `productName`, `dimensions`; DB dùng `rfq_code`, `user_id`, `variant_id`, `dimensions` lấy từ sản phẩm/configuration.

### 1.4 Xử lý `password_hash`

`Database/epack.db` và `Database/seed_data.sql` hiện dùng hash tương thích **ASP.NET Identity V3**. Hash này không tự động xác minh được bằng `bcryptjs` hay `passlib[bcrypt]`.

- Nếu chọn bcrypt, tạo lại hash cho cả 5 user mẫu bằng đúng thư viện/chi phí băm của nhánh được chọn; đặc biệt kiểm thử đăng nhập `admin` với mật khẩu demo `1`. Không lưu mật khẩu rõ trong SQL, repository, log hoặc prompt.
- Chỉ cập nhật hash seed khi đã chọn thuật toán, cấu hình cost và luồng xác minh. Thực hiện trên bản sao DB trước, kiểm tra đăng nhập từng role, rồi mới thay seed/migration.
- Nếu cần giữ mật khẩu đang có trong lần chuyển đổi, triển khai verifier tương thích Identity V3 tạm thời và rehash sang bcrypt sau lần đăng nhập hợp lệ; không giả định bcrypt đọc được Identity hash.
- Thêm rate limit, thông báo đăng nhập chung chung, thời hạn/thu hồi token và kiểm soát quyền ở server. Không giữ giới hạn 8 user của mock như giới hạn sản phẩm thật.

## 2. Bản đồ ánh xạ 1-1: Frontend → SQLite → hai backend

| Miền | Frontend Sandbox hiện tại | Bảng SQLite | Node.js (Express) — cấu trúc đích | Python (FastAPI) — cấu trúc đích |
| --- | --- | --- | --- | --- |
| **1. Xác thực & phân quyền** | `businessRules/authRules.js`, `mockDb.js` | `users`, `user_addresses`, `print_workshops` | `routes/auth.js` + `services/authService.js` | `routers/auth.py` + `services/auth_service.py` |
| **2. Tính giá & cấu hình** | `businessRules/pricingRules.js`, dữ liệu sản phẩm trong store/mock DB | `categories`, `product_variants`, `variant_images`, `pricing_tiers`, `saved_designs` | `routes/pricing.js` + service/repository tương ứng | `routers/pricing.py` + service/repository tương ứng |
| **3. RFQ & đơn hàng** | `businessRules/rfqOrderRules.js`, `apiService.js` | `rfq_requests`, `rfq_quotes`, `orders`, `order_items`, `payments` | `routes/rfqs.js`, `routes/orders.js` + service/repository | `routers/rfqs.py`, `routers/orders.py` + service/repository |
| **4. Voucher & khuyến mãi** | `businessRules/voucherRules.js`, `data/vouchers.js`, `mockDb.js` | `vouchers`, `voucher_usages` | `routes/vouchers.js` + service/repository | `routers/vouchers.py` + service/repository |
| **5. Hybrid Chat** | `chatService.js`: script FAQ trước, AI/backend sau | Không có bảng chat riêng trong 16 bảng. Khi cần, chỉ đọc dữ liệu nghiệp vụ hiện hữu theo API được phép. | `routes/chat.js` + service gọi AI | `routers/chat.py` + service gọi AI |
| **6. Thanh toán** | `businessRules/paymentRules.js`, `paymentModal.js`, mock payment ledger | `orders`, `payments` | `routes/payments.js` + `services/paymentService.js` | `routers/payments.py` + `services/payment_service.py` |

`blog_posts` là bảng thứ 16, thuộc miền nội dung chưa nằm trong 5 miền nghiệp vụ chính và luồng thanh toán bổ sung ở bảng trên. Không gán nhầm nó vào Chat hoặc tự tạo thêm bảng để lấp khoảng trống.

### 2.1 Đối chiếu đầy đủ 16 bảng thực tế

Danh sách dưới đây lấy từ `PRAGMA table_info` của `Database/epack.db`; tên cột giữ nguyên chính tả SQLite. Báo cáo schema đi kèm có thêm kiểu dữ liệu, nullability, default, nhãn FE/B2B/NEW và số dòng hiện tại.

| Bảng | Cột thực tế | Miền |
| --- | --- | --- |
| `blog_posts` | `id`, `author_id`, `title`, `slug`, `topic_tag`, `content_html`, `dieline_sample_url`, `view_count`, `created_at` | Nội dung, ngoài 5 miền hiện tại |
| `categories` | `id`, `parent_id`, `name`, `slug`, `description`, `image_url`, `sort_order`, `is_active`, `created_at` | Tính giá & cấu hình |
| `order_items` | `id`, `order_id`, `variant_id`, `saved_design_id`, `quantity`, `unit_price`, `line_total` | RFQ & đơn hàng |
| `orders` | `id`, `order_code`, `user_id`, `workshop_id`, `rfq_id`, `rfq_quote_id`, `shipping_address_id`, `voucher_id`, `subtotal`, `discount_amount`, `shipping_fee`, `total_amount`, `deposit_amount`, `status`, `payment_status`, `notes`, `created_at`, `updated_at` | RFQ & đơn hàng |
| `payments` | `id`, `order_id`, `payment_code`, `method`, `payment_type`, `amount`, `status`, `transaction_ref`, `paid_at`, `created_at`, `vnpay_txn_ref` | RFQ & đơn hàng |
| `pricing_tiers` | `id`, `variant_id`, `min_qty`, `max_qty`, `unit_price` | Tính giá & cấu hình |
| `print_workshops` | `id`, `user_id`, `workshop_name`, `supported_categories_json`, `monthly_capacity`, `machine_specs`, `is_verified`, `contact_email`, `hotline` | Xác thực & phân quyền; profile xưởng dùng trong RFQ |
| `product_variants` | `id`, `category_id`, `sku`, `name`, `material`, `dimensions_json`, `print_spec`, `min_order_qty`, `base_price`, `lead_time_days`, `is_active`, `created_at` | Tính giá & cấu hình |
| `rfq_quotes` | `id`, `rfq_id`, `workshop_id`, `unit_price`, `total_price`, `lead_time_days`, `notes`, `is_selected`, `created_at` | RFQ & đơn hàng |
| `rfq_requests` | `id`, `rfq_code`, `user_id`, `variant_id`, `saved_design_id`, `quantity`, `target_unit_price`, `specs_json`, `required_delivery_date`, `notes`, `status`, `created_at`, `updated_at` | RFQ & đơn hàng |
| `saved_designs` | `id`, `user_id`, `variant_id`, `design_name`, `config_json`, `artwork_file_url`, `preview_image_url`, `status`, `created_at`, `updated_at`, `preflight_status` | Tính giá & cấu hình |
| `user_addresses` | `id`, `user_id`, `recipient_name`, `phone`, `province_city`, `district`, `address_detail`, `is_default` | Xác thực & hồ sơ người dùng; được tham chiếu khi đặt hàng |
| `users` | `id`, `username`, `email`, `password_hash`, `full_name`, `phone`, `company_name`, `tax_code`, `company_address`, `member_tier`, `role`, `status`, `created_at`, `updated_at` | Xác thực & phân quyền |
| `variant_images` | `id`, `variant_id`, `image_url`, `alt_text`, `is_primary`, `sort_order` | Tính giá & cấu hình |
| `voucher_usages` | `id`, `voucher_id`, `user_id`, `order_id`, `used_at` | Voucher & khuyến mãi |
| `vouchers` | `id`, `code`, `title`, `description`, `discount_type`, `discount_value`, `max_discount`, `min_order_value`, `min_product_lines`, `valid_days`, `total_quantity`, `remaining_quantity`, `max_per_user`, `allow_stack_with_factory_promo`, `new_customer_only`, `reorder_only`, `referral_success`, `starts_at`, `is_active` | Voucher & khuyến mãi |

### 2.2 Các khác biệt nghiệp vụ cần mapper/service xử lý

- **Auth:** Frontend sandbox nhận `Customer`/`Supplier`/`Admin`, còn DB dùng enum uppercase. `print_workshops` là phần mở rộng hồ sơ xưởng, không phải một loại user tách biệt. Guest được phép trải nghiệm cấu hình nhưng cần chặn thao tác xác nhận/checkout theo đúng guardrail hiện có.
- **Pricing:** `pricingRules.js` có công thức vật liệu/kích thước/gia công và tier giảm giá trong code. DB đã có `pricing_tiers` và `product_variants`; backend phải xác định một nguồn giá có thẩm quyền, kiểm tra input và không tin `unitPrice` do client gửi.
- **RFQ/order:** Frontend sandbox dùng trạng thái như `Pending`, `Quoted`, `Accepted`, `Confirmed`, `InProduction`, `Shipping`, `Completed`; SQLite đang lưu các giá trị như `open`, `accepted`, `pending`, `in_production`. Tạo enum/mapper có bảng chuyển đổi tường minh, không đổi giá trị DB ngầm. Ghi RFQ, quote được chọn, order, order item, voucher usage và payment trong transaction phù hợp.
- **Voucher:** Đọc điều kiện từ bảng `vouchers`; kiểm tra tồn kho và giới hạn user qua `voucher_usages` trong transaction để tránh dùng vượt lượt đồng thời. DB seed có một lần dùng `WELCOME`, vì vậy `remaining_quantity` là 99 trong khi số phát hành là 100.
- **Chat:** Giữ câu trả lời script/FAQ tầng 1 ở `chatService.js`. Chỉ câu hỏi chưa khớp script mới cần gọi tầng 2. `DEMO_AI_API_KEY` cho phép thử Gemini trực tiếp bằng khóa cá nhân ở máy local; khóa này nhìn thấy được trong trình duyệt và không được dùng cho production. Khi bật backend, khóa AI thật chỉ nằm trong biến môi trường/secret manager server; không trả key cho Frontend. Không cần thêm bảng để triển khai chat.
- **Payments:** Dùng `orders` + `payments` hiện có; server tự lấy tổng tiền từ đơn, tính đặt cọc/full, tạo transaction reference và lưu payment. Callback thật phải được ký/xác minh ở server (MoMo HMAC-SHA256, VNPay HMAC-SHA512); không bật cờ `USE_REAL_PAYMENT_API` cho tới khi route tạo giao dịch, callback verify, cập nhật `payment_status`/`status` và retry/idempotency được kiểm thử.

## 3. Đặc thù triển khai theo lựa chọn

### 3.1 Nhánh A — Node.js / Express

**Thư viện dự kiến:** `express`, `cors`, `dotenv`, `better-sqlite3` (hoặc Prisma introspection có quản lý schema), `bcryptjs`, `jsonwebtoken`, `@google/generative-ai`.

**Cấu trúc gợi ý:**

```text
backend-node/
  src/
    app.js
    routes/                 # auth.js, pricing.js, rfqs.js, orders.js, vouchers.js, chat.js
    services/               # nghiệp vụ, không phụ thuộc Express request/response
    repositories/           # truy vấn SQLite có tham số
    serializers/            # SQLite row -> DTO camelCase; enum mapping
    middleware/             # auth JWT, role, validation, error handler
    config/
  tests/
  .env.example
```

- Dùng truy vấn tham số hóa, foreign keys bật trên mỗi kết nối SQLite, transaction cho thao tác nhiều bảng và timeout/error handler thống nhất.
- Giữ router mỏng; service thực hiện luật nghiệp vụ, repository chỉ lưu/truy vấn. Không trả raw `better-sqlite3` row.
- `better-sqlite3` là lựa chọn trực tiếp, gọn cho SQLite; nếu dùng Prisma, introspect DB hiện hữu trước và kiểm tra migration SQL sinh ra trước khi chạy. Không để schema push/reset làm mất dữ liệu.
- Một số hàm thuần như kiểm tra điều kiện, tính chiết khấu, chuẩn hóa input có thể tái sử dụng sau khi tách khỏi `window`. Không mặc định có thể bê nguyên 90% business rules: mã hiện tại dùng global `window`, `EPackMockDb`, localStorage và dữ liệu trình duyệt; cần adapter hoặc viết lại phần phụ thuộc browser rồi kiểm thử parity.
- JWT chỉ được ký bằng secret mạnh trong `.env`; hash mật khẩu mới dùng `bcryptjs` sau khi xử lý tương thích Identity V3 ở mục 1.4.

### 3.2 Nhánh B — Python / FastAPI

**Thư viện dự kiến:** `fastapi`, `uvicorn`, `sqlalchemy`, `pydantic`, `passlib[bcrypt]`, `python-jose`, `google-genai`.

**Cấu trúc gợi ý:**

```text
backend-python/
  app/
    main.py
    routers/                # auth.py, pricing.py, rfqs.py, orders.py, vouchers.py, chat.py
    services/
    repositories/
    models/                 # SQLAlchemy mapping cho schema hiện hữu
    schemas/                # Pydantic request/response DTO
    core/                   # config, auth, errors
  tests/
  .env.example
```

- Tính đường dẫn DB từ vị trí ứng dụng, không phụ thuộc thư mục hiện hành:

  ```python
  from pathlib import Path
  DATABASE_PATH = Path(__file__).resolve().parents[2] / "Database" / "epack.db"
  ```

  Nếu module config nằm ở độ sâu khác, điều chỉnh số cấp và kiểm thử `DATABASE_PATH.is_file()` khi startup. Không tạo nhầm một file `epack.db` rỗng ở thư mục làm việc.
- Dùng SQLAlchemy models ánh xạ các bảng hiện hữu; không tự chạy `create_all()` lên DB production để thay thế migration đã rà soát.
- Dùng Pydantic alias generator cho `snake_case` → `camelCase`, đồng thời serialize bằng alias rõ ràng ở response. Ví dụ với Pydantic v2:

  ```python
  from pydantic import BaseModel, ConfigDict
  from pydantic.alias_generators import to_camel

  class ApiModel(BaseModel):
      model_config = ConfigDict(
          alias_generator=to_camel,
          populate_by_name=True,
      )
  ```

  Khi trả response, dùng DTO có `response_model` và xác nhận FastAPI serialize alias (`response_model_by_alias=True`). Role mapping, JSON columns và Boolean cần mapper/validator riêng như mục 1.3; alias generator không tự giải quyết các khác biệt nghiệp vụ.
- FastAPI cung cấp OpenAPI và Swagger UI tại `/docs` trong môi trường phát triển. Giới hạn truy cập tài liệu API trên môi trường production theo chính sách triển khai.
- Dùng `passlib[bcrypt]`/`python-jose` theo cấu hình được kiểm thử; không giả định thư viện bcrypt xác minh được ASP.NET Identity V3.

### 3.3 Hợp đồng API tối thiểu

Giữ payload tương thích với adapter hiện có thay vì tự bọc mọi kết quả trong `{ "data": ... }`: `GET /rfqs` hiện được đọc như một mảng RFQ, tạo RFQ như một object RFQ, còn chat được đọc như `{ "reply": "...", "actions": [] }`. Với endpoint chưa có adapter, chốt DTO `camelCase` trước rồi cập nhật adapter, không yêu cầu UI phải biết cấu trúc SQLite.

Lỗi validation/auth trả HTTP status phù hợp cùng mã/thông báo ổn định; không biến lỗi backend thành response HTTP 200 thành công. API nên phân vùng theo miền (`/api/auth`, `/api/pricing`, `/api/rfqs`, `/api/orders`, `/api/vouchers`, `/api/chat`, `/api/payments`) và giữ đường dẫn/payload tương thích với Frontend khi được nối.

## 4. Quy trình di cư Strangler — 5 bước

1. **Chốt baseline và hợp đồng:** Đọc business rule, mock DB, adapter API và hai playbook; chạy test hiện hữu. Ghi lại input/output `camelCase`, enum/status, quyền truy cập và hành vi fallback của đúng một miền. Xác nhận schema bằng `PRAGMA` trên bản sao DB.
2. **Dựng adapter và mapper:** Tạo route/service/repository/DTO cho nhánh được chọn. Đọc/ghi 16 bảng đang có, map JSON và enum tường minh. Chuẩn bị `.env.example`, kiểm tra backup/restore và không bật cờ trên giao diện.
3. **Chuyển từng miền:** Nối một miền tại một thời điểm qua feature flag; giữ sandbox fallback khi API chưa sẵn sàng. Chuyển quyền quyết định nghiệp vụ về server, đặc biệt giá, vai trò, tồn voucher, trạng thái và thanh toán. Với Chat, giữ FAQ tầng 1 ở FE và đưa lời gọi AI tầng 2 về server.
4. **Kiểm thử tương đương và an toàn dữ liệu:** So sánh kết quả backend với rules/mock cho các ca hợp lệ, lỗi và biên; kiểm tra role mapping, camelCase, transaction, concurrent voucher use, foreign keys, hash đăng nhập và timeout. Chạy trên bản sao DB, thử rollback, sau đó mới bật cờ cho nhóm dùng thử.
5. **Phát hành có kiểm soát:** Theo dõi lỗi/fallback và dữ liệu tạo mới; tắt cờ để quay về mock nếu có sai khác. Chỉ đánh dấu miền đã nối thật sau khi nghiệm thu; cập nhật tài liệu trạng thái tích hợp. Chỉ loại bỏ mock sau khi toàn bộ luồng đã ổn định và được yêu cầu rõ ràng.

## 5. Prompt khởi động nhanh cho Agent

### 5.1 Chuyển một miền sang Node.js / Express

> Đọc `@docs/AI_AGENT_PLAYBOOK.md`, `@docs/DATABASE_SCHEMA_REPORT.md`, `@docs/NODE_PYTHON_PLAYBOOK.md` và business rules Frontend của miền được yêu cầu. Triển khai miền **[TÊN MIỀN]** trong `backend-node/` bằng Express, giữ nguyên UI và hợp đồng JSON `camelCase`. Chỉ dùng schema hiện có trong `Database/epack.db` (**16 bảng**); không tự tạo/đổi/xóa bảng. Tạo mapper `snake_case` → `camelCase`, ánh xạ role `CUSTOMER`/`WORKSHOP`/`ADMIN` sang `Customer`/`Supplier`/`Admin`, và xác minh hash ASP.NET Identity V3 trước khi đổi thuật toán. Thêm kiểm thử parity, validation, authorization và lỗi; cập nhật đúng feature flag mà không để lộ secret. `frontend/js/config.js` hiện có thể vắng mặt/ignored, vì vậy kiểm tra `config.example.js` và tên cờ thực tế trước khi nối. Không sửa `AI_AGENT_PLAYBOOK.md` hoặc `DATABASE_SCHEMA_REPORT.md`. Nêu file đã đổi và lệnh kiểm thử đã chạy.

### 5.2 Chuyển một miền sang Python / FastAPI

> Đọc `@docs/AI_AGENT_PLAYBOOK.md`, `@docs/DATABASE_SCHEMA_REPORT.md`, `@docs/NODE_PYTHON_PLAYBOOK.md` và business rules Frontend của miền được yêu cầu. Triển khai miền **[TÊN MIỀN]** trong `backend-python/` bằng FastAPI, giữ nguyên UI và hợp đồng JSON `camelCase`. Chỉ ánh xạ schema hiện có trong `Database/epack.db` (**16 bảng**); không tự tạo/đổi/xóa bảng. Dùng SQLAlchemy với đường dẫn DB được tính từ vị trí ứng dụng, Pydantic alias/DTO, mapper role `CUSTOMER`/`WORKSHOP`/`ADMIN` sang `Customer`/`Supplier`/`Admin`, transaction và kiểm thử parity. Xử lý hash ASP.NET Identity V3 trước khi dùng bcrypt; secret AI/JWT chỉ đọc từ `.env`. Kiểm tra cấu hình thực tế (`config.example.js`, `apiService.js`) vì `frontend/js/config.js` có thể vắng mặt/ignored và một số tên cờ hiện khác tài liệu mục tiêu. Không sửa `AI_AGENT_PLAYBOOK.md` hoặc `DATABASE_SCHEMA_REPORT.md`. Nêu file đã đổi và lệnh kiểm thử đã chạy.
