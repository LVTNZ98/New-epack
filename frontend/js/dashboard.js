(function () {
  const api = window.EPackApiService;
  const store = window.EPackStore;
  const ui = window.EPackUI;
  const paymentRules = window.EPackBusinessRules.payment;
  const commissionRules = window.EPackCommissionRules;
  const role = document.body.dataset.dashboardRole;
  const session = window.EPackMockDb.getSession();
  const expectedRole = role === 'supplier' ? 'Supplier' : 'Customer';
  if (!session || session.role !== expectedRole) {
    window.EPackMockDb.setReturnTo(`${location.pathname.split('/').pop()}${location.search}${location.hash}`);
    window.location.replace('register.html?login=1');
    return;
  }
  const heading = document.querySelector('.dashboard-heading h1');
  if (heading) heading.textContent = role === 'buyer' ? `Xin chào, ${session.fullName}` : session.fullName;
  const $ = id => document.getElementById(id);
  const money = value => `${Math.round(Number(value) || 0).toLocaleString('vi-VN')}đ`;
  const safePortfolioUrl = value => {
    if (!value) return '';
    try {
      const url = new URL(String(value || ''), location.href);
      return ['https:', 'http:', 'blob:'].includes(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  };
  document.addEventListener('click', async event => {
    const button = event.target.closest('[data-open-portfolio-asset]');
    if (!button) return;
    try {
      await window.EPackUploadService.openPortfolioAsset(button.dataset.openPortfolioAsset);
    } catch (error) {
      ui.toast(error.message, true);
    }
  });
  const dimensions = value => {
    const size = Array.isArray(value)
      ? { length: value[0], width: value[1], height: value[2] }
      : value || {};
    return `${size.length ?? '—'} × ${size.width ?? '—'} × ${size.height ?? '—'} mm`;
  };
  const statusNames = { Pending: 'Đang chờ báo giá', Quoted: 'Đã có báo giá', Accepted: 'Đã chốt xưởng' };
  let portfolioAsset = null;
  let portfolioUploadToken = 0;

  document.querySelectorAll('[data-dashboard-tab]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('[data-dashboard-tab]').forEach(tab => tab.setAttribute('aria-selected', String(tab === button)));
    document.querySelectorAll('.dashboard-panel').forEach(panel => { panel.hidden = panel.id !== `${role}-${button.dataset.dashboardTab}`; });
  }));
  const requestedTab = location.hash.slice(1).replace(`${role}-`, '');
  const initialTab = document.querySelector(`[data-dashboard-tab="${CSS.escape(requestedTab)}"]`);
  if (initialTab) initialTab.click();

  // ============================================================================
  // [FEATURE: CHỨC NĂNG DASHBOARD KHÁCH HÀNG]
  // [TECH-SPEC: Render RFQ của buyer, so sánh bid, đề xuất xưởng và xem hồ sơ năng lực theo từng quote.]
  // [FILES-SYNC: frontend/buyer-dashboard.html, frontend/js/apiService.js, frontend/js/businessRules/matchingRules.js, backend/src/routes/rfqs.js (đích)]
  // ============================================================================
  async function renderBuyerRfqs() {
    const rfqs = await api.getRfqsByBuyer();
    $('buyerRfqCount').textContent = `${rfqs.length} yêu cầu`;
    $('buyerRfqList').innerHTML = rfqs.map(rfq => {
      const bids = Array.isArray(rfq.bids) ? rfq.bids : [];
      const matches = window.EPackBusinessRules.matching.findMatchingWorkshops(rfq, bids.map(bid => ({
        ...(bid.workshop || {}),
        id: bid.id,
        name: bid.supplierName
      })));
      const recommended = matches.find(workshop => workshop.isRecommended);
      return `
      <article class="dashboard-card">
        <div class="dashboard-card-head"><div><span class="muted small">${ui.escape(rfq.id)}</span><h3>${ui.escape(rfq.productName)}</h3></div><span class="status rfq-status" data-status="${ui.escape(rfq.status)}">${ui.escape(statusNames[rfq.status] || rfq.status)}</span></div>
        <div class="spec-chips"><span>Kích thước: ${ui.escape(dimensions(rfq.dimensions))}</span><span>Chất liệu: ${ui.escape(rfq.material || 'Chưa chọn')}</span><span>Số lượng: ${Number(rfq.quantity).toLocaleString('vi-VN')} sp</span>${rfq.finish ? `<span>Gia công: ${ui.escape(rfq.finish)}</span>` : ''}${rfq.hideEpackMark || rfq.removeEpackLogo ? `<span>White-label: ${money(rfq.logoRemovalFee)}</span>` : ''}</div>
        ${rfq.neededBy ? `<p class="muted small">Ngày cần nhận: ${ui.escape(rfq.neededBy)}</p>` : ''}
        ${rfq.notes ? `<p class="dashboard-note">${ui.escape(rfq.notes)}</p>` : ''}
        ${bids.length ? `<div class="table-wrap bid-table"><table><thead><tr><th>Tên xưởng</th><th>Đơn giá</th><th>Tổng tiền</th><th>Giao hàng</th><th>Ghi chú xưởng</th><th></th></tr></thead><tbody>${bids.map(bid => `<tr><td><strong>${ui.escape(bid.supplierName)}</strong>${recommended?.id === bid.id ? ` <span class="badge">${ui.escape(recommended.recommendationLabel)}</span>` : ''}<br><button type="button" class="btn btn-outline btn-small" data-view-workshop="${ui.escape(bid.id)}" data-rfq-id="${ui.escape(rfq.id)}">📄 Xem hồ sơ xưởng</button></td><td>${money(bid.unitPrice)}</td><td>${money(bid.unitPrice * rfq.quantity + (Number(rfq.logoRemovalFee) || 0))}</td><td>${Number(bid.leadTimeDays)} ngày</td><td>${ui.escape(bid.notes || '—')}</td><td>${rfq.status === 'Quoted' ? `<button type="button" class="btn btn-primary btn-small" data-accept-bid="${ui.escape(bid.id)}" data-rfq-id="${ui.escape(rfq.id)}">✓ Chọn xưởng này</button>` : rfq.acceptedBidId === bid.id ? '<span class="badge">Đã chọn</span>' : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">Các xưởng đang xem yêu cầu của bạn. Báo giá sẽ hiển thị tại đây.</p>'}
      </article>`;
    }).join('') || '<div class="empty-state">Bạn chưa gửi yêu cầu báo giá nào. Hãy bắt đầu thiết kế bao bì để gửi yêu cầu.</div>';
  }

  // ============================================================================
  // [FEATURE: VNPAY SANDBOX CHECKOUT]
  // [TECH-SPEC: Render cọc/toàn bộ/số dư; chỉ Backend xác nhận thanh toán.]
  // [FILES-SYNC: frontend/buyer-dashboard.html, frontend/js/businessRules/paymentRules.js, frontend/js/paymentModal.js, backend/src/routes/payments.js (đích)]
  // ============================================================================
  async function renderOrders(targetId, orderRole) {
    const orders = await api.getOrders(orderRole);
    $(targetId).innerHTML = orders.map(order => {
      const items = Array.isArray(order.items) ? order.items : [];
      const products = items.map(item => store.getProduct(item.productId));
      const productName = order.productName || items.map((item, index) =>
        item.productName || products[index]?.name || item.productId
      ).filter(Boolean).join(' + ') || 'Đơn hàng bao bì';
      const dimensionCandidates = [
        order.dimensions,
        ...items.map(item => item.config?.dimensions || item.dimensions)
      ];
      const orderDimensions = dimensionCandidates.find(value => {
        const values = Array.isArray(value)
          ? value
          : value && [value.length, value.width, value.height];
        return values?.some(size => Number(size) > 0);
      });
      const orderMaterial = order.material || [...new Set(items.map(item =>
        item.config?.material || item.material
      ).filter(Boolean))].join(', ');
      const savedQuantity = Number(order.quantity);
      const orderQuantity = Number.isFinite(savedQuantity) && savedQuantity > 0
        ? savedQuantity
        : items.reduce((total, item) => total + (Number(item.quantity) || 0), 0);
      const currentIndex = api.orderStatuses.indexOf(order.status);
      const orderTotal = order.totalAmount ?? order.total;
      const commissionBase = Math.max(0, Math.round(
        Number(order.subtotal ?? orderTotal) - Number(order.discountAmount || 0)
      ));
      const demoSplit = orderRole === 'supplier' && order.workshopId
        ? commissionRules.calculateDemoSplit(Number(orderTotal), commissionBase)
        : null;
      const canPayInitial = ['Accepted', 'AwaitingPayment'].includes(order.status)
        && !['paid', 'deposited'].includes(order.paymentStatus);
      const canPayBalance = orderRole === 'buyer'
        && order.paymentStatus === 'deposited'
        && order.status === 'FILE_REVIEW';
      const pendingPayment = orderRole === 'buyer'
        ? order.pendingPayment || window.EPackMockDb.getPendingPaymentForOrder?.(order.id)
        : null;
      const canCancel = orderRole === 'buyer'
        && ['Accepted', 'AwaitingPayment'].includes(order.status)
        && !['paid', 'deposited'].includes(String(order.paymentStatus || '').toLowerCase())
        && pendingPayment?.status !== 'pending';
      let paymentActions = '';
      if (orderRole === 'buyer' && pendingPayment?.status === 'pending') {
        paymentActions = `<div class="pending-payment-box" role="status"><div><strong>Giao dịch đang chờ thanh toán</strong><p class="muted small">Số tiền: ${money(pendingPayment.amount)} · Mã: ${ui.escape(pendingPayment.transactionRef)}</p></div><button type="button" class="btn btn-primary btn-small" data-resume-payment="${ui.escape(pendingPayment.transactionRef)}" data-payment-amount="${Number(pendingPayment.amount)}" data-payment-type="${ui.escape(pendingPayment.paymentType)}">Tiếp tục thanh toán</button></div>`;
      } else if (orderRole === 'buyer' && canPayInitial) {
        paymentActions = `<div class="order-payment-actions"><button type="button" class="btn btn-outline btn-small" data-order-payment="${ui.escape(order.id)}" data-payment-type="deposit">Đặt cọc 50%</button><button type="button" class="btn btn-primary btn-small" data-order-payment="${ui.escape(order.id)}" data-payment-type="full">Thanh toán toàn bộ</button></div><p class="muted small">Thanh toán thành công sẽ chuyển đơn sang chờ duyệt file in.</p>`;
      } else if (canPayBalance) {
        paymentActions = `<p class="badge">Đã thanh toán 50% tiền cọc</p><button type="button" class="btn btn-primary btn-small" data-order-payment="${ui.escape(order.id)}" data-payment-type="full">Thanh toán số dư ${money(Number(orderTotal) - Number(order.depositAmount))}</button>`;
      } else if (orderRole === 'buyer' && order.paymentStatus === 'paid') {
        paymentActions = '<p class="badge">Đã thanh toán đầy đủ</p>';
      }
      const cancelAction = canCancel
        ? `<button type="button" class="btn btn-cancel-order btn-small" data-cancel-order="${ui.escape(order.id)}">Hủy đơn hàng</button>`
        : orderRole === 'buyer' && pendingPayment?.status === 'pending'
          ? '<p class="muted small">Hãy hủy giao dịch tại VNPay trước khi hủy đơn hàng.</p>'
          : '';
      const hasCompleteArtwork = order.dbId
        ? items.length > 0 && items.every(item => !item.requiresArtwork || Boolean(item.artworkFileUrl && item.artworkFileName))
        : Boolean(order.artworkFileName);
      const artworkUploadActions = orderRole === 'buyer' && order.dbId && order.status === 'FILE_REVIEW'
        ? items.map(item => {
          if (!item.requiresArtwork) return '';
          if (item.artworkFileUrl) {
            return item.artworkFileName ? '' : `<p class="dashboard-note">Dòng sản phẩm ${ui.escape(item.productName || item.productId)} đã có đường dẫn artwork nhưng thiếu tên file. Hãy liên hệ E-PACK để kiểm tra.</p>`;
          }
          return `<div class="order-artwork-upload"><p class="muted small">${ui.escape(item.productName || item.productId)} chưa có file artwork. Tải lên để xưởng có thể duyệt.</p><label class="field"><span>Chọn artwork (SVG, PNG, JPG, JPEG hoặc WebP · tối đa 10 MB)</span><input type="file" accept=".png,.jpg,.jpeg,.svg,.webp,image/png,image/jpeg,image/svg+xml,image/webp" data-order-artwork data-order-id="${ui.escape(order.id)}" data-order-item-id="${ui.escape(item.itemId)}" aria-label="Tải artwork cho ${ui.escape(item.productName || item.productId)}"></label><span class="muted small" data-artwork-upload-status="${ui.escape(item.itemId)}" aria-live="polite"></span></div>`;
        }).join('')
        : '';
      return `<article class="dashboard-card">
        <div class="dashboard-card-head"><div><span class="muted small">${ui.escape(order.id)} · ${ui.escape(String(order.createdAt || '').slice(0, 10))}</span><h3>${ui.escape(productName)}</h3></div><span class="status" data-status="${ui.escape(order.status)}">${ui.escape(api.statusLabels[order.status] || order.status)}</span></div>
        <div class="spec-chips"><span>${ui.escape(orderDimensions ? dimensions(orderDimensions) : 'Chưa cập nhật kích thước')}</span><span>${ui.escape(orderMaterial || 'Chưa cập nhật chất liệu')}</span><span>${orderQuantity.toLocaleString('vi-VN')} sản phẩm</span><strong>${money(orderTotal)}</strong></div>
        ${artworkUploadActions}
        ${demoSplit ? `<div class="demo-commission-breakdown"><strong>Phân bổ mẫu (không phải payout thật)</strong><span>Giá hàng sau giảm, chưa tính vận chuyển: ${money(demoSplit.commissionableAmount)}</span><span>Phí sàn E-PACK (${Math.round(demoSplit.commissionRate * 100)}%): ${money(demoSplit.commissionAmount)}</span><strong>Xưởng dự kiến nhận (đã gồm vận chuyển): ${money(demoSplit.supplierAmount)}</strong></div>` : ''}
        <p class="muted small">${orderRole === 'supplier' ? `Khách hàng: ${ui.escape(order.buyerName)}` : `Xưởng: ${ui.escape(order.supplierName)}`}</p>
        ${currentIndex >= 0 ? `<ol class="order-stepper">${api.orderStatuses.map((status, index) => `<li class="${index < currentIndex ? 'is-complete' : ''} ${index === currentIndex ? 'is-current' : ''}"><span>${index + 1}</span><small>${ui.escape(api.statusLabels[status])}</small></li>`).join('')}</ol>` : ''}
        ${paymentActions}
        ${cancelAction}
        ${orderRole === 'supplier' && order.status === 'FILE_REVIEW' ? (hasCompleteArtwork ? `<button type="button" class="btn btn-primary btn-small" data-approve-artwork="${ui.escape(order.id)}">Duyệt file đạt chuẩn → Sản xuất</button>` : '<p class="muted small">Cần đính kèm file artwork cho từng dòng sản phẩm thiết kế trước khi duyệt.</p>') : ''}
        ${orderRole === 'supplier' && currentIndex >= 1 && currentIndex < api.orderStatuses.length - 1 ? `<button type="button" class="btn btn-outline btn-small" data-update-order="${ui.escape(order.id)}" data-next-status="${ui.escape(api.orderStatuses[currentIndex + 1])}">Cập nhật tiến độ → ${ui.escape(api.statusLabels[api.orderStatuses[currentIndex + 1]])}</button>` : ''}
      </article>`;
    }).join('') || '<div class="empty-state">Chưa có đơn hàng nào.</div>';
  }

  async function renderDesigns() {
    const savedDesigns = await api.getSavedDesigns();
    const samples = [
      { productId: 'box-1', name: 'Hộp cà phê rang xay', config: { dimensions: [120, 80, 45], material: 'Ivory', quantity: 1000 } },
      { productId: 'bag-3', name: 'Túi giấy Cà Phê Mộc', config: { dimensions: [180, 80, 240], material: 'Kraft', quantity: 2000 } },
      { productId: 'tube-1', name: 'Tube quà tặng', config: { dimensions: [75, 75, 160], material: 'Kraft', quantity: 500 } }
    ];
    const designs = savedDesigns.length ? savedDesigns : samples.map((design, index) => ({ ...design, id: `sample-${index}` }));
    $('buyerDesignList').innerHTML = designs.map(design => {
      const product = store.getProduct(design.productId);
      if (!product) return '';
      const size = (design.config?.dimensions || product.dimensions).join(' × ');
      const thumbnail = design.previewImageUrl || design.artworkThumbnailUrl || design.config?.artworkThumbnailUrl
        || design.config?.logoThumbnailUrl || product.image;
      const editLink=design.userId
        ?`product-detail.html?id=${encodeURIComponent(product.id)}&amp;studio=1&amp;designId=${encodeURIComponent(design.id)}`
        :`product-detail.html?id=${encodeURIComponent(product.id)}&amp;studio=1`;
      return `<article class="design-card"><img src="${ui.escape(thumbnail)}" alt="${ui.escape(design.name || product.name)}"><div><span class="product-tag">${ui.escape(product.categoryName)}</span><h3>${ui.escape(design.name || product.name)}</h3><p class="muted small">${ui.escape(size)} mm · ${ui.escape(design.config?.material || product.material)} · ${Number(design.config?.quantity || 1000).toLocaleString('vi-VN')} sp</p><a class="btn btn-outline btn-small" href="${editLink}">${design.userId?'Tiếp tục chỉnh sửa':'Tạo thiết kế mới'}</a></div></article>`;
    }).join('');
  }

  // ============================================================================
  // [FEATURE: CHỨC NĂNG DASHBOARD XƯỞNG ĐỐI TÁC]
  // [TECH-SPEC: Render RFQ đã lọc; xưởng gửi bid, lưu portfolio và chỉ cập nhật order thuộc workshop của mình.]
  // [FILES-SYNC: frontend/supplier-dashboard.html, frontend/js/apiService.js, frontend/js/uploadService.js, backend/src/routes/rfqs.js (đích)]
  // ============================================================================
  async function renderSupplierRfqs() {
    const rfqs = await api.getOpenRfqsForSupplier();
    $('supplierRfqCount').textContent = `${rfqs.length} yêu cầu phù hợp`;
    $('supplierRfqList').innerHTML = rfqs.map(rfq => `
      <article class="dashboard-card">
        <div class="dashboard-card-head"><div><span class="buyer-logo" aria-label="Khách hàng">☕</span><div class="supplier-buyer"><span class="muted small">Khách hàng</span><strong>${ui.escape(rfq.buyerName)}</strong></div></div><span class="status rfq-status" data-status="${ui.escape(rfq.status)}">${ui.escape(statusNames[rfq.status] || rfq.status)}</span></div>
        <h3>${ui.escape(rfq.productName)}</h3>
        <div class="spec-chips"><span>Kích thước: ${ui.escape(dimensions(rfq.dimensions))}</span><span>Chất liệu: ${ui.escape(rfq.material || 'Chưa chọn')}</span><span>Gia công: ${ui.escape(rfq.finish || 'Theo yêu cầu')}</span><span>Số lượng: ${Number(rfq.quantity).toLocaleString('vi-VN')} sp</span>${rfq.hideEpackMark || rfq.removeEpackLogo ? `<span>White-label · phí ${money(rfq.logoRemovalFee)}</span>` : ''}</div>
        ${rfq.neededBy ? `<p class="muted small">Cần nhận trước: ${ui.escape(rfq.neededBy)}</p>` : ''}
        ${rfq.notes ? `<p class="dashboard-note">${ui.escape(rfq.notes)}</p>` : ''}
        <button type="button" class="btn btn-primary btn-small" data-open-bid="${ui.escape(rfq.id)}">💰 Gửi báo giá</button>
      </article>`).join('') || '<div class="empty-state">Hiện chưa có RFQ mới phù hợp. Hãy quay lại sau.</div>';
  }

  function renderSupplierProfile() {
    const form = $('supplierProfileForm');
    const profile = api.getSupplierProfile();
    Object.entries(profile).forEach(([key, value]) => { if (form.elements[key]) form.elements[key].value = value; });
    const status = $('portfolioUploadStatus');
    status.replaceChildren();
    status.append(document.createTextNode(profile.portfolioFileName || (profile.portfolioFileUrl ? 'Đã có hồ sơ năng lực.' : 'Chưa tải hồ sơ năng lực.')));
    const url = safePortfolioUrl(profile.portfolioFileUrl);
    if (url) {
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = ' Xem hồ sơ hiện tại';
      status.append(link);
    } else if (String(profile.portfolioFileUrl || '').startsWith('mock-asset:')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.openPortfolioAsset = profile.portfolioFileUrl;
      button.textContent = ' Xem hồ sơ hiện tại';
      status.append(button);
    }
  }

  let supplierProducts = [];

  async function renderSupplierPaymentInfo() {
    const form = $('supplierPaymentForm');
    const paymentInfo = await api.getSupplierPaymentInfo();
    ['bankName', 'accountHolder', 'accountNumber', 'branch'].forEach(key => {
      form.elements[key].value = paymentInfo[key] || '';
    });
  }

  async function renderSupplierProducts() {
    const result = await api.getSupplierProducts();
    const form = $('supplierProductForm');
    const categorySelect = form.elements.categorySlug;
    const selectedCategory = categorySelect.value;
    categorySelect.innerHTML = result.categories.map(category =>
      `<option value="${ui.escape(category.slug)}">${ui.escape(category.name)}</option>`
    ).join('');
    if (result.categories.some(category => category.slug === selectedCategory)) {
      categorySelect.value = selectedCategory;
    }
    supplierProducts = result.products;
    $('supplierProductList').innerHTML = supplierProducts.map(product => `
      <article class="dashboard-card supplier-product-card">
        <div class="dashboard-card-head">
          <div><span class="muted small">Mã giới thiệu ${ui.escape(product.productCode)} · Xưởng #${ui.escape(product.supplierId)}</span><h3>${ui.escape(product.name)}</h3></div>
          <span class="status" data-status="${product.isActive ? 'active' : 'inactive'}">${product.isActive ? 'Đang giới thiệu' : 'Đã ẩn'}</span>
        </div>
        <div class="spec-chips"><span>${ui.escape(product.categoryName)}</span><span>${ui.escape(product.material || 'Chưa khai báo chất liệu')}</span><span>${ui.escape(product.dimensions.join(' × '))} mm</span><span>Tối thiểu ${Number(product.minOrderQty).toLocaleString('vi-VN')} sp</span></div>
        ${product.description ? `<p class="muted small">${ui.escape(product.description)}</p>` : ''}
        <div class="supplier-product-actions">
          <button type="button" class="btn btn-outline btn-small" data-edit-workshop-product="${ui.escape(product.id)}">Chỉnh sửa</button>
          <button type="button" class="btn btn-outline btn-small" data-toggle-workshop-product="${ui.escape(product.id)}" data-next-active="${String(!product.isActive)}">${product.isActive ? 'Ẩn sản phẩm' : 'Giới thiệu lại'}</button>
        </div>
      </article>
    `).join('') || '<div class="empty-state">Xưởng chưa có sản phẩm giới thiệu. Hãy thêm sản phẩm đầu tiên.</div>';
  }

  if (role === 'buyer') {
    void renderBuyerRfqs().catch(error=>ui.toast(error.message,true));
    void renderOrders('buyerOrderList', 'buyer').catch(error=>ui.toast(error.message,true));
    void renderDesigns().catch(error=>ui.toast(error.message,true));
    $('closeWorkshopPortfolio').addEventListener('click', () => $('workshopPortfolioDialog').close());
    $('buyerRfqList').addEventListener('click', async event => {
      const button = event.target.closest('[data-view-workshop]');
      if (!button) return;
      try {
        const rfqs = await api.getRfqsByBuyer();
        const rfq = rfqs.find(item => item.id === button.dataset.rfqId);
        const bid = rfq?.bids?.find(item => item.id === button.dataset.viewWorkshop);
        if (!bid) throw new Error('Không tìm thấy báo giá hoặc hồ sơ của xưởng.');
        const workshop = bid.workshop || {};
        const content = $('workshopPortfolioContent');
        const url = safePortfolioUrl(workshop.portfolioFileUrl);
        const mockAssetUrl = String(workshop.portfolioFileUrl || '').startsWith('mock-asset:') ? workshop.portfolioFileUrl : '';
        const supplierProducts = Array.isArray(workshop.products) ? workshop.products : [];
        const paymentInfo = workshop.paymentInfo;
        const portfolioLink = url
          ? `<a class="btn btn-outline btn-small" href="${ui.escape(url)}" target="_blank" rel="noopener noreferrer">📄 Xem hồ sơ xưởng</a>`
          : mockAssetUrl
            ? `<button class="btn btn-outline btn-small" type="button" data-open-portfolio-asset="${ui.escape(mockAssetUrl)}">📄 Xem hồ sơ xưởng</button>`
            : '<span class="muted small">Xưởng chưa tải hồ sơ năng lực.</span>';
        const productsMarkup = supplierProducts.length
          ? `<section class="workshop-public-products"><h3>Sản phẩm xưởng giới thiệu</h3>${supplierProducts.map(product => `<article><strong>${ui.escape(product.name)}</strong><span class="muted small">${ui.escape(product.productCode)} · ${ui.escape(product.categoryName)} · Tối thiểu ${Number(product.minOrderQty).toLocaleString('vi-VN')} sp</span></article>`).join('')}</section>`
          : '';
        const paymentInfoMarkup = paymentInfo
          ? `<p class="workshop-public-payment"><strong>Thông tin thanh toán:</strong> ${ui.escape(paymentInfo.bankName)} · Chủ tài khoản ${ui.escape(paymentInfo.accountHolder)}</p>`
          : '';
        content.innerHTML = `<p><strong>${ui.escape(bid.supplierName)}</strong></p><p>${ui.escape(workshop.shortDescription || 'Xưởng chưa cập nhật mô tả ngắn.')}</p><dl><dt>Dòng sản phẩm</dt><dd>${ui.escape((workshop.supportedCategories || []).join(', ') || 'Chưa cập nhật')}</dd><dt>Công suất tháng</dt><dd>${Number(workshop.monthlyCapacity || 0).toLocaleString('vi-VN')} sản phẩm</dd><dt>Máy móc</dt><dd>${ui.escape(workshop.machines || 'Chưa cập nhật')}</dd></dl><p>${portfolioLink}</p>${productsMarkup}${paymentInfoMarkup}`;
        $('workshopPortfolioDialog').showModal();
      } catch (error) {
        ui.toast(error.message, true);
      }
    });
    $('buyerOrderList').addEventListener('click', async event => {
      const cancelButton = event.target.closest('[data-cancel-order]');
      if (!cancelButton) return;
      if (!window.confirm('Bạn có chắc muốn hủy hoàn toàn đơn hàng này? Giao dịch thanh toán đang chờ (nếu có) cũng sẽ bị hủy và không thể khôi phục.')) return;
      cancelButton.disabled = true;
      try {
        const order = await api.cancelOrder(cancelButton.dataset.cancelOrder);
        await renderOrders('buyerOrderList', 'buyer');
        ui.toast(`Đơn hàng ${order.id} đã được hủy.`);
      } catch (error) {
        cancelButton.disabled = false;
        ui.toast(error.message, true);
      }
    });
    $('buyerOrderList').addEventListener('change', async event => {
      const input = event.target.closest('[data-order-artwork]');
      const file = input?.files?.[0];
      if (!input || !file) return;
      input.value = '';
      input.disabled = true;
      const status = input.closest('.order-artwork-upload')?.querySelector('[data-artwork-upload-status]');
      if (status) status.textContent = `Đang tải ${file.name}...`;
      try {
        await api.uploadOrderArtwork(input.dataset.orderId, input.dataset.orderItemId, file);
        await renderOrders('buyerOrderList', 'buyer');
        ui.toast('Artwork đã được đính kèm. Xưởng có thể tiếp tục kiểm tra file.');
      } catch (error) {
        input.disabled = false;
        if (status) status.textContent = '';
        ui.toast(error.message, true);
      }
    });
    $('buyerOrderList').addEventListener('click', async event => {
      const resumeButton = event.target.closest('[data-resume-payment]');
      if (resumeButton) {
        try {
          await paymentRules.resumePendingPayment({
            transactionRef: resumeButton.dataset.resumePayment,
            amount: Number(resumeButton.dataset.paymentAmount),
            paymentType: resumeButton.dataset.paymentType,
            status: 'pending'
          });
          void renderOrders('buyerOrderList', 'buyer').catch(error=>ui.toast(error.message,true));
        } catch (error) {
          ui.toast(error.message, true);
        }
        return;
      }
      const button = event.target.closest('[data-order-payment]');
      if (!button) return;
      const order = api.getOrderById(button.dataset.orderPayment) || store.getOrderById(button.dataset.orderPayment);
      if (!order) {
        ui.toast('Không tìm thấy đơn hàng cần thanh toán.', true);
        return;
      }
      try {
      const request = await paymentRules.createPaymentRequest(order, button.dataset.paymentType);
        await paymentRules.initiatePaymentGateway(request);
        void renderOrders('buyerOrderList', 'buyer').catch(error=>ui.toast(error.message,true));
      } catch (error) {
        ui.toast(error.message, true);
      }
    });
    $('buyerRfqList').addEventListener('click', async event => {
      const button = event.target.closest('[data-accept-bid]');
      if (!button) return;
      try {
        const order = await api.acceptBid(button.dataset.rfqId, button.dataset.acceptBid);
        void renderBuyerRfqs().catch(error=>ui.toast(error.message,true));
        void renderOrders('buyerOrderList', 'buyer').catch(error=>ui.toast(error.message,true));
        ui.toast(`Đã chốt xưởng. Đơn hàng ${order.id} đã được tạo.`);
      } catch (error) {
        ui.toast(error.message, true);
      }
    });
  } else {
    const dialog = $('bidDialog');
    const form = $('bidForm');
    void renderSupplierRfqs().catch(error=>ui.toast(error.message,true));
    void renderOrders('supplierOrderList', 'supplier').catch(error=>ui.toast(error.message,true));
    void renderSupplierPaymentInfo().catch(error=>ui.toast(error.message,true));
    void renderSupplierProducts().catch(error=>ui.toast(error.message,true));
    renderSupplierProfile();
    $('supplierRfqList').addEventListener('click', async event => {
      const button = event.target.closest('[data-open-bid]');
      if (!button) return;
      const rfq = (await api.getOpenRfqsForSupplier()).find(item => item.id === button.dataset.openBid);
      if (!rfq) return;
      form.elements.rfqId.value = rfq.id;
      $('bidProductName').textContent = `${rfq.productName} · ${Number(rfq.quantity).toLocaleString('vi-VN')} sản phẩm`;
      dialog.showModal();
    });
    $('closeBidDialog').addEventListener('click', () => dialog.close());
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form).entries());
      try {
        await api.submitBid(values.rfqId, values);
        dialog.close();
        form.reset();
        void renderSupplierRfqs().catch(error=>ui.toast(error.message,true));
        ui.toast('Báo giá đã được gửi đến khách hàng.');
      } catch (error) {
        ui.toast(error.message, true);
      }
    });
    $('supplierOrderList').addEventListener('click', async event => {
      const approveButton = event.target.closest('[data-approve-artwork]');
      if (approveButton) {
        try {
          const order = api.getOrderById(approveButton.dataset.approveArtwork);
          if (!order) throw new Error('Không tìm thấy đơn hàng thuộc xưởng này.');
          await api.approveOrderArtwork(order.id, {
            name: order.artworkFileName,
            colorMode: 'CMYK',
            bleedMm: 3
          });
          await renderOrders('supplierOrderList', 'supplier');
          ui.toast('File đạt kiểm tra mô phỏng; đơn hàng đã chuyển sang sản xuất.');
        } catch (error) {
          ui.toast(error.message, true);
        }
        return;
      }
      const button = event.target.closest('[data-update-order]');
      if (!button) return;
      try {
        await api.updateOrderStatus(button.dataset.updateOrder, button.dataset.nextStatus);
        await renderOrders('supplierOrderList', 'supplier');
        ui.toast('Đã cập nhật tiến độ đơn hàng.');
      } catch (error) {
        ui.toast(error.message, true);
      }
    });
    $('portfolioInput').addEventListener('change', async event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = '';
      if (!file) return;
      const token = ++portfolioUploadToken;
      try {
        const asset = await window.EPackUploadService.uploadDesignAsset(file, 'portfolio');
        if (token !== portfolioUploadToken) {
          if (asset.fileUrl.startsWith('blob:')) URL.revokeObjectURL(asset.fileUrl);
          return;
        }
        if (portfolioAsset?.fileUrl.startsWith('blob:')) URL.revokeObjectURL(portfolioAsset.fileUrl);
        portfolioAsset = asset;
        $('portfolioUploadStatus').textContent = `Đã xử lý ${asset.fileName}. Nhấn Lưu cài đặt để lưu hồ sơ.`;
      } catch (error) {
        if (token === portfolioUploadToken) ui.toast(error.message, true);
      }
    });
    $('supplierProfileForm').addEventListener('submit', event => {
      event.preventDefault();
      try {
        const values = Object.fromEntries(new FormData(event.currentTarget).entries());
        const existing = api.getSupplierProfile();
        values.portfolioFileUrl = portfolioAsset?.storedFileUrl || existing.portfolioFileUrl || '';
        values.portfolioFileName = portfolioAsset?.fileName || existing.portfolioFileName || '';
        values.portfolioUpdatedAt = portfolioAsset ? new Date().toISOString() : existing.portfolioUpdatedAt || '';
        api.saveSupplierProfile(values);
        if (portfolioAsset?.fileUrl.startsWith('blob:')) URL.revokeObjectURL(portfolioAsset.fileUrl);
        portfolioAsset = null;
        renderSupplierProfile();
        $('supplierProfileSaved').hidden = false;
        ui.toast('Hồ sơ năng lực đã được lưu.');
      } catch (error) {
        ui.toast(error.message, true);
      }
    });
    $('supplierPaymentForm').addEventListener('submit', async event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      try {
        await api.saveSupplierPaymentInfo(values);
        $('supplierPaymentSaved').hidden = false;
        ui.toast('Thông tin thanh toán đã được lưu.');
      } catch (error) {
        ui.toast(error.message, true);
      }
    });
    $('supplierProductForm').addEventListener('reset', () => {
      $('supplierProductForm').elements.productId.value = '';
      $('supplierProductSubmit').textContent = 'Thêm sản phẩm';
      $('supplierProductReset').hidden = true;
    });
    $('supplierProductForm').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const values = Object.fromEntries(new FormData(form).entries());
      const product = {
        name: values.name,
        categorySlug: values.categorySlug,
        material: values.material,
        dimensions: String(values.dimensions || '').split(/[×,]/).map(value => Number(value.trim())),
        minOrderQty: Number(values.minOrderQty),
        description: values.description,
        isActive: form.elements.isActive.checked
      };
      try {
        if (values.productId) await api.updateSupplierProduct(values.productId, product);
        else await api.createSupplierProduct(product);
        form.reset();
        await renderSupplierProducts();
        ui.toast(values.productId ? 'Đã cập nhật sản phẩm của xưởng.' : 'Đã thêm sản phẩm của xưởng.');
      } catch (error) {
        ui.toast(error.message, true);
      }
    });
    $('supplierProductList').addEventListener('click', async event => {
      const editButton = event.target.closest('[data-edit-workshop-product]');
      if (editButton) {
        const product = supplierProducts.find(item => String(item.id) === editButton.dataset.editWorkshopProduct);
        if (!product) {
          ui.toast('Không tìm thấy sản phẩm của xưởng.', true);
          return;
        }
        const form = $('supplierProductForm');
        form.elements.productId.value = product.id;
        form.elements.name.value = product.name;
        form.elements.categorySlug.value = product.categorySlug;
        form.elements.material.value = product.material;
        form.elements.dimensions.value = product.dimensions.join(', ');
        form.elements.minOrderQty.value = product.minOrderQty;
        form.elements.description.value = product.description;
        form.elements.isActive.checked = product.isActive;
        $('supplierProductSubmit').textContent = 'Lưu thay đổi';
        $('supplierProductReset').hidden = false;
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      const toggleButton = event.target.closest('[data-toggle-workshop-product]');
      if (!toggleButton) return;
      const product = supplierProducts.find(item => String(item.id) === toggleButton.dataset.toggleWorkshopProduct);
      if (!product) {
        ui.toast('Không tìm thấy sản phẩm của xưởng.', true);
        return;
      }
      try {
        await api.updateSupplierProduct(product.id, { ...product, isActive: toggleButton.dataset.nextActive === 'true' });
        await renderSupplierProducts();
        ui.toast(toggleButton.dataset.nextActive === 'true' ? 'Sản phẩm đã được giới thiệu lại.' : 'Sản phẩm đã được ẩn.');
      } catch (error) {
        ui.toast(error.message, true);
      }
    });
  }

  window.addEventListener('epack:store-change', event => {
    if (!event.detail || event.detail.key !== 'workflow') return;
    if (role === 'buyer') {
      void renderBuyerRfqs();
      void renderOrders('buyerOrderList', 'buyer').catch(error=>ui.toast(error.message,true));
    } else {
      void renderSupplierRfqs().catch(error=>ui.toast(error.message,true));
      void renderOrders('supplierOrderList', 'supplier').catch(error=>ui.toast(error.message,true));
      renderSupplierProfile();
    }
  });

  if (role === 'buyer') {
    const callbackUrl = new URL(window.location.href);
    const vnpayParams = Object.fromEntries(
      [...callbackUrl.searchParams.entries()].filter(([key]) => key.startsWith('vnp_'))
    );
    if (vnpayParams.vnp_TxnRef) {
      Object.keys(vnpayParams).forEach(key => callbackUrl.searchParams.delete(key));
      window.history.replaceState({}, '', callbackUrl);
      void paymentRules.verifyVnpayReturn(vnpayParams)
        .then(result => {
          void renderOrders('buyerOrderList', 'buyer').catch(error=>ui.toast(error.message,true));
          ui.toast(result.message, !result.isSuccess);
        })
        .catch(error => ui.toast(error.message, true));
    }
    if (callbackUrl.searchParams.get('payment') === 'cancelled') {
      callbackUrl.searchParams.delete('payment');
      window.history.replaceState({}, '', callbackUrl);
      ui.toast('Bạn đã hủy thanh toán. Có thể thử lại từ đơn hàng.');
    }
  }
})();
