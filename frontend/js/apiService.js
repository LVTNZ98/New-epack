(function () {
  const STORAGE_KEY = 'epack.marketplace.v1.workflow';
  const rules = window.EPackBusinessRules.rfqOrder;
  const ORDER_STATUSES = ['FILE_REVIEW', 'IN_PRODUCTION', 'Shipping', 'Completed'];
  const STATUS_LABELS = {
    ...rules.STATUS_LABELS,
    AwaitingPayment: 'Chờ thanh toán',
    Cancelled: 'Đã hủy',
    SHIPPING: 'Đang giao hàng',
    COMPLETED: 'Hoàn thành'
  };
  const DEFAULT_CONFIG = {
    BACKEND_TYPE: 'mock',
    API_BASE_URL: 'http://localhost:5000/api',
    PAYMENT_CONFIG: {
      DEFAULT_PROVIDER: 'VNPAY'
    },
    FEATURE_FLAGS: {
      USE_REAL_AUTH_API: false,
      USE_REAL_PRICING_API: false,
      USE_REAL_RFQ_API: false,
      USE_REAL_VOUCHER_API: false,
      USE_REAL_CHAT_API: false,
      USE_REAL_PAYMENT_API: false
    }
  };
  let configPromise;
  let pricingCatalogPromise;
  let lastRfqApiFailureAt = 0;
  let remoteOrderCache = [];
  let lastOrderSummary = null;
  const seedData = {
    supplierProfile: {
      name: 'Xưởng In Tân Bình',
      monthlyCapacity: 50000,
      strengths: 'Hộp giấy, Túi giấy',
      machines: 'Máy in Offset, Máy in Kỹ thuật số',
      notes: 'Nhận in offset số lượng lớn, hỗ trợ in mẫu và kiểm màu.',
      userId: 'member-supplier-1',
      workshopId: 'member-supplier-1',
      shortDescription: '',
      portfolioFileUrl: '',
      portfolioUpdatedAt: ''
    },
    rfqs: [
      {
        id: 'RFQ-260601',
        userId: 'member-customer-1',
        buyerName: 'Cà Phê Mộc',
        productId: 'bag-3',
        productName: 'Túi giấy Đáy dẹp',
        productCategory: 'bag',
        minOrderQuantity: 500,
        dimensions: { length: 180, width: 80, height: 240 },
        material: 'Kraft',
        finish: 'Cán mờ',
        quantity: 3000,
        neededBy: '2027-01-15',
        notes: 'Ưu tiên giấy thân thiện môi trường.',
        status: 'Pending',
        bids: [],
        createdAt: '2026-12-01T09:00:00.000Z'
      },
      {
        id: 'RFQ-260602',
        userId: 'member-customer-1',
        buyerName: 'Cà Phê Mộc',
        productId: 'box-1',
        productName: 'Hộp giấy Nắp gài',
        productCategory: 'box',
        minOrderQuantity: 500,
        productCategory: 'box',
        minOrderQuantity: 500,
        dimensions: { length: 120, width: 80, height: 45 },
        material: 'Ivory',
        finish: 'Ép kim',
        quantity: 2000,
        neededBy: '2027-01-20',
        notes: 'Ép kim logo mặt trước.',
        status: 'Quoted',
        bids: [
          { id: 'BID-260601', supplierId: 'member-supplier-1', workshopId: 'member-supplier-1', supplierName: 'Xưởng In Tân Bình', workshop: { supportedCategories: ['box', 'bag'], monthlyCapacity: 50000, machines: 'Máy in Offset, Máy in Kỹ thuật số', isVerified: true, region: 'TP. Hồ Chí Minh', shortDescription: '', portfolioFileUrl: '' }, unitPrice: 4200, leadTimeDays: 12, notes: 'Có thể hỗ trợ mẫu ép kim trước khi sản xuất.' },
          { id: 'BID-260602', supplierId: 'member-supplier-2', workshopId: 'member-supplier-2', supplierName: 'Bao Bì Đồng Nai', workshop: { supportedCategories: ['box', 'bag', 'tube'], monthlyCapacity: 30000, machines: 'Máy in Offset', isVerified: true, region: 'Đồng Nai', shortDescription: '', portfolioFileUrl: '' }, unitPrice: 3950, leadTimeDays: 15, notes: 'Máy Offset, kiểm màu và duyệt mẫu trước khi in.' }
        ],
        createdAt: '2026-12-03T09:00:00.000Z'
      }
    ],
    orders: [
      {
        id: 'EP-260601',
        sourceType: 'rfq',
        userId: 'member-customer-1',
        rfqId: 'RFQ-260600',
        bidId: 'BID-260600',
        rfqStatus: 'Accepted',
        buyerName: 'Cà Phê Mộc',
        workshopId: 'member-supplier-1',
        supplierId: 'member-supplier-1',
        supplierName: 'Xưởng In Tân Bình',
        productName: 'Hộp giấy Âm dương',
        dimensions: { length: 220, width: 160, height: 80 },
        material: 'Ivory',
        quantity: 1500,
        unitPrice: 5200,
        subtotal: 7800000,
        discountAmount: 0,
        shippingFee: 0,
        depositAmount: 3900000,
        totalAmount: 7800000,
        total: 7800000,
        paymentStatus: 'deposited',
        status: 'IN_PRODUCTION',
        createdAt: '2026-11-28T09:00:00.000Z'
      }
    ]
  };
  const adminDashboardData = {
    kpis: {
      monthlyRevenue: 48500000,
      revenueChange: 12.5,
      previousRevenue: 43100000,
      newOrders: 12,
      productionQuantity: 18500,
      bestProduct: 'Hộp nắp gài Kraft',
      bestProductQuantity: 8500,
      pendingRfqs: 5
    },
    monthlyRevenue: [28, 32, 36, 39, 42, 8, 43, 47, 5, 50, 48, 47],
    rfqs: [
      { id: 'RFQ-2041', customer: 'Cà Phê Mộc', product: 'Hộp nắp gài Kraft', status: 'Chờ duyệt' },
      { id: 'RFQ-2040', customer: 'Lành Studio', product: 'Túi giấy Ivory', status: 'Đang báo giá' },
      { id: 'RFQ-2039', customer: 'Trà An Nhiên', product: 'Hộp quà 6 ngăn', status: 'Chờ duyệt' },
      { id: 'RFQ-2038', customer: 'Mỹ phẩm Mộc', product: 'Hộp mỹ phẩm', status: 'Đã duyệt' },
      { id: 'RFQ-2037', customer: 'Bếp Nhà Mình', product: 'Túi Kraft đáy đứng', status: 'Đang báo giá' }
    ],
    productionOrders: [
      { id: 'EP-261208', date: '08/12/2026', customer: 'Cà Phê Mộc', product: 'Hộp nắp gài Kraft', specs: '12 × 8 × 5 cm · In 4 màu · Cán mờ', quantity: 3000, total: 12600000, status: 'Chờ duyệt file' },
      { id: 'EP-261206', date: '06/12/2026', customer: 'Lành Studio', product: 'Túi giấy Ivory', specs: '20 × 10 × 25 cm · In 4 màu · Ép kim', quantity: 2000, total: 9800000, status: 'Kiểm tra CMYK' },
      { id: 'EP-261204', date: '04/12/2026', customer: 'Trà An Nhiên', product: 'Hộp quà 6 ngăn', specs: '24 × 18 × 8 cm · In Offset · Cán mờ', quantity: 1500, total: 11250000, status: 'Đã duyệt file' },
      { id: 'EP-261202', date: '02/12/2026', customer: 'Mỹ phẩm Mộc', product: 'Hộp mỹ phẩm', specs: '8 × 5 × 14 cm · In 4 màu · Phủ UV', quantity: 5000, total: 8750000, status: 'Đang sản xuất' },
      { id: 'EP-261201', date: '01/12/2026', customer: 'Bếp Nhà Mình', product: 'Túi Kraft đáy đứng', specs: '16 × 9 × 22 cm · In 2 màu · Cán mờ', quantity: 2500, total: 6100000, status: 'Chờ duyệt file' }
    ]
  };

  // ============================================================================
  // [FEATURE: CHỨC NĂNG QUẢN TRỊ ADMIN]
  // [TECH-SPEC: Sandbox dashboard đọc KPI/RFQ/order seed; API Node phải trả thống kê có phân quyền Admin.]
  // [FILES-SYNC: frontend/admin-dashboard.html, frontend/js/apiService.js, backend/src/routes/admin.js (đích)]
  // ============================================================================
  function getAdminDashboardData() {
    const data = readData();
    const approvedIds = new Set(Array.isArray(data.adminApprovedProductionOrderIds) ? data.adminApprovedProductionOrderIds : []);
    return {
      kpis: { ...adminDashboardData.kpis },
      monthlyRevenue: adminDashboardData.monthlyRevenue.slice(),
      rfqs: adminDashboardData.rfqs.map(rfq => ({ ...rfq })),
      productionOrders: adminDashboardData.productionOrders.map(order => ({
        ...order,
        status: approvedIds.has(order.id) ? 'Đã duyệt file' : order.status
      }))
    };
  }

  async function getAdminStatistics() {
    const config = await getConfig();
    if (!isFeatureEnabled(config, 'USE_REAL_AUTH_API')) return null;
    return requestNode('/admin/statistics');
  }

  function approveProductionOrders(orderIds) {
    if (!Array.isArray(orderIds) || orderIds.length === 0) {
      throw new Error('Hãy chọn ít nhất một đơn hàng để duyệt.');
    }
    const knownIds = new Set(adminDashboardData.productionOrders.map(order => order.id));
    const validIds = orderIds.filter(id => knownIds.has(id));
    if (validIds.length !== orderIds.length) {
      throw new Error('Danh sách có mã đơn hàng không hợp lệ.');
    }
    const data = readData();
    const approvedIds = Array.isArray(data.adminApprovedProductionOrderIds) ? data.adminApprovedProductionOrderIds : [];
    data.adminApprovedProductionOrderIds = [...new Set([...approvedIds, ...validIds])];
    writeData(data);
    return getAdminDashboardData().productionOrders.filter(order => validIds.includes(order.id));
  }

  async function getConfig() {
    if (!configPromise) {
      configPromise = (async() => {
        const configUrl = new URL('js/config.js', document.baseURI);
        const probe = await fetch(configUrl, { method: 'HEAD', cache: 'no-store' });
        if (probe.status === 404) return DEFAULT_CONFIG;
        if (!probe.ok && probe.status !== 405) throw new Error(`Không thể đọc js/config.js (HTTP ${probe.status}).`);
        const module = await import(configUrl.href);
        const appConfig = module.APP_CONFIG || {};
        return {
          ...DEFAULT_CONFIG,
          ...appConfig,
          FEATURE_FLAGS: { ...DEFAULT_CONFIG.FEATURE_FLAGS, ...(appConfig.FEATURE_FLAGS || {}) }
        };
      })().catch(error => {
        console.info('E-PACK: js/config.js chưa khả dụng; dùng RFQ localStorage mock.', error);
        return DEFAULT_CONFIG;
      });
    }
    return configPromise;
  }

  async function requestRfqApi(apiUrl, path, options = {}) {
    if (!apiUrl) throw new Error('API_BASE_URL chưa được cấu hình.');
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/rfqs${path}`, {
        ...options,
        headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
        signal: controller.signal
      });
      if (!response.ok) throw new Error(`Backend RFQ API trả về HTTP ${response.status}.`);
      return await response.json();
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  function reportRfqFallback(operation, error) {
    console.warn(`E-PACK RFQ ${operation}: dùng localStorage mock do API không khả dụng.`, error);
    const now = Date.now();
    if (now - lastRfqApiFailureAt < 5000) return;
    lastRfqApiFailureAt = now;
    window.dispatchEvent(new CustomEvent('epack:integration-fallback', {
      detail: { module: 'rfq', operation, error }
    }));
  }

  function isFeatureEnabled(config, flag) {
    return config.BACKEND_TYPE === 'node'
      && config.FEATURE_FLAGS?.[flag] === true;
  }

  async function requestNode(path, { method = 'GET', body, authenticated = true } = {}) {
    const config = await getConfig();
    if (config.BACKEND_TYPE !== 'node' || !config.API_BASE_URL) {
      throw new Error('Node API chưa được cấu hình.');
    }
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    const headers = {};
    if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json';
    const token = authenticated ? window.EPackMockDb?.getAccessToken?.() : '';
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${config.API_BASE_URL.replace(/\/+$/, '')}${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: isFormData ? body : JSON.stringify(body) } : {})
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 401 && authenticated) {
      window.EPackMockDb?.clearSession?.();
    }
    if (!response.ok) throw new Error(result.error || `Node API trả về HTTP ${response.status}.`);
    return result;
  }

  async function getAdminProducts() {
    const result = await requestNode('/admin/products');
    if (!Array.isArray(result.products) || !Array.isArray(result.categories)) {
      throw new Error('Admin API trả về catalog sản phẩm không hợp lệ.');
    }
    return result;
  }

  async function getAdminCategories() {
    const result = await requestNode('/admin/categories');
    if (!Array.isArray(result.categories)) throw new Error('Admin API trả về danh mục không hợp lệ.');
    return result.categories;
  }

  async function getAdminVouchers() {
    const result = await requestNode('/admin/vouchers');
    if (!Array.isArray(result.vouchers)) throw new Error('Admin API trả về voucher không hợp lệ.');
    return result.vouchers;
  }

  async function saveAdminVoucher(id, voucher) {
    return requestNode(id ? `/admin/vouchers/${encodeURIComponent(id)}` : '/admin/vouchers', {
      method: id ? 'PUT' : 'POST', body: voucher
    });
  }

  async function deleteAdminVoucher(id) {
    return requestNode(`/admin/vouchers/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  async function saveAdminCategory(id, category) {
    return requestNode(id ? `/admin/categories/${encodeURIComponent(id)}` : '/admin/categories', {
      method: id ? 'PUT' : 'POST', body: category
    });
  }

  async function deleteAdminCategory(id) {
    return requestNode(`/admin/categories/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  async function createAdminProduct(product) {
    return requestNode('/admin/products', { method: 'POST', body: product });
  }

  async function updateAdminProduct(productId, product) {
    return requestNode(`/admin/products/${encodeURIComponent(productId)}`, {
      method: 'PUT',
      body: product
    });
  }

  async function deleteAdminProduct(productId) {
    return requestNode(`/admin/products/${encodeURIComponent(productId)}`, { method: 'DELETE' });
  }

  async function uploadAdminProductImage(file) {
    const formData = new FormData();
    formData.append('file', file, file.name);
    return requestNode('/uploads/product-image', { method: 'POST', body: formData });
  }

  async function deleteAdminProductImage(fileUrl) {
    return requestNode('/uploads/product-image', {
      method: 'DELETE',
      body: { fileUrl }
    });
  }

  function getLegacyProductImageFallback(imageUrl, categorySlug) {
    const categoryBySlug = {
      'hop-giay': 'box',
      'tui-giay': 'bag',
      'tube-giay': 'tube',
      'nhan-in': 'label'
    };
    const legacyCategory = String(imageUrl || '').match(/\/images\/variants\/(hg|tg|tb|ni)-/i)?.[1]?.toLowerCase();
    const category = categoryBySlug[categorySlug]
      || ({ hg: 'box', tg: 'bag', tb: 'tube', ni: 'label' }[legacyCategory])
      || 'box';
    return `img/packaging-${({ box: 'box', bag: 'bag', tube: 'tube', label: 'label' })[category]}.jpg`;
  }

  async function resolveAdminProductImageUrl(imageUrl, categorySlug) {
    const value = String(imageUrl || '');
    if (value.startsWith('/images/variants/') || value.startsWith('/images/categories/')) {
      return getLegacyProductImageFallback(value, categorySlug);
    }
    if (!value.startsWith('/uploads/')) return value;
    const config = await getConfig();
    if (config.BACKEND_TYPE !== 'node' || !config.API_BASE_URL) {
      throw new Error('Node API chưa được cấu hình để hiển thị ảnh đã tải lên.');
    }
    return new URL(value, config.API_BASE_URL).href;
  }

  async function syncCatalogProductsToStore() {
    if (!(await isApiFeatureEnabled('USE_REAL_PRICING_API'))) return false;
    const catalog = await getPricingCatalog({ force: true });
    const categoryMap = {
      'hop-giay': { key: 'box', name: 'Hộp giấy', image: 'img/packaging-box.jpg' },
      'tui-giay': { key: 'bag', name: 'Túi giấy', image: 'img/packaging-bag.jpg' },
      'tube-giay': { key: 'tube', name: 'Tube giấy', image: 'img/packaging-tube.jpg' },
      'nhan-in': { key: 'label', name: 'Nhãn in', image: 'img/packaging-label.jpg' }
    };
    const products = await Promise.all(catalog.variants.map(async variant => {
      const category = categoryMap[variant.categorySlug] || {
        key: variant.categorySlug,
        name: variant.categoryName,
        image: 'img/packaging-box.jpg'
      };
      const dimensions = Array.isArray(variant.dimensions)
        ? variant.dimensions.map(Number)
        : Object.values(variant.dimensions || {})
          .filter(value => Number.isFinite(Number(value)) && Number(value) > 0)
          .map(Number);
      const images = await Promise.all(variant.images.map(async image => ({
        ...image,
        imageUrl: await resolveAdminProductImageUrl(image.imageUrl, variant.categorySlug)
      })));
      const primary = images.find(image => image.isPrimary) || images[0];
      const price = Number(variant.basePrice);
      const gsm = Number(variant.material?.match(/\b(\d{2,4})\s*gsm\b/i)?.[1]) || 250;
      return {
        id: String(variant.id),
        backendVariantId: variant.id,
        name: variant.name,
        category: category.key,
        categoryName: category.name,
        style: variant.printSpec || variant.name,
        description: variant.printSpec || variant.name,
        image: primary?.imageUrl || category.image,
        images,
        price,
        originalPrice: price,
        discount: 0,
        rating: 4.8,
        reviews: 0,
        sold: 0,
        material: variant.material || '',
        minOrderQuantity: variant.minOrderQty,
        finish: variant.printSpec || '',
        gsm,
        dimensions,
        useCases: '',
        active: variant.isActive
      };
    }));
    window.EPackStore?.setBackendProducts(products);
    return true;
  }

  async function isApiFeatureEnabled(flag) {
    const config = await getConfig();
    return isFeatureEnabled(config, flag);
  }

  async function login(username, password) {
    if (await isApiFeatureEnabled('USE_REAL_AUTH_API')) {
      return requestNode('/auth/login', {
        method: 'POST',
        authenticated: false,
        body: { identifier: username, password }
      });
    }
    return { user: window.EPackBusinessRules.auth.authenticate(window.EPackMockDb, username, password), token: '' };
  }

  async function register(input) {
    if (await isApiFeatureEnabled('USE_REAL_AUTH_API')) {
      return requestNode('/auth/register', { method: 'POST', authenticated: false, body: input });
    }
    return { user: window.EPackMockDb.createUser(input), token: '' };
  }

  async function getAdminUsers() {
    const config = await getConfig();
    if (!isFeatureEnabled(config, 'USE_REAL_AUTH_API')) return window.EPackMockDb.getUsers();
    const result = await requestNode('/admin/users');
    return result.users;
  }

  async function getAdminSiteContent() {
    const result = await requestNode('/admin/site-content');
    if (!Array.isArray(result.contents)) throw new Error('Admin API trả về nội dung hệ thống không hợp lệ.');
    return result.contents;
  }

  async function updateAdminSiteContent(key, content) {
    const result = await requestNode(`/admin/site-content/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: { content }
    });
    if (!result.content || result.content.key !== key) {
      throw new Error('Admin API không xác nhận nội dung đã lưu.');
    }
    return result.content;
  }

  async function uploadAdminPrivacyPolicy(file) {
    const formData = new FormData();
    formData.append('file', file, file.name);
    const result = await requestNode('/admin/site-content/privacy-policy/document', {
      method: 'POST', body: formData
    });
    if (result.content?.key !== 'privacy-policy' || !Array.isArray(result.warnings)) {
      throw new Error('Admin API không xác nhận tài liệu chính sách đã lưu.');
    }
    return result;
  }

  async function getMerchantPaymentProfile() {
    if (!(await isApiFeatureEnabled('USE_REAL_PAYMENT_API'))) {
      return window.EPackMockDb.getMerchantPaymentProfile();
    }
    const result = await requestNode('/payments/profile', { authenticated: false });
    if (!result.profile || typeof result.profile !== 'object') {
      throw new Error('Payment API trả về hồ sơ E-PACK không hợp lệ.');
    }
    return result.profile;
  }

  async function getAdminMerchantPaymentProfile() {
    if (!(await isApiFeatureEnabled('USE_REAL_PAYMENT_API'))) {
      return window.EPackMockDb.getMerchantPaymentProfile();
    }
    const result = await requestNode('/admin/payment-profile');
    if (!result.profile || typeof result.profile !== 'object') {
      throw new Error('Admin API trả về hồ sơ E-PACK không hợp lệ.');
    }
    return result.profile;
  }

  async function saveAdminMerchantPaymentProfile(profile) {
    if (!(await isApiFeatureEnabled('USE_REAL_PAYMENT_API'))) {
      return window.EPackMockDb.saveMerchantPaymentProfile(profile);
    }
    const result = await requestNode('/admin/payment-profile', { method: 'PUT', body: profile });
    if (!result.profile || typeof result.profile !== 'object') {
      throw new Error('Admin API trả về hồ sơ E-PACK không hợp lệ.');
    }
    return result.profile;
  }

  async function getPublicSiteContent(key) {
    const config = await getConfig();
    if (config.BACKEND_TYPE !== 'node' || !config.API_BASE_URL) {
      throw new Error('Node API chưa được cấu hình để đọc nội dung pháp lý.');
    }
    const response = await fetch(
      `${config.API_BASE_URL.replace(/\/+$/, '')}/content/${encodeURIComponent(key)}`
    );
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Content API trả về HTTP ${response.status}.`);
    if (!result.content || typeof result.content.content !== 'string') {
      throw new Error('Content API trả về nội dung không hợp lệ.');
    }
    return result.content;
  }

  async function resetAdminUserPassword(userId) {
    if (await isApiFeatureEnabled('USE_REAL_AUTH_API')) {
      return requestNode(`/admin/users/${encodeURIComponent(userId)}/reset-password`, { method: 'PUT' });
    }
    return window.EPackBusinessRules.auth.resetPassword(window.EPackMockDb, userId);
  }

  async function deactivateAdminUser(userId) {
    if (await isApiFeatureEnabled('USE_REAL_AUTH_API')) {
      return requestNode(`/admin/users/${encodeURIComponent(userId)}/deactivate`, { method: 'PATCH' });
    }
    return window.EPackBusinessRules.auth.deactivateUser(window.EPackMockDb, userId);
  }

  async function getPricingCatalog({ force = false } = {}) {
    if (!force && !(await isApiFeatureEnabled('USE_REAL_PRICING_API'))) return null;
    if (!pricingCatalogPromise) {
      pricingCatalogPromise = requestNode('/pricing/catalog', { authenticated: false })
        .catch(error => {
          pricingCatalogPromise = null;
          throw error;
        });
    }
    return pricingCatalogPromise;
  }

  async function calculateRemotePrice(payload) {
    if (!(await isApiFeatureEnabled('USE_REAL_PRICING_API'))) return null;
    const result = await requestNode('/pricing/calculate', {
      method: 'POST',
      authenticated: false,
      body: payload
    });
    return {
      unit: result.unitPrice,
      total: result.subtotal,
      whiteLabelFee: result.whiteLabelFee,
      logoRemovalFee: result.whiteLabelFee,
      totalWithLogoRemovalFee: result.total,
      source: 'node'
    };
  }

  async function calculateProductPrice(item, product) {
    const catalog = await getPricingCatalog();
    if (!catalog) return null;
    const categorySlugs = { box: 'hop-giay', bag: 'tui-giay', tube: 'tube-giay', label: 'nhan-in' };
    const requestedVariantId = Number(product.backendVariantId || product.id);
    const variant = catalog.variants.find(candidate => candidate.id === requestedVariantId)
      || catalog.variants.find(candidate => candidate.categorySlug === categorySlugs[product.category]);
    if (!variant) throw new Error('Không tìm thấy biến thể Backend tương ứng với danh mục sản phẩm.');
    const config = item.config || {};
    return calculateRemotePrice({
      variantId: variant.id,
      quantity: item.quantity,
      dimensions: config.dimensions || product.dimensions,
      material: config.material || product.material,
      finish: config.finish || product.finish,
      hideEpackMark: config.hideEpackMark === true || config.removeEpackLogo === true
    });
  }

  async function getActiveVouchers({ limit, random = false } = {}) {
    if (!(await isApiFeatureEnabled('USE_REAL_VOUCHER_API'))) return null;
    const query = new URLSearchParams();
    if (Number.isInteger(limit)) query.set('limit', String(limit));
    if (random) query.set('random', 'true');
    const suffix = query.size ? `?${query}` : '';
    const result = await requestNode(`/vouchers/active${suffix}`, { authenticated: false });
    return result.vouchers;
  }

  async function validateVoucher(code, orderContext = {}) {
    if (!(await isApiFeatureEnabled('USE_REAL_VOUCHER_API'))) return null;
    const catalog = await getPricingCatalog({ force: true });
    const categorySlugs = { box: 'hop-giay', bag: 'tui-giay', tube: 'tube-giay', label: 'nhan-in' };
    const items = (orderContext.items || []).map(item => {
      const product = window.EPackStore?.getProduct(item.productId);
      if (!product) throw new Error('Không tìm thấy sản phẩm trong giỏ để xác minh voucher.');
      const requestedVariantId = Number(product.backendVariantId || product.id);
      const variant = catalog?.variants.find(candidate => candidate.id === requestedVariantId)
        || catalog?.variants.find(candidate => candidate.categorySlug === categorySlugs[product.category]);
      if (!variant) throw new Error('Không tìm thấy biến thể Backend tương ứng để xác minh voucher.');
      const config = item.config || {};
      return {
        variantId: variant.id,
        quantity: item.quantity,
        dimensions: config.dimensions || product.dimensions,
        material: config.material || product.material,
        finish: config.finish || product.finish,
        hideEpackMark: config.hideEpackMark === true || config.removeEpackLogo === true
      };
    });
    return requestNode('/vouchers/validate', {
      method: 'POST',
      body: {
        code,
        items,
        appliedVoucherCodes: orderContext.appliedVoucherCodes,
        appliedVoucherCode: orderContext.appliedVoucherCode,
        factoryPromoApplied: orderContext.factoryPromoApplied,
        factoryPromoCode: orderContext.factoryPromoCode
      }
    });
  }

  function cacheRemoteRfqs(rfqs) {
    const data = readData();
    let changed = false;
    rfqs.forEach(rfq => {
      if (!rfq || typeof rfq.id !== 'string' || data.rfqs.some(item => item.id === rfq.id)) return;
      data.rfqs.unshift({ ...rfq, bids: Array.isArray(rfq.bids) ? rfq.bids : [] });
      changed = true;
    });
    if (changed) writeData(data);
    return rfqs;
  }

  function isRfqRecord(rfq) {
    return Boolean(
      rfq &&
      typeof rfq.id === 'string' &&
      typeof rfq.buyerName === 'string' &&
      typeof rfq.productName === 'string' &&
      typeof rfq.status === 'string' &&
      rfq.dimensions &&
      typeof rfq.dimensions === 'object'
    );
  }

  // ============================================================================
  // [FEATURE: CHỨC NĂNG YÊU CẦU BÁO GIÁ (RFQ) & LỌC XƯỞNG PHÙ HỢP]
  // [TECH-SPEC: Adapter đọc/ghi /api/rfqs khi flag bật; lỗi API được báo rõ, không chuyển sang dữ liệu local.]
  // [FILES-SYNC: frontend/js/apiService.js, frontend/js/businessRules/rfqOrderRules.js, frontend/js/businessRules/matchingRules.js, backend/src/routes/rfqs.js (đích)]
  // ============================================================================
  async function getRemoteRfqs() {
    const config = await getConfig();
    if (!isFeatureEnabled(config, 'USE_REAL_RFQ_API')) return null;
    const result = await requestNode('/rfqs');
    if (!Array.isArray(result.rfqs) || !result.rfqs.every(isRfqRecord)) {
      throw new Error('Backend RFQ API trả về danh sách không hợp lệ.');
    }
    return cacheRemoteRfqs(result.rfqs);
  }

  const categorySlugs = { box: 'hop-giay', bag: 'tui-giay', tube: 'tube-giay', label: 'nhan-in' };

  async function resolveVariant(productId, productCategory) {
    const catalog = await getPricingCatalog({ force: true });
    const product = window.EPackStore?.getProduct(productId);
    const category = productCategory || product?.category;
    const slug = categorySlugs[category] || category;
    const requestedId = Number(productId);
    const variants = catalog?.variants || [];
    return variants.find(variant => Number.isSafeInteger(requestedId) && variant.id === requestedId)
      || variants.find(variant => variant.categorySlug === slug)
      || null;
  }

  function toFrontendDesign(design) {
    const config = design.config || {};
    const categoryProduct = window.EPackStore?.getProducts?.().find(product =>
      categorySlugs[product.category] === design.categorySlug
    );
    return {
      ...design,
      productId: config.sourceProductId || categoryProduct?.id || String(design.productId || design.variantId),
      userId: String(design.userId),
      logoPlacement: config.logoPlacement || design.logoPlacement || 'FRONT',
      hideEpackMark: config.hideEpackMark === true || design.hideEpackMark === true,
      logoThumbnailUrl: config.logoThumbnailUrl || design.logoThumbnailUrl || '',
      artworkThumbnailUrl: config.artworkThumbnailUrl || design.artworkThumbnailUrl || design.previewImageUrl || ''
    };
  }

  function toFrontendOrder(order) {
    return {
      ...order,
      status: order.status === 'SHIPPING' ? 'Shipping'
        : order.status === 'COMPLETED' ? 'Completed'
          : order.status
    };
  }

  function readData() {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === null) {
        writeData(seedData);
        return seedData;
      }
      const data = JSON.parse(saved);
      if (!data || !Array.isArray(data.rfqs) || !Array.isArray(data.orders)) {
        throw new Error('Dữ liệu RFQ/đơn hàng không đúng định dạng.');
      }
      return data;
    } catch (error) {
      console.error('E-PACK: Không thể đọc dữ liệu nghiệp vụ.', error);
      window.dispatchEvent(new CustomEvent('epack:storage-error', { detail: { key: 'workflow', error } }));
      return { rfqs: [], orders: [] };
    }
  }

  function writeData(data) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      window.dispatchEvent(new CustomEvent('epack:store-change', { detail: { key: 'workflow', value: data } }));
      return true;
    } catch (error) {
      console.error('E-PACK: Không thể lưu dữ liệu nghiệp vụ.', error);
      window.dispatchEvent(new CustomEvent('epack:storage-error', { detail: { key: 'workflow', error } }));
      throw error;
    }
  }

  function makeId(prefix) {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function currentBuyer() {
    const user = window.EPackMockDb.getSession();
    window.EPackBusinessRules.auth.requireRole(user, ['Customer']);
    return user;
  }

  // ============================================================================
  // [FEATURE: CHỨC NĂNG DASHBOARD XƯỞNG ĐỐI TÁC]
  // [TECH-SPEC: Lấy/cập nhật hồ sơ theo workshop đã xác thực; không nhận workshop ownership từ client.]
  // [FILES-SYNC: frontend/supplier-dashboard.html, frontend/js/dashboard.js, frontend/js/mockDb.js, backend/src/routes/workshops.js (đích)]
  // ============================================================================
  function getSupplierProfile(user = window.EPackMockDb.getSession()) {
    window.EPackBusinessRules.auth.requireRole(user, ['Supplier']);
    const workshopId = String(user.businessInfo?.workshopId || user.id);
    return {
      ...seedData.supplierProfile,
      ...window.EPackMockDb.getWorkshopProfile(workshopId),
      name: user.fullName,
      userId: user.id,
      workshopId
    };
  }

  function currentSupplier() {
    const user = window.EPackMockDb.getSession();
    const profile = getSupplierProfile(user);
    return {
      id: profile.workshopId,
      userId: user.id,
      workshopId: profile.workshopId,
      name: user.fullName,
      supportedCategories: String(profile.strengths || user.businessInfo?.strengths || '')
        .split(/[,;|]/).map(category => category.trim()).filter(Boolean),
      monthlyCapacity: Number(profile.monthlyCapacity || user.businessInfo?.monthlyCapacity) || 0,
      monthlyUsed: Number(profile.monthlyUsed) || 0,
      minimumOrderQuantity: Number(profile.minimumOrderQuantity) || 0,
      isVerified: user.businessInfo?.isVerified === true,
      region: profile.region || user.businessInfo?.region || '',
      machines: profile.machines || '',
      shortDescription: profile.shortDescription || user.businessInfo?.shortDescription || '',
      portfolioFileName: profile.portfolioFileName || user.businessInfo?.portfolioFileName || '',
      portfolioFileUrl: profile.portfolioFileUrl || user.businessInfo?.portfolioFileUrl || '',
      portfolioUpdatedAt: profile.portfolioUpdatedAt || user.businessInfo?.portfolioUpdatedAt || ''
    };
  }

  async function getRfqsByBuyer() {
    const remoteRfqs = await getRemoteRfqs();
    const rfqs = remoteRfqs || readData().rfqs;
    const buyer = currentBuyer();
    return rfqs.filter(rfq => String(rfq.userId) === String(buyer.id));
  }

  async function getOpenRfqsForSupplier() {
    const remoteRfqs = await getRemoteRfqs();
    const rfqs = remoteRfqs || readData().rfqs;
    const supplier = currentSupplier();
    return rfqs.filter(rfq =>
      ['Pending', 'Quoted'].includes(rfq.status) &&
      !(rfq.bids || []).some(bid => (bid.workshopId || bid.supplierId) === supplier.workshopId) &&
      window.EPackBusinessRules.matching.findMatchingWorkshops(rfq, [supplier]).length > 0
    );
  }

  function createLocalRfq(rfqData) {
    const data = readData();
    const buyer = currentBuyer();
    const rfq = rules.createRfq(rfqData, buyer.fullName, makeId, buyer.id);
    data.rfqs.unshift(rfq);
    writeData(data);
    return rfq;
  }

  function createLocalRfqs(rfqInputs) {
    const data = readData();
    const buyer = currentBuyer();
    const rfqs = rfqInputs.map(input => rules.createRfq(input, buyer.fullName, makeId, buyer.id));
    data.rfqs.unshift(...rfqs);
    writeData(data);
    return rfqs;
  }

  async function createRfq(rfqData) {
    rules.validateRfq(rfqData);
    const config = await getConfig();
    if (isFeatureEnabled(config, 'USE_REAL_RFQ_API')) {
      const variant = await resolveVariant(rfqData.productId, rfqData.productCategory || rfqData.category);
      if (!variant) throw new Error('Không tìm thấy biến thể sản phẩm Backend tương ứng để tạo RFQ.');
      const result = await requestNode('/rfqs', {
        method: 'POST',
        body: {
          ...rfqData,
          variantId: variant.id,
          savedDesignId: rfqData.savedDesignId || null,
          quantity: Number(rfqData.quantity),
          hideEpackMark: rfqData.hideEpackMark === true || rfqData.removeEpackLogo === true,
          dimensions: rfqData.dimensions
        }
      });
      if (!isRfqRecord(result)) throw new Error('Backend RFQ API trả về yêu cầu không hợp lệ.');
      cacheRemoteRfqs([result]);
      return result;
    }
    return createLocalRfq(rfqData);
  }

  async function saveDesign(design) {
    if (!(await isApiFeatureEnabled('USE_REAL_RFQ_API'))) return null;
    const variant = await resolveVariant(design.productId, design.productCategory);
    if (!variant) throw new Error('Không tìm thấy biến thể Backend tương ứng để lưu thiết kế.');
    const result = await requestNode('/rfqs/designs', {
      method: 'POST',
      body: {
        variantId: variant.id,
        name: design.name,
        artworkFileUrl: design.artworkFileUrl || '',
        previewImageUrl: design.previewImageUrl || design.artworkThumbnailUrl || '',
        hideEpackMark: design.hideEpackMark === true,
        config: {
          ...(design.config || {}),
          sourceProductId: design.productId,
          logoPlacement: design.logoPlacement || design.config?.logoPlacement || 'FRONT',
          hideEpackMark: design.hideEpackMark === true,
          logoUrl: design.config?.logoUrl || '',
          logoFileName: design.config?.logoFileName || '',
          artworkFileName: design.config?.artworkFileName || '',
          artworkThumbnailUrl: design.artworkThumbnailUrl || ''
        }
      }
    });
    const mapped = toFrontendDesign(result);
    window.EPackMockDb?.saveSavedDesign?.(mapped);
    return mapped;
  }

  async function getSavedDesigns() {
    if (!(await isApiFeatureEnabled('USE_REAL_RFQ_API'))) return window.EPackStore?.getDesigns?.() || [];
    const result = await requestNode('/rfqs/designs');
    if (!Array.isArray(result.designs)) throw new Error('Backend trả về danh sách thiết kế không hợp lệ.');
    const designs = result.designs.map(toFrontendDesign);
    designs.forEach(design => window.EPackMockDb?.saveSavedDesign?.(design));
    return designs;
  }

  async function createRfqs(rfqInputs) {
    if (!Array.isArray(rfqInputs) || rfqInputs.length === 0) throw new Error('Giỏ hàng không có dòng sản phẩm để tạo RFQ.');
    rfqInputs.forEach(rules.validateRfq);
    const config = await getConfig();
    if (isFeatureEnabled(config, 'USE_REAL_RFQ_API')) {
      const created = [];
      for (const input of rfqInputs) created.push(await createRfq(input));
      return created;
    }
    return createLocalRfqs(rfqInputs);
  }

  async function submitBid(rfqId, bidData) {
    if (await isApiFeatureEnabled('USE_REAL_RFQ_API')) {
      const result = await requestNode(`/rfqs/${encodeURIComponent(rfqId)}/quotes`, {
        method: 'POST',
        body: {
          unitPrice: Number(bidData.unitPrice),
          leadTimeDays: Number(bidData.leadTimeDays),
          notes: bidData.notes || ''
        }
      });
      return result;
    }
    const data = readData();
    const rfq = data.rfqs.find(item => item.id === rfqId);
    const supplier = currentSupplier();
    const bid = rules.createBid(rfq,bidData,supplier,makeId);
    rfq.bids.push(bid);
    rfq.status = 'Quoted';
    writeData(data);
    return bid;
  }

  async function acceptBid(rfqId, bidId) {
    if (await isApiFeatureEnabled('USE_REAL_RFQ_API')) {
      const order = await requestNode(`/rfqs/${encodeURIComponent(rfqId)}/accept-quote`, {
        method: 'POST',
        body: { quoteId: bidId }
      });
      const mapped = toFrontendOrder(order);
      remoteOrderCache = [mapped, ...remoteOrderCache.filter(item => item.id !== mapped.id)];
      return mapped;
    }
    const buyer = currentBuyer();
    const data = readData();
    const rfq = data.rfqs.find(item => item.id === rfqId);
    if (!rfq || rfq.userId !== buyer.id) throw new Error('Bạn không có quyền chốt báo giá cho yêu cầu này.');
    if (rfq.status !== 'Quoted') throw new Error('Chỉ RFQ đang có báo giá mới được chốt xưởng.');
    const bid = rfq && rfq.bids.find(item => item.id === bidId);
    const order = rules.createOrder(rfq, bid, buyer.id);
    rfq.status = 'Accepted';
    rfq.acceptedBidId = bid.id;
    data.orders.unshift(order);
    writeData(data);
    return order;
  }

  // ============================================================================
  // [FEATURE: CHỨC NĂNG DASHBOARD KHÁCH HÀNG]
  // [TECH-SPEC: Lọc RFQ/order theo customer đã đăng nhập; dashboard chỉ hiển thị và không là nguồn trạng thái có thẩm quyền.]
  // [FILES-SYNC: frontend/buyer-dashboard.html, frontend/js/dashboard.js, frontend/js/apiService.js, backend/src/routes/orders.js (đích)]
  // ============================================================================
  async function getOrders(role) {
    if (await isApiFeatureEnabled('USE_REAL_RFQ_API')) {
      const result = await requestNode('/orders');
      if (!Array.isArray(result.orders)) throw new Error('Backend trả về danh sách đơn hàng không hợp lệ.');
      remoteOrderCache = result.orders.map(toFrontendOrder);
      lastOrderSummary = result.summary || null;
      return remoteOrderCache;
    }
    const orders = readData().orders;
    const user = window.EPackMockDb.getSession();
    if (role === 'supplier') {
      const supplier = currentSupplier();
      return orders.filter(order => order.workshopId === supplier.workshopId);
    }
    if (role === 'admin') {
      window.EPackBusinessRules.auth.requireRole(user, ['Admin']);
      return [...orders, ...(window.EPackStore?.getOrders() || [])];
    }
    const buyer = currentBuyer();
    const addPendingPayment = order => ({
      ...order,
      pendingPayment: window.EPackMockDb.getPendingPaymentForOrder?.(order.id) || null
    });
    return [
      ...orders.filter(order => order.userId === buyer.id).map(addPendingPayment),
      ...(window.EPackStore?.getOrders() || []).filter(order => order.userId === buyer.id).map(addPendingPayment)
    ];
  }

  async function getAdminProductionOrders() {
    if (!(await isApiFeatureEnabled('USE_REAL_RFQ_API'))) return null;
    const orders = await getOrders('admin');
    return orders.filter(order =>
      ['FILE_REVIEW', 'IN_PRODUCTION', 'Shipping', 'Completed'].includes(order.status)
    );
  }

  function getOrderById(orderId) {
    const user = window.EPackMockDb.getSession();
    if (!user) return null;
    const order = remoteOrderCache.find(item => String(item.id) === String(orderId))
      || readData().orders.find(item => String(item.id) === String(orderId))
      || null;
    if (!order) return null;
    if (user.role === 'Admin') return order;
    if (user.role === 'Customer' && String(order.userId) === String(user.id)) return order;
    if (user.role === 'Supplier' && order.workshopId === String(user.businessInfo?.workshopId || user.id)) return order;
    return null;
  }

  async function createGatewayPayment(input) {
    return requestNode('/payments/create', { method: 'POST', body: input });
  }

  async function resumePendingPayment(transactionRef) {
    return requestNode('/payments/resume', {
      method: 'POST',
      body: { transactionRef }
    });
  }

  async function confirmDemoPayment(transactionRef, success) {
    const result = await requestNode('/payments/demo-confirm', {
      method: 'POST',
      body: { transactionRef, success: success === true }
    });
    if (result.order) {
      const mapped = toFrontendOrder(result.order);
      remoteOrderCache = remoteOrderCache.map(item => item.id === mapped.id ? mapped : item);
      result.order = mapped;
    }
    return result;
  }

  async function verifyPayment(callbackParams) {
    const result = await requestNode('/payments/verify', {
      method: 'POST',
      body: callbackParams
    });
    if (result.order) {
      const mapped = toFrontendOrder(result.order);
      remoteOrderCache = [mapped, ...remoteOrderCache.filter(item => item.id !== mapped.id)];
      result.order = mapped;
    }
    return result;
  }

  function updateOrderPaymentStatus(orderId, paymentStatus, isSuccess, paymentAmount, voucherUsageApplied) {
    const data = readData();
    const order = data.orders.find(item => item.id === orderId);
    if (!order || !getOrderById(orderId)) return false;
    order.paymentStatus = paymentStatus;
    if (isSuccess) {
      order.status = 'FILE_REVIEW';
      order.preflightStatus = 'pending';
      order.voucherUsageApplied = Boolean(voucherUsageApplied || !order.voucherCode);
      if (paymentStatus === 'deposited') order.depositAmount = Number(paymentAmount) || order.depositAmount;
    }
    writeData(data);
    return true;
  }

  async function createCatalogOrder(input) {
    if (await isApiFeatureEnabled('USE_REAL_RFQ_API')) {
      const catalog = await getPricingCatalog({ force: true });
      const items = await Promise.all(input.items.map(async item => {
        const product = window.EPackStore?.getProduct(item.productId);
        const variant = await resolveVariant(item.productId, product?.category);
        if (!variant) throw new Error('Không tìm thấy biến thể Backend tương ứng để tạo đơn hàng.');
        return {
          variantId: variant.id,
          quantity: item.quantity,
          savedDesignId: item.savedDesignId || item.config?.savedDesignId || null,
          config: {
            ...(item.config || {}),
            dimensions: item.config?.dimensions || product?.dimensions,
            material: item.config?.material || product?.material,
            finish: item.config?.finish || product?.finish,
            hideEpackMark: item.config?.hideEpackMark === true || item.config?.removeEpackLogo === true
          }
        };
      }));
      if (!catalog) throw new Error('Không thể tải catalog để tạo đơn hàng.');
      const order = await requestNode('/orders/from-catalog', {
        method: 'POST',
        body: {
          items,
          voucherCode: input.voucherCode || '',
          notes: input.notes || '',
          shippingAddressId: input.shippingAddressId || null
        }
      });
      const mappedOrder = toFrontendOrder(order);
      remoteOrderCache = [mappedOrder, ...remoteOrderCache.filter(item => item.id !== mappedOrder.id)];
      return mappedOrder;
    }
    return null;
  }

  async function updateOrderStatus(orderId, newStatus) {
    if (await isApiFeatureEnabled('USE_REAL_RFQ_API')) {
      const status = newStatus === 'Shipping' ? 'SHIPPING'
        : newStatus === 'Completed' ? 'COMPLETED'
          : String(newStatus).toUpperCase();
      const updated = await requestNode(`/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        body: { status }
      });
      const mapped = toFrontendOrder(updated);
      remoteOrderCache = remoteOrderCache.map(order => order.id === mapped.id ? mapped : order);
      return mapped;
    }
    const supplier = currentSupplier();
    const data = readData();
    const order = data.orders.find(item => item.id === orderId);
    if (!order || order.workshopId !== supplier.workshopId) throw new Error('Bạn không có quyền cập nhật đơn hàng này.');
    order.status = rules.nextOrderStatus(order.status,newStatus);
    writeData(data);
    return order;
  }

  async function cancelOrder(orderId) {
    if (await isApiFeatureEnabled('USE_REAL_RFQ_API')) {
      const updated = await requestNode(`/orders/${encodeURIComponent(orderId)}/cancel`, {
        method: 'PATCH',
        body: {}
      });
      const mapped = toFrontendOrder(updated);
      remoteOrderCache = remoteOrderCache.map(order => order.id === mapped.id ? mapped : order);
      return mapped;
    }

    const user = currentBuyer();
    const data = readData();
    let order = data.orders.find(item => String(item.id) === String(orderId));
    let isWorkflowOrder = Boolean(order);
    const storeOrders = isWorkflowOrder ? null : window.EPackStore?.getOrders() || [];
    if (!order) order = storeOrders.find(item => String(item.id) === String(orderId));
    if (!order || String(order.userId) !== String(user.id)) {
      throw new Error('Không tìm thấy đơn hàng thuộc tài khoản của bạn.');
    }
    if (!['Accepted', 'AwaitingPayment'].includes(order.status)
      || ['paid', 'deposited'].includes(String(order.paymentStatus || '').toLowerCase())) {
      throw new Error('Chỉ có thể hủy đơn hàng chưa thanh toán.');
    }
    if (window.EPackMockDb.hasPendingPaymentForOrder?.(order.id)) {
      throw new Error('Đơn hàng đang có giao dịch thanh toán cần xử lý. Hãy hủy giao dịch tại VNPay trước khi hủy đơn.');
    }

    order.status = 'Cancelled';
    if (isWorkflowOrder) writeData(data);
    else window.EPackStore.saveOrders(storeOrders);
    return order;
  }

  async function confirmAdminOrderReview(orderId, productType) {
    const updated = await requestNode(`/orders/${encodeURIComponent(orderId)}/admin-review`, {
      method: 'PATCH',
      body: { productType }
    });
    const mapped = toFrontendOrder(updated);
    remoteOrderCache = remoteOrderCache.map(order => order.id === mapped.id ? mapped : order);
    return mapped;
  }

  async function uploadOrderArtwork(orderId, itemId, file) {
    const formData = new FormData();
    formData.append('file', file, file.name);
    const result = await requestNode(
      `/orders/${encodeURIComponent(orderId)}/items/${encodeURIComponent(itemId)}/artwork`,
      { method: 'POST', body: formData }
    );
    if (!result.order || !Array.isArray(result.order.items)) {
      throw new Error('Backend trả về dữ liệu đơn hàng sau upload không hợp lệ.');
    }
    const mapped = toFrontendOrder(result.order);
    remoteOrderCache = remoteOrderCache.map(order => order.id === mapped.id ? mapped : order);
    return mapped;
  }

  async function approveOrderArtwork(orderId, fileInfo) {
    if (await isApiFeatureEnabled('USE_REAL_RFQ_API')) {
      const order = remoteOrderCache.find(item => String(item.id) === String(orderId));
      if (!order) throw new Error('Không tìm thấy đơn hàng Backend cần duyệt.');
      const requiresArtwork = order.items?.some(item => item.requiresArtwork) === true;
      const preflight = requiresArtwork
        ? rules.runMockPreflightCheck(fileInfo)
        : { status: 'PASSED', notes: 'Sản phẩm mua sẵn không yêu cầu artwork.' };
      const result = ['PASSED', 'ERROR_RGB', 'ERROR_BLEED'].includes(preflight.status)
        ? preflight.status
        : 'ERROR_BLEED';
      const updated = await requestNode(`/orders/${encodeURIComponent(orderId)}/preflight`, {
        method: 'PATCH',
        body: { result, notes: preflight.notes || '' }
      });
      const mapped = toFrontendOrder(updated);
      remoteOrderCache = remoteOrderCache.map(order => order.id === mapped.id ? mapped : order);
      if (result !== 'PASSED') throw new Error(preflight.notes || 'File in chưa đạt kiểm tra preflight.');
      return mapped;
    }
    const user = window.EPackMockDb.getSession();
    window.EPackBusinessRules.auth.requireRole(user, ['Supplier', 'Admin']);
    const data = readData();
    const order = data.orders.find(item => item.id === orderId);
    if (!order) {
      if (user.role === 'Admin' && window.EPackStore?.getOrderById(orderId)) {
        return window.EPackStore.approveOrderArtwork(orderId, fileInfo);
      }
      throw new Error('Không tìm thấy đơn hàng.');
    }
    if (user.role === 'Supplier' && order.workshopId !== String(user.businessInfo?.workshopId || user.id)) {
      throw new Error('Bạn không có quyền duyệt file cho đơn hàng của xưởng khác.');
    }
    if (order.status !== 'FILE_REVIEW') throw new Error('Chỉ đơn đang chờ duyệt file mới được kiểm tra.');
    const preflight = rules.runMockPreflightCheck(fileInfo);
    if (preflight.status !== 'PASSED') {
      throw new Error(preflight.notes || 'File in chưa đạt kiểm tra preflight.');
    }
    order.preflightStatus = preflight.status;
    order.status = 'IN_PRODUCTION';
    writeData(data);
    return order;
  }

  function saveSupplierProfile(profile) {
    const supplier = currentSupplier();
    const shortDescription = String(profile.shortDescription || '').trim();
    if (shortDescription.length > 500) throw new Error('Mô tả ngắn không được vượt quá 500 ký tự.');
    const portfolioFileUrl = String(profile.portfolioFileUrl || '').trim();
    if (portfolioFileUrl && !/^(https?:\/\/|blob:|mock-asset:)/i.test(portfolioFileUrl)) {
      throw new Error('Đường dẫn hồ sơ năng lực không hợp lệ.');
    }
    const savedProfile = {
      ...supplier,
      name: String(profile.name || '').trim(),
      monthlyCapacity: Number(profile.monthlyCapacity) || 0,
      strengths: String(profile.strengths || '').trim(),
      machines: String(profile.machines || '').trim(),
      notes: String(profile.notes || '').trim(),
      shortDescription,
      portfolioFileUrl,
      portfolioFileName: String(profile.portfolioFileName || '').trim(),
      portfolioUpdatedAt: String(profile.portfolioUpdatedAt || '').trim()
    };
    return window.EPackMockDb.saveWorkshopProfile(supplier.workshopId, savedProfile);
  }

  async function getSupplierPaymentInfo() {
    if (await isApiFeatureEnabled('USE_REAL_RFQ_API')) {
      return requestNode('/workshops/me/payment');
    }
    const user = window.EPackMockDb.getSession();
    window.EPackBusinessRules.auth.requireRole(user, ['Supplier']);
    return window.EPackMockDb.getWorkshopPaymentInfo(user.businessInfo?.workshopId || user.id);
  }

  async function saveSupplierPaymentInfo(paymentInfo) {
    if (await isApiFeatureEnabled('USE_REAL_RFQ_API')) {
      return requestNode('/workshops/me/payment', { method: 'PUT', body: paymentInfo });
    }
    const user = window.EPackMockDb.getSession();
    window.EPackBusinessRules.auth.requireRole(user, ['Supplier']);
    return window.EPackMockDb.saveWorkshopPaymentInfo(
      user.businessInfo?.workshopId || user.id,
      paymentInfo
    );
  }

  async function getSupplierProducts() {
    if (await isApiFeatureEnabled('USE_REAL_RFQ_API')) {
      return requestNode('/workshops/me/products');
    }
    const user = window.EPackMockDb.getSession();
    window.EPackBusinessRules.auth.requireRole(user, ['Supplier']);
    return window.EPackMockDb.getSupplierProducts(user.businessInfo?.workshopId || user.id);
  }

  async function createSupplierProduct(product) {
    if (await isApiFeatureEnabled('USE_REAL_RFQ_API')) {
      return requestNode('/workshops/me/products', { method: 'POST', body: product });
    }
    const user = window.EPackMockDb.getSession();
    window.EPackBusinessRules.auth.requireRole(user, ['Supplier']);
    return { product: window.EPackMockDb.createSupplierProduct(
      user.businessInfo?.workshopId || user.id,
      product
    ) };
  }

  async function updateSupplierProduct(productId, product) {
    if (await isApiFeatureEnabled('USE_REAL_RFQ_API')) {
      return requestNode(`/workshops/me/products/${encodeURIComponent(productId)}`, {
        method: 'PUT',
        body: product
      });
    }
    const user = window.EPackMockDb.getSession();
    window.EPackBusinessRules.auth.requireRole(user, ['Supplier']);
    return { product: window.EPackMockDb.updateSupplierProduct(
      user.businessInfo?.workshopId || user.id,
      productId,
      product
    ) };
  }

  // ============================================================================
  // [FEATURE: CHỨC NĂNG TRỢ LÝ AI HYBRID CHATBOT]
  // [TECH-SPEC: POST message/history tới /api/chat, yêu cầu reply hợp lệ; API key chỉ thuộc Node server.]
  // [FILES-SYNC: frontend/js/chatService.js, frontend/js/apiService.js, backend/src/routes/chat.js (đích)]
  // ============================================================================
  async function sendChatMessage(message, history, apiUrl, signal, includeOrderStatus = false) {
    if (!apiUrl) throw new Error('API_BASE_URL chưa được cấu hình.');
    const token = window.EPackMockDb?.getAccessToken?.();
    if (!token) throw new Error('Vui lòng đăng nhập để sử dụng tư vấn AI.');
    const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ message, history, includeOrderStatus }),
      signal
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 401) window.EPackMockDb?.clearSession?.();
    if (!response.ok) throw new Error(result.error || `Node chat API trả về HTTP ${response.status}.`);
    if (typeof result.reply !== 'string' || !result.reply.trim()) throw new Error('Node chat API trả về reply không hợp lệ.');
    return {
      reply: result.reply,
      actions: Array.isArray(result.actions) ? result.actions : [],
      quota: result.quota,
      model: result.model,
      consentRequired: result.consentRequired === true,
      quotaExhausted: result.quotaExhausted === true
    };
  }

  window.EPackApiService = {
    login,
    register,
    isApiFeatureEnabled,
    getAdminProducts,
    getAdminCategories,
    getAdminVouchers,
    saveAdminVoucher,
    deleteAdminVoucher,
    saveAdminCategory,
    deleteAdminCategory,
    createAdminProduct,
    updateAdminProduct,
    deleteAdminProduct,
    getAdminSiteContent,
    uploadAdminPrivacyPolicy,
    updateAdminSiteContent,
    getMerchantPaymentProfile,
    getAdminMerchantPaymentProfile,
    saveAdminMerchantPaymentProfile,
    getPublicSiteContent,
    uploadAdminProductImage,
    deleteAdminProductImage,
    resolveAdminProductImageUrl,
    syncCatalogProductsToStore,
    getAdminUsers,
    resetAdminUserPassword,
    deactivateAdminUser,
    getPricingCatalog,
    calculateRemotePrice,
    calculateProductPrice,
    getActiveVouchers,
    validateVoucher,
    saveDesign,
    getSavedDesigns,
    resolveVariant,
    isApiFeatureEnabled,
    getRfqsByBuyer,
    getOpenRfqsForSupplier,
    createRfq,
    createRfqs,
    submitBid,
    acceptBid,
    getOrders,
    getAdminProductionOrders,
    getOrderById,
    createCatalogOrder,
    createGatewayPayment,
    resumePendingPayment,
    confirmDemoPayment,
    verifyPayment,
    updateOrderPaymentStatus,
    updateOrderStatus,
    cancelOrder,
    confirmAdminOrderReview,
    uploadOrderArtwork,
    approveOrderArtwork,
    getSupplierProfile,
    saveSupplierProfile,
    getSupplierPaymentInfo,
    saveSupplierPaymentInfo,
    getSupplierProducts,
    createSupplierProduct,
    updateSupplierProduct,
    sendChatMessage,
    getAdminDashboardData,
    getAdminStatistics,
    approveProductionOrders,
    orderStatuses: ORDER_STATUSES.slice(),
    statusLabels: { ...STATUS_LABELS }
  };

  syncCatalogProductsToStore().catch(error => {
    console.error('E-PACK: Không thể đồng bộ catalog sản phẩm từ Backend.', error);
    window.dispatchEvent(new CustomEvent('epack:integration-fallback', {
      detail: { module: 'products', operation: 'catalog-sync', error }
    }));
  });

  window.addEventListener('storage', event => {
    if (event.key !== STORAGE_KEY || event.newValue === null) return;
    try {
      const value = JSON.parse(event.newValue);
      window.dispatchEvent(new CustomEvent('epack:store-change', { detail: { key: 'workflow', value, external: true } }));
    } catch (error) {
      console.error('E-PACK: Dữ liệu nghiệp vụ từ tab khác không hợp lệ.', error);
      window.dispatchEvent(new CustomEvent('epack:storage-error', { detail: { key: 'workflow', error } }));
    }
  });
})();
