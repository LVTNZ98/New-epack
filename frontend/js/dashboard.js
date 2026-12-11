(function () {
  const api = window.EPackApiService;
  const store = window.EPackStore;
  const ui = window.EPackUI;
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
  const dimensions = value => {
    const size = value || {};
    return `${size.length || 0} × ${size.width || 0} × ${size.height || 0} mm`;
  };
  const statusNames = { Pending: 'Đang chờ báo giá', Quoted: 'Đã có báo giá', Accepted: 'Đã chốt xưởng' };

  document.querySelectorAll('[data-dashboard-tab]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('[data-dashboard-tab]').forEach(tab => tab.setAttribute('aria-selected', String(tab === button)));
    document.querySelectorAll('.dashboard-panel').forEach(panel => { panel.hidden = panel.id !== `${role}-${button.dataset.dashboardTab}`; });
  }));
  const requestedTab = location.hash.slice(1).replace(`${role}-`, '');
  const initialTab = document.querySelector(`[data-dashboard-tab="${CSS.escape(requestedTab)}"]`);
  if (initialTab) initialTab.click();

  async function renderBuyerRfqs() {
    const rfqs = await api.getRfqsByBuyer();
    $('buyerRfqCount').textContent = `${rfqs.length} yêu cầu`;
    $('buyerRfqList').innerHTML = rfqs.map(rfq => `
      <article class="dashboard-card">
        <div class="dashboard-card-head"><div><span class="muted small">${ui.escape(rfq.id)}</span><h3>${ui.escape(rfq.productName)}</h3></div><span class="status rfq-status" data-status="${ui.escape(rfq.status)}">${ui.escape(statusNames[rfq.status] || rfq.status)}</span></div>
        <div class="spec-chips"><span>Kích thước: ${ui.escape(dimensions(rfq.dimensions))}</span><span>Chất liệu: ${ui.escape(rfq.material || 'Chưa chọn')}</span><span>Số lượng: ${Number(rfq.quantity).toLocaleString('vi-VN')} sp</span>${rfq.finish ? `<span>Gia công: ${ui.escape(rfq.finish)}</span>` : ''}</div>
        ${rfq.neededBy ? `<p class="muted small">Ngày cần nhận: ${ui.escape(rfq.neededBy)}</p>` : ''}
        ${rfq.notes ? `<p class="dashboard-note">${ui.escape(rfq.notes)}</p>` : ''}
        ${rfq.bids.length ? `<div class="table-wrap bid-table"><table><thead><tr><th>Tên xưởng</th><th>Đơn giá</th><th>Tổng tiền</th><th>Giao hàng</th><th>Ghi chú xưởng</th><th></th></tr></thead><tbody>${rfq.bids.map(bid => `<tr><td><strong>${ui.escape(bid.supplierName)}</strong></td><td>${money(bid.unitPrice)}</td><td>${money(bid.unitPrice * rfq.quantity)}</td><td>${Number(bid.leadTimeDays)} ngày</td><td>${ui.escape(bid.notes || '—')}</td><td>${rfq.status === 'Quoted' ? `<button type="button" class="btn btn-primary btn-small" data-accept-bid="${ui.escape(bid.id)}" data-rfq-id="${ui.escape(rfq.id)}">✓ Chọn xưởng này</button>` : rfq.acceptedBidId === bid.id ? '<span class="badge">Đã chọn</span>' : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">Các xưởng đang xem yêu cầu của bạn. Báo giá sẽ hiển thị tại đây.</p>'}
      </article>`).join('') || '<div class="empty-state">Bạn chưa gửi yêu cầu báo giá nào. Hãy bắt đầu thiết kế bao bì để gửi yêu cầu.</div>';
  }

  function renderOrders(targetId, orderRole) {
    const orders = api.getOrders(orderRole);
    $(targetId).innerHTML = orders.map(order => {
      const currentIndex = api.orderStatuses.indexOf(order.status);
      return `<article class="dashboard-card">
        <div class="dashboard-card-head"><div><span class="muted small">${ui.escape(order.id)} · ${ui.escape(order.createdAt.slice(0, 10))}</span><h3>${ui.escape(order.productName)}</h3></div><span class="status" data-status="${ui.escape(order.status)}">${ui.escape(api.statusLabels[order.status] || order.status)}</span></div>
        <div class="spec-chips"><span>${ui.escape(dimensions(order.dimensions))}</span><span>${ui.escape(order.material || '')}</span><span>${Number(order.quantity).toLocaleString('vi-VN')} sản phẩm</span><strong>${money(order.total)}</strong></div>
        <p class="muted small">${orderRole === 'supplier' ? `Khách hàng: ${ui.escape(order.buyerName)}` : `Xưởng: ${ui.escape(order.supplierName)}`}</p>
        <ol class="order-stepper">${api.orderStatuses.map((status, index) => `<li class="${index < currentIndex ? 'is-complete' : ''} ${index === currentIndex ? 'is-current' : ''}"><span>${index + 1}</span><small>${ui.escape(api.statusLabels[status])}</small></li>`).join('')}</ol>
        ${orderRole === 'supplier' && currentIndex < api.orderStatuses.length - 1 ? `<button type="button" class="btn btn-outline btn-small" data-update-order="${ui.escape(order.id)}" data-next-status="${ui.escape(api.orderStatuses[currentIndex + 1])}">Cập nhật tiến độ → ${ui.escape(api.statusLabels[api.orderStatuses[currentIndex + 1]])}</button>` : ''}
      </article>`;
    }).join('') || '<div class="empty-state">Chưa có đơn hàng nào.</div>';
  }

  function renderDesigns() {
    const savedDesigns = store.getDesigns();
    const samples = [
      { productId: 'box-1', name: 'Hộp cà phê rang xay', config: { dimensions: [120, 80, 45], material: 'Ivory', quantity: 1000 } },
      { productId: 'bag-3', name: 'Túi giấy Cà Phê Mộc', config: { dimensions: [180, 80, 240], material: 'Kraft', quantity: 2000 } },
      { productId: 'tube-1', name: 'Tube quà tặng', config: { dimensions: [75, 75, 160], material: 'Kraft', quantity: 500 } }
    ];
    const designs = savedDesigns.length ? savedDesigns : samples;
    $('buyerDesignList').innerHTML = designs.map(design => {
      const product = store.getProduct(design.productId);
      if (!product) return '';
      const size = (design.config?.dimensions || product.dimensions).join(' × ');
      return `<article class="design-card"><img src="${ui.escape(product.image)}" alt="${ui.escape(design.name || product.name)}"><div><span class="product-tag">${ui.escape(product.categoryName)}</span><h3>${ui.escape(design.name || product.name)}</h3><p class="muted small">${ui.escape(size)} mm · ${ui.escape(design.config?.material || product.material)} · ${Number(design.config?.quantity || 1000).toLocaleString('vi-VN')} sp</p><a class="btn btn-outline btn-small" href="product-detail.html?id=${encodeURIComponent(product.id)}&amp;studio=1">Tiếp tục chỉnh sửa</a></div></article>`;
    }).join('');
  }

  async function renderSupplierRfqs() {
    const rfqs = await api.getOpenRfqsForSupplier();
    $('supplierRfqCount').textContent = `${rfqs.length} yêu cầu phù hợp`;
    $('supplierRfqList').innerHTML = rfqs.map(rfq => `
      <article class="dashboard-card">
        <div class="dashboard-card-head"><div><span class="buyer-logo" aria-label="Khách hàng">☕</span><div class="supplier-buyer"><span class="muted small">Khách hàng</span><strong>${ui.escape(rfq.buyerName)}</strong></div></div><span class="status rfq-status" data-status="${ui.escape(rfq.status)}">${ui.escape(statusNames[rfq.status] || rfq.status)}</span></div>
        <h3>${ui.escape(rfq.productName)}</h3>
        <div class="spec-chips"><span>Kích thước: ${ui.escape(dimensions(rfq.dimensions))}</span><span>Chất liệu: ${ui.escape(rfq.material || 'Chưa chọn')}</span><span>Gia công: ${ui.escape(rfq.finish || 'Theo yêu cầu')}</span><span>Số lượng: ${Number(rfq.quantity).toLocaleString('vi-VN')} sp</span></div>
        ${rfq.neededBy ? `<p class="muted small">Cần nhận trước: ${ui.escape(rfq.neededBy)}</p>` : ''}
        ${rfq.notes ? `<p class="dashboard-note">${ui.escape(rfq.notes)}</p>` : ''}
        <button type="button" class="btn btn-primary btn-small" data-open-bid="${ui.escape(rfq.id)}">💰 Gửi báo giá</button>
      </article>`).join('') || '<div class="empty-state">Hiện chưa có RFQ mới phù hợp. Hãy quay lại sau.</div>';
  }

  function renderSupplierProfile() {
    const form = $('supplierProfileForm');
    const profile = api.getSupplierProfile();
    Object.entries(profile).forEach(([key, value]) => { if (form.elements[key]) form.elements[key].value = value; });
  }

  if (role === 'buyer') {
    void renderBuyerRfqs();
    renderOrders('buyerOrderList', 'buyer');
    renderDesigns();
    $('buyerRfqList').addEventListener('click', event => {
      const button = event.target.closest('[data-accept-bid]');
      if (!button) return;
      try {
        const order = api.acceptBid(button.dataset.rfqId, button.dataset.acceptBid);
        void renderBuyerRfqs();
        renderOrders('buyerOrderList', 'buyer');
        ui.toast(`Đã chốt xưởng. Đơn hàng ${order.id} đã được tạo.`);
      } catch (error) {
        ui.toast(error.message, true);
      }
    });
  } else {
    const dialog = $('bidDialog');
    const form = $('bidForm');
    void renderSupplierRfqs();
    renderOrders('supplierOrderList', 'supplier');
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
    form.addEventListener('submit', event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form).entries());
      try {
        api.submitBid(values.rfqId, values);
        dialog.close();
        form.reset();
        void renderSupplierRfqs();
        ui.toast('Báo giá đã được gửi đến khách hàng.');
      } catch (error) {
        ui.toast(error.message, true);
      }
    });
    $('supplierOrderList').addEventListener('click', event => {
      const button = event.target.closest('[data-update-order]');
      if (!button) return;
      try {
        api.updateOrderStatus(button.dataset.updateOrder, button.dataset.nextStatus);
        renderOrders('supplierOrderList', 'supplier');
        ui.toast('Đã cập nhật tiến độ đơn hàng.');
      } catch (error) {
        ui.toast(error.message, true);
      }
    });
    $('supplierProfileForm').addEventListener('submit', event => {
      event.preventDefault();
      api.saveSupplierProfile(Object.fromEntries(new FormData(event.currentTarget).entries()));
      $('supplierProfileSaved').hidden = false;
      ui.toast('Hồ sơ năng lực đã được lưu.');
    });
  }

  window.addEventListener('epack:store-change', event => {
    if (!event.detail || event.detail.key !== 'workflow') return;
    if (role === 'buyer') {
      void renderBuyerRfqs();
      renderOrders('buyerOrderList', 'buyer');
    } else {
      void renderSupplierRfqs();
      renderOrders('supplierOrderList', 'supplier');
      renderSupplierProfile();
    }
  });
})();
