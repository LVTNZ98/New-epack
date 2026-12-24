// ============================================================================
// [FEATURE: VNPAY SANDBOX CHECKOUT]
// [TECH-SPEC: Backend creates and signs the VNPay request; callbacks are verified server-side.]
// [FILES-SYNC: frontend/checkout.html, frontend/js/dashboard.js, frontend/js/paymentModal.js, backend/src/routes/payments.js]
// ============================================================================
(function () {
  const DEFAULT_CONFIG = {
    BACKEND_TYPE: 'mock',
    API_BASE_URL: 'http://localhost:5000/api',
    FEATURE_FLAGS: { USE_REAL_PAYMENT_API: false }
  };
  let configPromise;

  async function getConfig() {
    if (!configPromise) {
      configPromise = (async () => {
        const configUrl = new URL('js/config.js', document.baseURI);
        const response = await fetch(configUrl, { method: 'HEAD', cache: 'no-store' });
        if (response.status === 404) return DEFAULT_CONFIG;
        if (!response.ok && response.status !== 405) {
          throw new Error(`Không thể đọc js/config.js (HTTP ${response.status}).`);
        }
        const module = await import(configUrl.href);
        const config = module.APP_CONFIG || {};
        return {
          ...DEFAULT_CONFIG,
          ...config,
          FEATURE_FLAGS: { ...DEFAULT_CONFIG.FEATURE_FLAGS, ...(config.FEATURE_FLAGS || {}) }
        };
      })().catch(error => {
        console.info('E-PACK: js/config.js chưa khả dụng; dùng thanh toán demo.', error);
        return DEFAULT_CONFIG;
      });
    }
    return configPromise;
  }

  function calculatePaymentBreakdown(totalAmount, paymentType, depositAmount) {
    return window.EPackRfqOrderRules.calculatePaymentBreakdown(totalAmount, paymentType, depositAmount);
  }

  function isRealPaymentEnabled(config) {
    return config.BACKEND_TYPE === 'node'
      && config.FEATURE_FLAGS?.USE_REAL_PAYMENT_API === true;
  }

  function makeTransactionRef() {
    return `EP${Date.now()}${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  }

  function openGatewayResult(result, paymentRequest) {
    if (result.isSandboxSimulated === true || result.isDemoSimulation === true) {
      if (!window.EPackPaymentModal?.open) throw new Error('Giao diện thanh toán demo chưa sẵn sàng.');
      return window.EPackPaymentModal.open({
        ...paymentRequest,
        transactionRef: result.transactionRef,
        amount: result.amount,
        isDemoSimulation: true
      });
    }
    if (typeof result.paymentUrl !== 'string' || !result.paymentUrl.trim()) {
      throw new Error('Backend chưa trả về đường dẫn VNPay hợp lệ.');
    }
    const checkoutUrl = new URL(result.paymentUrl);
    if (checkoutUrl.protocol !== 'https:'
      || !['sandbox.vnpaytest.vn', 'sandbox.vnpayment.vn'].includes(checkoutUrl.hostname)) {
      throw new Error('Đường dẫn VNPay sandbox không hợp lệ.');
    }
    window.location.assign(checkoutUrl.href);
    return { mode: 'redirect', paymentUrl: checkoutUrl.href };
  }

  async function createPaymentRequest(order, paymentType) {
    if (!order || !String(order.id || '').trim()) {
      throw new Error('Không tìm thấy đơn hàng cần thanh toán.');
    }
    if (!['deposit', 'full'].includes(paymentType)) {
      throw new Error('Loại thanh toán không hợp lệ.');
    }
    const storedOrder = window.EPackApiService?.getOrderById(order.id)
      || window.EPackStore?.getOrderById(order.id);
    if (!storedOrder) throw new Error('Đơn hàng không tồn tại hoặc bạn không có quyền thanh toán.');
    order = storedOrder;
    const status = String(order.status || '').trim().toUpperCase();
    if (['PENDING', 'QUOTED', 'CHỜ BÁO GIÁ', 'AWAITING_QUOTE'].includes(status)) {
      throw new Error('Chỉ có thể thanh toán đơn mẫu cố định hoặc RFQ đã chốt xưởng.');
    }
    const hasDeposit = String(order.paymentStatus || '').toLowerCase() === 'deposited';
    if (String(order.paymentStatus || '').toLowerCase() === 'paid') {
      throw new Error('Đơn hàng này đã được thanh toán đầy đủ.');
    }
    if (hasDeposit && paymentType !== 'full') {
      throw new Error('Đơn hàng đã đặt cọc; chỉ có thể thanh toán phần số dư.');
    }
    if (order.sourceType === 'rfq') {
      if ((!hasDeposit && status !== 'ACCEPTED')
        || (hasDeposit && status !== 'FILE_REVIEW')
        || String(order.rfqStatus || '').toUpperCase() !== 'ACCEPTED'
        || !String(order.workshopId || '').trim() || !String(order.bidId || '').trim()) {
        throw new Error('RFQ cần được khách hàng chốt xưởng trước khi thanh toán.');
      }
    } else if (order.sourceType === 'catalog') {
      if (order.fixedPrice !== true || (!hasDeposit && status !== 'AWAITINGPAYMENT')
        || (hasDeposit && status !== 'FILE_REVIEW')) {
        throw new Error('Chỉ đơn mua mẫu có giá cố định và đang chờ thanh toán mới được tạo giao dịch.');
      }
    } else {
      throw new Error('Đơn hàng chưa có nguồn mua hợp lệ để thanh toán.');
    }

    const total = Number(order.totalAmount ?? order.total);
    if (!Number.isFinite(total) || total <= 0) throw new Error('Tổng giá trị đơn hàng phải lớn hơn 0.');
    const savedDeposit = Number(order.depositAmount);
    const paymentBreakdown = calculatePaymentBreakdown(
      total,
      paymentType,
      paymentType === 'deposit' && savedDeposit > 0 ? savedDeposit : undefined
    );
    if (hasDeposit) paymentBreakdown.amountDueNow = total - savedDeposit;
    const amount = paymentBreakdown.amountDueNow;
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > total) {
      throw new Error('Số tiền thanh toán không hợp lệ.');
    }

    const config = await getConfig();
    if (!isRealPaymentEnabled(config) && window.EPackMockDb?.hasPendingPaymentForOrder?.(order.id)) {
      throw new Error('Đơn hàng đang có một giao dịch thanh toán cần xử lý.');
    }
    return {
      orderId: String(order.id),
      orderCode: String(order.orderCode || order.id),
      provider: 'VNPAY',
      paymentType,
      amount,
      paymentBreakdown,
      transactionRef: makeTransactionRef()
    };
  }

  async function initiatePaymentGateway(paymentRequest) {
    if (!paymentRequest || !paymentRequest.transactionRef) {
      throw new Error('Yêu cầu thanh toán không hợp lệ.');
    }
    const config = await getConfig();
    if (isRealPaymentEnabled(config)) {
      const result = await window.EPackApiService.createGatewayPayment({
        orderId: paymentRequest.orderId,
        paymentType: paymentRequest.paymentType
      });
      return openGatewayResult(result, paymentRequest);
    }

    if (!window.EPackPaymentModal?.open) throw new Error('Giao diện thanh toán demo chưa sẵn sàng.');
    window.EPackMockDb.createPayment(paymentRequest);
    return window.EPackPaymentModal.open({ ...paymentRequest, isDemoSimulation: true });
  }

  async function resumePendingPayment(payment) {
    const transactionRef = String(payment?.transactionRef || '').trim();
    if (!transactionRef) throw new Error('Không tìm thấy mã giao dịch cần tiếp tục.');
    const config = await getConfig();
    if (isRealPaymentEnabled(config)) {
      const result = await window.EPackApiService.resumePendingPayment(transactionRef);
      return openGatewayResult(result, payment);
    }
    const storedPayment = window.EPackMockDb.getPaymentByRef(transactionRef);
    if (!storedPayment || storedPayment.status !== 'pending') {
      throw new Error('Giao dịch này không còn ở trạng thái chờ thanh toán.');
    }
    if (!window.EPackPaymentModal?.open) throw new Error('Giao diện thanh toán demo chưa sẵn sàng.');
    return window.EPackPaymentModal.open({
      ...storedPayment,
      isDemoSimulation: true
    });
  }

  async function confirmDemoPayment(transactionRef, success) {
    const config = await getConfig();
    if (isRealPaymentEnabled(config)) {
      const result = await window.EPackApiService.confirmDemoPayment(transactionRef, success);
      return {
        ...result,
        isSuccess: result.isSuccess === true,
        message: result.isSuccess
          ? 'Thanh toán demo đã được ghi nhận. Đơn hàng đang chờ duyệt file in.'
          : 'Giao dịch demo thất bại. Bạn có thể thử lại.'
      };
    }
    const payment = window.EPackMockDb.getPaymentByRef(transactionRef);
    if (!payment) throw new Error('Không tìm thấy giao dịch demo.');
    const order = window.EPackApiService?.getOrderById(payment.orderId)
      || window.EPackStore?.getOrderById(payment.orderId);
    if (!order) throw new Error('Không tìm thấy đơn hàng liên kết với giao dịch.');
    if (success) {
      const status = payment.paymentType === 'deposit' ? 'deposited' : 'paid';
      const updated = await syncMockOrderPaymentStatus(payment, order, status);
      return { ...updated, isSuccess: true, message: 'Thanh toán demo đã được xác nhận.' };
    }
    window.EPackMockDb.updatePaymentStatus(transactionRef, 'failed');
    return { isSuccess: false, message: 'Giao dịch demo thất bại. Bạn có thể thử lại.' };
  }

  async function syncMockOrderPaymentStatus(payment, order, paymentStatus) {
    const updatedPayment = window.EPackMockDb.updatePaymentStatus(
      payment.transactionRef,
      'paid',
      new Date().toISOString()
    );
    if (order.voucherCode && order.voucherUsageApplied !== true) {
      window.EPackBusinessRules.voucher.consumeVoucherUsage(order.voucherCode, order.userId);
    }
    const apiOrder = window.EPackApiService?.getOrderById(payment.orderId);
    const updateOrder = apiOrder
      ? window.EPackApiService.updateOrderPaymentStatus
      : window.EPackStore.updateOrderPaymentStatus;
    const orderUpdated = updateOrder.call(
      apiOrder ? window.EPackApiService : window.EPackStore,
      payment.orderId,
      paymentStatus,
      true,
      payment.amount,
      Boolean(order.voucherCode)
    );
    if (!orderUpdated) throw new Error('Không thể cập nhật trạng thái đơn hàng demo.');
    return {
      payment: updatedPayment,
      order: apiOrder
        ? window.EPackApiService.getOrderById(payment.orderId)
        : window.EPackStore.getOrderById(payment.orderId),
      paymentStatus,
      orderStatus: 'FILE_REVIEW'
    };
  }

  async function verifyVnpayReturn(callbackParams) {
    const config = await getConfig();
    if (!isRealPaymentEnabled(config)) {
      throw new Error('Để xác minh VNPay, cần bật Node API và USE_REAL_PAYMENT_API.');
    }
    const result = await window.EPackApiService.verifyPayment(callbackParams);
    return {
      ...result,
      isSuccess: result.isSuccess === true,
      message: result.isSuccess
        ? 'VNPay đã xác nhận thanh toán. Đơn hàng đang chờ duyệt file in.'
        : 'Giao dịch chưa hoàn tất hoặc đã bị hủy. Bạn có thể thử lại từ đơn hàng.'
    };
  }

  window.EPackPaymentRules = {
    calculatePaymentBreakdown,
    createPaymentRequest,
    initiatePaymentGateway,
    resumePendingPayment,
    confirmDemoPayment,
    verifyVnpayReturn
  };
})();
