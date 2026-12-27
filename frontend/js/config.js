export const APP_CONFIG = {
  BACKEND_TYPE: "node", // "mock" | "node" (local Express API)
  API_BASE_URL: "http://127.0.0.1:5000/api",
  PAYMENT_CONFIG: {
    DEFAULT_PROVIDER: "VNPAY"
  },
  FEATURE_FLAGS: {
    USE_REAL_AUTH_API: true,
    USE_REAL_PRICING_API: true,
    USE_REAL_RFQ_API: true,
    USE_REAL_VOUCHER_API: true,
    USE_REAL_CHAT_API: true,
    USE_REAL_PAYMENT_API: true,
    USE_REAL_UPLOAD_API: true
  }
};
