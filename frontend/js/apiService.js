(function () {
  const STORAGE_KEY = 'epack.marketplace.v1.workflow';
  const rules = window.EPackBusinessRules.rfqOrder;
  const ORDER_STATUSES = rules.ORDER_STATUSES;
  const STATUS_LABELS = rules.STATUS_LABELS;
  const DEFAULT_CONFIG = {
    BACKEND_TYPE: 'mock',
    API_BASE_URL: 'http://localhost:5000/api',
    DEMO_AI_API_KEY: 'YOUR_GEMINI_OR_OPENAI_KEY_HERE',
    PAYMENT_CONFIG: {
      DEFAULT_PROVIDER: 'MOMO',
      RETURN_URL: typeof window === 'undefined' ? '' : `${window.location.origin}/frontend/buyer-dashboard.html?tab=orders`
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
  let lastRfqApiFailureAt = 0;
  const seedData = {
    supplierProfile: {
      name: 'Xưởng In Tân Bình',
      monthlyCapacity: 50000,
      strengths: 'Hộp giấy, Túi giấy',
      machines: 'Máy in Offset, Máy in Kỹ thuật số',
      notes: 'Nhận in offset số lượng lớn, hỗ trợ in mẫu và kiểm màu.',
      shortDescription: '',
      portfolioFileUrl: '',
      portfolioUpdatedAt: ''
    },
    rfqs: [
      {
        id: 'RFQ-260601',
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
          { id: 'BID-260601', supplierId: 'saigon-print', supplierName: 'Xưởng In Sài Gòn', workshop: { supportedCategories: ['box', 'bag'], monthlyCapacity: 50000, isVerified: true, region: 'TP. Hồ Chí Minh' }, unitPrice: 4200, leadTimeDays: 12, notes: 'Có thể hỗ trợ mẫu ép kim trước khi sản xuất.' },
          { id: 'BID-260602', supplierId: 'dong-nai-pack', supplierName: 'Bao Bì Đồng Nai', workshop: { supportedCategories: ['box', 'bag', 'tube'], monthlyCapacity: 30000, isVerified: true, region: 'Đồng Nai' }, unitPrice: 3950, leadTimeDays: 15, notes: 'Máy Offset, kiểm màu và duyệt mẫu trước khi in.' }
        ],
        createdAt: '2026-12-03T09:00:00.000Z'
      }
    ],
    orders: [
      {
        id: 'EP-260601',
        rfqId: 'RFQ-260600',
        bidId: 'BID-260600',
        buyerName: 'Cà Phê Mộc',
        supplierId: 'tan-binh-print',
        supplierName: 'Xưởng In Tân Bình',
        productName: 'Hộp giấy Âm dương',
        dimensions: { length: 220, width: 160, height: 80 },
        material: 'Ivory',
        quantity: 1500,
        unitPrice: 5200,
        total: 7800000,
        status: 'InProduction',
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
    return ['aspnet', 'node', 'python'].includes(config.BACKEND_TYPE)
      && config.FEATURE_FLAGS?.[flag] === true;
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
    const localById = new Map(data.rfqs.map(rfq => [rfq.id, rfq]));
    return rfqs.map(rfq => ({ ...rfq, ...(localById.get(rfq.id) || {}) }));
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

  async function getRemoteRfqs() {
    const config = await getConfig();
    if (!isFeatureEnabled(config, 'USE_REAL_RFQ_API')) return null;
    try {
      const rfqs = await requestRfqApi(config.API_BASE_URL, '');
      if (!Array.isArray(rfqs) || !rfqs.every(isRfqRecord)) {
        throw new Error('Backend RFQ API trả về danh sách không hợp lệ.');
      }
      return cacheRemoteRfqs(rfqs);
    } catch (error) {
      reportRfqFallback('GET', error);
      return null;
    }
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

  function currentBuyerName() {
    return window.EPackMockDb.getSession()?.fullName || 'Cà Phê Mộc';
  }

  function currentSupplier() {
    const user = window.EPackMockDb.getSession();
    window.EPackBusinessRules.auth.requireRole(user,['Supplier']);
    const profile = getSupplierProfile();
    return {
      id: user.id,
      name: user.fullName,
      supportedCategories: String(profile.strengths || user.businessInfo?.strengths || '')
        .split(/[,;|]/).map(category => category.trim()).filter(Boolean),
      monthlyCapacity: Number(profile.monthlyCapacity || user.businessInfo?.monthlyCapacity) || 0,
      monthlyUsed: Number(profile.monthlyUsed) || 0,
      minimumOrderQuantity: Number(profile.minimumOrderQuantity) || 0,
      isVerified: user.businessInfo?.isVerified === true,
      region: profile.region || user.businessInfo?.region || '',
      shortDescription: profile.shortDescription || user.businessInfo?.shortDescription || '',
      portfolioFileUrl: profile.portfolioFileUrl || user.businessInfo?.portfolioFileUrl || '',
      portfolioUpdatedAt: profile.portfolioUpdatedAt || user.businessInfo?.portfolioUpdatedAt || ''
    };
  }

  async function getRfqsByBuyer() {
    const remoteRfqs = await getRemoteRfqs();
    const rfqs = remoteRfqs || readData().rfqs;
    return rfqs.filter(rfq => rfq.buyerName === currentBuyerName());
  }

  async function getOpenRfqsForSupplier() {
    const remoteRfqs = await getRemoteRfqs();
    const rfqs = remoteRfqs || readData().rfqs;
    const supplier = currentSupplier();
    return rfqs.filter(rfq =>
      ['Pending', 'Quoted'].includes(rfq.status) &&
      !(rfq.bids || []).some(bid => bid.supplierId === supplier.id)
    );
  }

  function createLocalRfq(rfqData) {
    const data = readData();
    const rfq = rules.createRfq(rfqData,currentBuyerName(),makeId);
    data.rfqs.unshift(rfq);
    writeData(data);
    return rfq;
  }

  async function createRfq(rfqData) {
    rules.validateRfq(rfqData);
    const config = await getConfig();
    if (isFeatureEnabled(config, 'USE_REAL_RFQ_API')) {
      const request = {
        buyerName: currentBuyerName(),
        productId: rfqData.productId || '',
        productName: rfqData.productName,
        productCategory: rfqData.productCategory || rfqData.category || '',
        minOrderQuantity: Number(rfqData.minOrderQuantity) || 0,
        dimensions: {
          length: Number(rfqData.dimensions?.length) || 0,
          width: Number(rfqData.dimensions?.width) || 0,
          height: Number(rfqData.dimensions?.height) || 0
        },
        material: rfqData.material || '',
        finish: rfqData.finish || '',
        quantity: Number(rfqData.quantity),
        logoUrl: rfqData.logoUrl || '',
        artworkFileUrl: rfqData.artworkFileUrl || '',
        logoPlacement: rfqData.logoPlacement || 'FRONT',
        hideEpackMark: rfqData.hideEpackMark === true,
        removeEpackLogo: rfqData.removeEpackLogo === true,
        neededBy: rfqData.neededBy || '',
        notes: rfqData.notes || ''
      };
      try {
        const rfq = await requestRfqApi(config.API_BASE_URL, '', {
          method: 'POST',
          body: JSON.stringify(request)
        });
        if (!isRfqRecord(rfq)) {
          throw new Error('Backend RFQ API trả về yêu cầu không hợp lệ.');
        }
        cacheRemoteRfqs([rfq]);
        return rfq;
      } catch (error) {
        reportRfqFallback('POST', error);
      }
    }
    return createLocalRfq(rfqData);
  }

  function submitBid(rfqId, bidData) {
    const data = readData();
    const rfq = data.rfqs.find(item => item.id === rfqId);
    const supplier = currentSupplier();
    const bid = rules.createBid(rfq,bidData,supplier,makeId);
    rfq.bids.push(bid);
    rfq.status = 'Quoted';
    writeData(data);
    return bid;
  }

  function acceptBid(rfqId, bidId) {
    window.EPackBusinessRules.auth.requireRole(window.EPackMockDb.getSession(),['Customer']);
    const data = readData();
    const rfq = data.rfqs.find(item => item.id === rfqId);
    const bid = rfq && rfq.bids.find(item => item.id === bidId);
    const order = rules.createOrder(rfq,bid);
    rfq.status = 'Accepted';
    rfq.acceptedBidId = bid.id;
    data.orders.unshift(order);
    writeData(data);
    return order;
  }

  function getOrders(role) {
    const orders = readData().orders;
    if (role === 'supplier') {
      const supplier = currentSupplier();
      return orders.filter(order => order.supplierId === supplier.id || order.supplierId === 'tan-binh-print');
    }
    return orders.filter(order => order.buyerName === currentBuyerName());
  }

  function getOrderById(orderId) {
    return readData().orders.find(order => order.id === orderId) || null;
  }

  function updateOrderPaymentStatus(orderId, paymentStatus, isSuccess, paymentAmount) {
    const data = readData();
    const order = data.orders.find(item => item.id === orderId);
    if (!order) return false;
    order.paymentStatus = paymentStatus;
    if (isSuccess) {
      order.status = 'InProduction';
      if (paymentStatus === 'deposited') order.depositAmount = Number(paymentAmount) || 0;
    }
    writeData(data);
    return true;
  }

  function updateOrderStatus(orderId, newStatus) {
    currentSupplier();
    const data = readData();
    const order = data.orders.find(item => item.id === orderId);
    if (!order) throw new Error('Không tìm thấy đơn hàng.');
    order.status = rules.nextOrderStatus(order.status,newStatus);
    writeData(data);
    return order;
  }

  function getSupplierProfile() {
    return readData().supplierProfile || { ...seedData.supplierProfile };
  }

  function saveSupplierProfile(profile) {
    const data = readData();
    data.supplierProfile = {
      name: String(profile.name || '').trim(),
      monthlyCapacity: Number(profile.monthlyCapacity) || 0,
      strengths: String(profile.strengths || '').trim(),
      machines: String(profile.machines || '').trim(),
      notes: String(profile.notes || '').trim(),
      shortDescription: String(profile.shortDescription || '').trim(),
      portfolioFileUrl: String(profile.portfolioFileUrl || '').trim(),
      portfolioUpdatedAt: String(profile.portfolioUpdatedAt || '').trim()
    };
    writeData(data);
    return data.supplierProfile;
  }

  async function sendChatMessage(message, history, apiUrl, signal) {
    if (!apiUrl) throw new Error('API_BASE_URL chưa được cấu hình.');
    const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, history }),
      signal
    });
    if (!response.ok) throw new Error(`ASP.NET chat API trả về HTTP ${response.status}.`);
    const result = await response.json();
    if (typeof result.reply !== 'string' || !result.reply.trim()) throw new Error('ASP.NET chat API trả về reply không hợp lệ.');
    return { reply: result.reply, actions: Array.isArray(result.actions) ? result.actions : [] };
  }

  window.EPackApiService = {
    getRfqsByBuyer,
    getOpenRfqsForSupplier,
    createRfq,
    submitBid,
    acceptBid,
    getOrders,
    getOrderById,
    updateOrderPaymentStatus,
    updateOrderStatus,
    getSupplierProfile,
    saveSupplierProfile,
    sendChatMessage,
    getAdminDashboardData,
    approveProductionOrders,
    orderStatuses: ORDER_STATUSES.slice(),
    statusLabels: { ...STATUS_LABELS }
  };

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
