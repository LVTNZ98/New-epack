(function () {
  const STORAGE_KEY = 'epack.marketplace.v1.workflow';
  const ORDER_STATUSES = ['Confirmed', 'InProduction', 'Shipping', 'Completed'];
  const STATUS_LABELS = {
    Confirmed: 'Đã xác nhận',
    InProduction: 'Đang sản xuất',
    Shipping: 'Đang giao hàng',
    Completed: 'Hoàn thành'
  };
  const DEFAULT_CONFIG = {
    ENABLE_REAL_RFQ_API: false,
    USE_ASPNET_BACKEND: false,
    ASPNET_API_URL: 'https://localhost:7001/api'
  };
  let configPromise;
  let lastRfqApiFailureAt = 0;
  const seedData = {
    supplierProfile: {
      name: 'Xưởng In Tân Bình',
      monthlyCapacity: 50000,
      strengths: 'Hộp giấy, Túi giấy',
      machines: 'Máy in Offset, Máy in Kỹ thuật số',
      notes: 'Nhận in offset số lượng lớn, hỗ trợ in mẫu và kiểm màu.'
    },
    rfqs: [
      {
        id: 'RFQ-260601',
        buyerName: 'Cà Phê Mộc',
        productId: 'bag-3',
        productName: 'Túi giấy Đáy dẹp',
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
        dimensions: { length: 120, width: 80, height: 45 },
        material: 'Ivory',
        finish: 'Ép kim',
        quantity: 2000,
        neededBy: '2027-01-20',
        notes: 'Ép kim logo mặt trước.',
        status: 'Quoted',
        bids: [
          { id: 'BID-260601', supplierId: 'saigon-print', supplierName: 'Xưởng In Sài Gòn', unitPrice: 4200, leadTimeDays: 12, notes: 'Có thể hỗ trợ mẫu ép kim trước khi sản xuất.' },
          { id: 'BID-260602', supplierId: 'dong-nai-pack', supplierName: 'Bao Bì Đồng Nai', unitPrice: 3950, leadTimeDays: 15, notes: 'Máy Offset, kiểm màu và duyệt mẫu trước khi in.' }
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

  async function getConfig() {
    if (!configPromise) {
      configPromise = (async() => {
        const configUrl = new URL('js/config.js', document.baseURI);
        const probe = await fetch(configUrl, { method: 'HEAD', cache: 'no-store' });
        if (probe.status === 404) return DEFAULT_CONFIG;
        if (!probe.ok && probe.status !== 405) throw new Error(`Không thể đọc js/config.js (HTTP ${probe.status}).`);
        const module = await import(configUrl.href);
        return { ...DEFAULT_CONFIG, ...(module.APP_CONFIG || {}) };
      })().catch(error => {
        console.info('E-PACK: js/config.js chưa khả dụng; dùng RFQ localStorage mock.', error);
        return DEFAULT_CONFIG;
      });
    }
    return configPromise;
  }

  async function requestRfqApi(apiUrl, path, options = {}) {
    if (!apiUrl) throw new Error('ASPNET_API_URL chưa được cấu hình.');
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/rfqs${path}`, {
        ...options,
        headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
        signal: controller.signal
      });
      if (!response.ok) throw new Error(`ASP.NET RFQ API trả về HTTP ${response.status}.`);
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
    if (config.ENABLE_REAL_RFQ_API !== true) return null;
    try {
      const rfqs = await requestRfqApi(config.ASPNET_API_URL, '');
      if (!Array.isArray(rfqs) || !rfqs.every(isRfqRecord)) {
        throw new Error('ASP.NET RFQ API trả về danh sách không hợp lệ.');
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
    return window.EPackStore?.getDemoSession()?.role === 'buyer' ? 'Cà Phê Mộc' : 'Cà Phê Mộc';
  }

  async function getRfqsByBuyer() {
    const remoteRfqs = await getRemoteRfqs();
    const rfqs = remoteRfqs || readData().rfqs;
    return rfqs.filter(rfq => rfq.buyerName === currentBuyerName());
  }

  async function getOpenRfqsForSupplier() {
    const remoteRfqs = await getRemoteRfqs();
    const rfqs = remoteRfqs || readData().rfqs;
    return rfqs.filter(rfq =>
      ['Pending', 'Quoted'].includes(rfq.status) &&
      !(rfq.bids || []).some(bid => bid.supplierId === 'tan-binh-print')
    );
  }

  function createLocalRfq(rfqData) {
    const data = readData();
    const rfq = {
      id: makeId('RFQ'),
      buyerName: currentBuyerName(),
      productId: rfqData.productId || '',
      productName: rfqData.productName,
      dimensions: {
        length: Number(rfqData.dimensions?.length) || 0,
        width: Number(rfqData.dimensions?.width) || 0,
        height: Number(rfqData.dimensions?.height) || 0
      },
      material: rfqData.material || '',
      finish: rfqData.finish || '',
      quantity: Number(rfqData.quantity),
      neededBy: rfqData.neededBy || '',
      notes: rfqData.notes || '',
      status: 'Pending',
      bids: [],
      createdAt: new Date().toISOString()
    };
    data.rfqs.unshift(rfq);
    writeData(data);
    return rfq;
  }

  async function createRfq(rfqData) {
    if (!rfqData || !rfqData.productName || !Number(rfqData.quantity)) {
      throw new Error('Thiếu tên sản phẩm hoặc số lượng hợp lệ để tạo yêu cầu báo giá.');
    }
    const config = await getConfig();
    if (config.ENABLE_REAL_RFQ_API === true) {
      const request = {
        buyerName: currentBuyerName(),
        productId: rfqData.productId || '',
        productName: rfqData.productName,
        dimensions: {
          length: Number(rfqData.dimensions?.length) || 0,
          width: Number(rfqData.dimensions?.width) || 0,
          height: Number(rfqData.dimensions?.height) || 0
        },
        material: rfqData.material || '',
        finish: rfqData.finish || '',
        quantity: Number(rfqData.quantity),
        neededBy: rfqData.neededBy || '',
        notes: rfqData.notes || ''
      };
      try {
        const rfq = await requestRfqApi(config.ASPNET_API_URL, '', {
          method: 'POST',
          body: JSON.stringify(request)
        });
        if (!isRfqRecord(rfq)) {
          throw new Error('ASP.NET RFQ API trả về yêu cầu không hợp lệ.');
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
    if (!rfq || !['Pending', 'Quoted'].includes(rfq.status)) throw new Error('Yêu cầu báo giá không còn mở.');
    if (!bidData || Number(bidData.unitPrice) <= 0 || Number(bidData.leadTimeDays) <= 0) {
      throw new Error('Đơn giá và số ngày sản xuất phải lớn hơn 0.');
    }
    const supplierId = 'tan-binh-print';
    if (rfq.bids.some(bid => bid.supplierId === supplierId)) throw new Error('Xưởng đã gửi báo giá cho yêu cầu này.');
    const bid = {
      id: makeId('BID'),
      supplierId,
      supplierName: 'Xưởng In Tân Bình',
      unitPrice: Number(bidData.unitPrice),
      leadTimeDays: Number(bidData.leadTimeDays),
      notes: bidData.notes || ''
    };
    rfq.bids.push(bid);
    rfq.status = 'Quoted';
    writeData(data);
    return bid;
  }

  function acceptBid(rfqId, bidId) {
    const data = readData();
    const rfq = data.rfqs.find(item => item.id === rfqId);
    if (!rfq || rfq.status !== 'Quoted') throw new Error('Yêu cầu này không còn ở trạng thái chờ chốt báo giá.');
    const bid = rfq.bids.find(item => item.id === bidId);
    if (!bid) throw new Error('Không tìm thấy báo giá đã chọn.');
    const order = {
      id: makeId('EP'),
      rfqId: rfq.id,
      bidId: bid.id,
      buyerName: rfq.buyerName,
      supplierId: bid.supplierId,
      supplierName: bid.supplierName,
      productId: rfq.productId,
      productName: rfq.productName,
      dimensions: { ...rfq.dimensions },
      material: rfq.material,
      finish: rfq.finish,
      quantity: rfq.quantity,
      unitPrice: bid.unitPrice,
      total: bid.unitPrice * rfq.quantity,
      status: 'Confirmed',
      createdAt: new Date().toISOString()
    };
    rfq.status = 'Accepted';
    rfq.acceptedBidId = bid.id;
    data.orders.unshift(order);
    writeData(data);
    return order;
  }

  function getOrders(role) {
    const orders = readData().orders;
    if (role === 'supplier') return orders.filter(order => order.supplierId === 'tan-binh-print');
    return orders.filter(order => order.buyerName === currentBuyerName());
  }

  function updateOrderStatus(orderId, newStatus) {
    if (!ORDER_STATUSES.includes(newStatus)) throw new Error('Trạng thái đơn hàng không hợp lệ.');
    const data = readData();
    const order = data.orders.find(item => item.id === orderId);
    if (!order) throw new Error('Không tìm thấy đơn hàng.');
    const currentIndex = ORDER_STATUSES.indexOf(order.status);
    const nextIndex = ORDER_STATUSES.indexOf(newStatus);
    if (nextIndex !== currentIndex + 1) throw new Error(`Chỉ có thể chuyển từ ${STATUS_LABELS[order.status] || order.status} sang bước kế tiếp.`);
    order.status = newStatus;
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
      notes: String(profile.notes || '').trim()
    };
    writeData(data);
    return data.supplierProfile;
  }

  async function sendChatMessage(message, history, apiUrl, signal) {
    if (!apiUrl) throw new Error('ASPNET_API_URL chưa được cấu hình.');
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
    updateOrderStatus,
    getSupplierProfile,
    saveSupplierProfile,
    sendChatMessage,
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
