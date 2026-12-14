# E-PACK SQLite Schema Report

**Database:** `Database/epack.db`  
**Inspected:** 2026-12-12  
**SQLite:** 3.39.4  
**Result:** 16 application tables, 165 columns, and 53 seeded rows; `PRAGMA integrity_check` = `ok`; `PRAGMA foreign_key_check` = no errors.

## Legend

- **FE**: field or concept currently represented in the frontend; SQL `snake_case` fields map to JavaScript `camelCase` where applicable.
- **NEW**: added by the schema migration in this update.
- **B2B**: backend/database-specific field without a direct frontend field.
- Unmarked columns are existing persistence/workflow columns. `PK` is primary key, `NN` is `NOT NULL`.

The database uses integer IDs while frontend mock records may use string IDs. Frontend `Supplier` and `Customer` roles map to database `WORKSHOP` and `CUSTOMER`; database roles are uppercase. Passwords are stored as ASP.NET Identity V3-compatible `password_hash`, not in plaintext.

## Tables and actual columns

### 1. `blog_posts` — 3 rows

`id INTEGER PK`, `author_id INTEGER NN`, `title TEXT NN`, `slug TEXT NN`, `topic_tag TEXT`, `content_html TEXT NN`, `dieline_sample_url TEXT`, `view_count INTEGER NN DEFAULT 0`, `created_at TEXT NN DEFAULT CURRENT_TIMESTAMP`.  
**Mapping:** B2B publishing/content; no current frontend data module.

### 2. `categories` — 4 rows

`id INTEGER PK`, `parent_id INTEGER`, `name TEXT NN` **[FE]**, `slug TEXT NN` **[FE]**, `description TEXT` **[FE]**, `image_url TEXT` **[FE]**, `sort_order INTEGER NN DEFAULT 0`, `is_active INTEGER NN DEFAULT 1` **[FE]**, `created_at TEXT NN DEFAULT CURRENT_TIMESTAMP`.  
**Mapping:** frontend packaging categories; image URL and category key/slug require API mapping.

### 3. `order_items` — 1 row

`id INTEGER PK`, `order_id INTEGER NN` **[FE]**, `variant_id INTEGER NN` **[FE]**, `saved_design_id INTEGER`, `quantity INTEGER NN` **[FE]**, `unit_price NUMERIC NN` **[FE]**, `line_total NUMERIC NN` **[FE]**.  
**Mapping:** frontend cart/order items; database references normalized product variants and saved designs.

### 4. `orders` — 1 row

`id INTEGER PK`, `order_code TEXT NN` **[FE]**, `user_id INTEGER NN` **[FE]**, `workshop_id INTEGER`, `rfq_id INTEGER`, `rfq_quote_id INTEGER`, `shipping_address_id INTEGER`, `voucher_id INTEGER` **[FE]**, `subtotal NUMERIC NN DEFAULT 0` **[FE]**, `discount_amount NUMERIC NN DEFAULT 0` **[FE]**, `shipping_fee NUMERIC NN DEFAULT 0`, `total_amount NUMERIC NN DEFAULT 0` **[FE]**, `deposit_amount NUMERIC NN DEFAULT 0`, `status TEXT NN DEFAULT 'pending'` **[FE]**, `payment_status TEXT NN DEFAULT 'unpaid'`, `notes TEXT`, `created_at TEXT NN DEFAULT CURRENT_TIMESTAMP` **[FE]**, `updated_at TEXT NN DEFAULT CURRENT_TIMESTAMP`.  
**Mapping:** frontend order shape maps `order_code`, `total_amount`, and `created_at` to `id`, `total`, and `createdAt`; workflow and payment references are database-specific.

### 5. `payments` — 1 row

`id INTEGER PK`, `order_id INTEGER NN`, `payment_code TEXT NN`, `method TEXT NN DEFAULT 'bank_transfer'`, `payment_type TEXT NN DEFAULT 'deposit'`, `amount NUMERIC NN`, `status TEXT NN DEFAULT 'pending'`, `transaction_ref TEXT`, `paid_at TEXT`, `created_at TEXT NN DEFAULT CURRENT_TIMESTAMP`, `vnpay_txn_ref TEXT` **[NEW, B2B]**.  
**Mapping:** payment ledger and gateway references are backend/database-specific.

### 6. `pricing_tiers` — 13 rows

`id INTEGER PK`, `variant_id INTEGER NN`, `min_qty INTEGER NN`, `max_qty INTEGER`, `unit_price NUMERIC NN`.  
**Mapping:** pricing concept exists in frontend rules; normalized tier table is database-specific.

### 7. `print_workshops` — 2 rows

`id INTEGER PK`, `user_id INTEGER NN`, `workshop_name TEXT NN` **[FE]**, `supported_categories_json TEXT NN DEFAULT '[]'` **[FE]**, `monthly_capacity INTEGER NN DEFAULT 0` **[FE]**, `machine_specs TEXT` **[FE]**, `is_verified INTEGER NN DEFAULT 0` **[FE]**, `contact_email TEXT NN DEFAULT ''` **[NEW, B2B]**, `hotline TEXT NN DEFAULT ''` **[NEW, B2B]**.  
**Mapping:** frontend supplier `businessInfo` is less detailed; contact fields are populated from the corresponding user seed.

### 8. `product_variants` — 4 rows

`id INTEGER PK`, `category_id INTEGER NN`, `sku TEXT NN`, `name TEXT NN` **[FE]**, `material TEXT` **[FE]**, `dimensions_json TEXT` **[FE]**, `print_spec TEXT`, `min_order_qty INTEGER NN DEFAULT 100`, `base_price NUMERIC NN` **[FE]**, `lead_time_days INTEGER NN DEFAULT 7`, `is_active INTEGER NN DEFAULT 1` **[FE]**, `created_at TEXT NN DEFAULT CURRENT_TIMESTAMP`.  
**Mapping:** corresponds to frontend products; category, dimensions, and image structure need API serialization.

### 9. `rfq_quotes` — 2 rows

`id INTEGER PK`, `rfq_id INTEGER NN` **[FE]**, `workshop_id INTEGER NN` **[FE]**, `unit_price NUMERIC NN` **[FE]**, `total_price NUMERIC NN` **[FE]**, `lead_time_days INTEGER NN` **[FE]**, `notes TEXT` **[FE]**, `is_selected INTEGER NN DEFAULT 0` **[FE]**, `created_at TEXT NN DEFAULT CURRENT_TIMESTAMP`.  
**Mapping:** frontend bid/quote workflow.

### 10. `rfq_requests` — 1 row

`id INTEGER PK`, `rfq_code TEXT NN` **[FE]**, `user_id INTEGER NN` **[FE]**, `variant_id INTEGER`, `saved_design_id INTEGER`, `quantity INTEGER NN` **[FE]**, `target_unit_price NUMERIC`, `specs_json TEXT` **[FE]**, `required_delivery_date TEXT`, `notes TEXT` **[FE]**, `status TEXT NN DEFAULT 'open'` **[FE]**, `created_at TEXT NN DEFAULT CURRENT_TIMESTAMP` **[FE]**, `updated_at TEXT NN DEFAULT CURRENT_TIMESTAMP`.  
**Mapping:** frontend RFQ contract maps `rfq_code` to RFQ `id`; remaining workflow fields map by camelCase.

### 11. `saved_designs` — 1 row

`id INTEGER PK`, `user_id INTEGER NN`, `variant_id INTEGER NN`, `design_name TEXT NN` **[FE]**, `config_json TEXT NN DEFAULT '{}'` **[FE]**, `artwork_file_url TEXT` **[FE]**, `preview_image_url TEXT` **[FE]**, `status TEXT NN DEFAULT 'draft'` **[FE]**, `created_at TEXT NN DEFAULT CURRENT_TIMESTAMP` **[FE]**, `updated_at TEXT NN DEFAULT CURRENT_TIMESTAMP`, `preflight_status TEXT NN DEFAULT 'pending'` **[NEW, B2B]**.  
**Mapping:** frontend saved designs; preflight lifecycle is new print-production metadata.

### 12. `user_addresses` — 3 rows

`id INTEGER PK`, `user_id INTEGER NN`, `recipient_name TEXT NN`, `phone TEXT NN`, `province_city TEXT NN`, `district TEXT NN`, `address_detail TEXT NN`, `is_default INTEGER NN DEFAULT 0`.  
**Mapping:** normalized B2B address book; frontend currently stores simpler profile/address data.

### 13. `users` — 5 rows

`id INTEGER PK` **[FE, type normalized]**, `username TEXT NN` **[FE]**, `email TEXT NN` **[FE]**, `password_hash TEXT NN` **[B2B/security]**, `full_name TEXT NN` **[FE]**, `phone TEXT` **[FE]**, `company_name TEXT` **[FE]**, `tax_code TEXT` **[B2B, existing]**, `company_address TEXT` **[NEW, B2B]**, `member_tier TEXT NN DEFAULT 'STANDARD'` **[NEW, B2B]**, `role TEXT NN DEFAULT 'CUSTOMER'` **[FE, normalized enum]**, `status TEXT NN DEFAULT 'active'`, `created_at TEXT NN DEFAULT CURRENT_TIMESTAMP` **[FE]**, `updated_at TEXT NN DEFAULT CURRENT_TIMESTAMP`.  
**Mapping:** `username` and `email` are both unique and required. Sample roles are `ADMIN`, `CUSTOMER`, `WORKSHOP`; frontend `Supplier` maps to `WORKSHOP`. The seeded `admin` username has password `1`; mock customer/workshop identities match `mockDb.js` and use the passwords documented in `Database/seed_data.sql`.

### 14. `variant_images` — 5 rows

`id INTEGER PK`, `variant_id INTEGER NN`, `image_url TEXT NN`, `alt_text TEXT`, `is_primary INTEGER NN DEFAULT 0`, `sort_order INTEGER NN DEFAULT 0`.  
**Mapping:** frontend products currently keep a single image URL; gallery/ordering is database-specific.

### 15. `voucher_usages` — 1 row

`id INTEGER PK`, `voucher_id INTEGER NN`, `user_id INTEGER NN`, `order_id INTEGER NN`, `used_at TEXT NN DEFAULT CURRENT_TIMESTAMP`.  
**Mapping:** relational equivalent of mock voucher usage counters; supports per-user usage history.

### 16. `vouchers` — 6 rows

`id INTEGER PK` **[FE, type normalized]**, `code TEXT NN` **[FE]**, `title TEXT NN` **[FE]**, `description TEXT NN` **[FE]**, `discount_type TEXT NN DEFAULT 'percent'` **[FE]**, `discount_value NUMERIC NN` **[FE]**, `max_discount NUMERIC` **[FE]**, `min_order_value NUMERIC NN DEFAULT 0` **[FE]**, `min_product_lines INTEGER NN DEFAULT 0` **[FE]**, `valid_days INTEGER NN DEFAULT 30` **[FE]**, `total_quantity INTEGER` **[FE]**, `remaining_quantity INTEGER` **[FE]**, `max_per_user INTEGER NN DEFAULT 1` **[FE]**, `allow_stack_with_factory_promo INTEGER NN DEFAULT 1` **[NEW, FE]**, `new_customer_only INTEGER NN DEFAULT 0` **[NEW, FE]**, `reorder_only INTEGER NN DEFAULT 0` **[NEW, FE]**, `referral_success INTEGER NN DEFAULT 0` **[NEW, FE]**, `starts_at TEXT NN DEFAULT CURRENT_TIMESTAMP` **[NEW, FE: startsAt]**, `is_active INTEGER NN DEFAULT 1` **[FE]**.  
**Mapping:** frontend `camelCase` maps to these `snake_case` columns. Voucher quantities and conditions match `frontend/js/data/vouchers.js`; `WELCOME.remaining_quantity` is 99 because one seeded order already used the code.

## Post-migration seed reconciliation

| Code | Discount | Conditions | Valid days | Issued / remaining | Per user |
|---|---:|---|---:|---:|---:|
| `WELCOME` | 5%, max 500,000 VND | New customer | 30 | 100 / 99* | 1 |
| `BULK3` | 3% | Minimum order 10,000,000 VND | 30 | 80 / 80 | 2 |
| `COMBO5` | 5% | At least 2 product lines | 30 | 80 / 80 | 2 |
| `REORDER3` | 3% | Reorder only | 60 | 100 / 100 | 2 |
| `REFER100K` | Fixed 100,000 VND | Successful referral | 30 | 50 / 50 | 1 |
| `SEASONAL` | 5%, max 500,000 VND | Seasonal | 15 | 100 / 100 | 1 |

`*` One WELCOME redemption is retained in `voucher_usages`; therefore its available count is one below the initial frontend seed.

The existing sample order was recalculated against WELCOME: subtotal 29,500,000 VND, discount 500,000 VND, shipping 300,000 VND, total 29,300,000 VND, and 50% deposit/payment 14,650,000 VND. The existing RFQ, quote, order, payment, address, and voucher-use records remain present with valid foreign keys.
