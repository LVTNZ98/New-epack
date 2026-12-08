(function () {
  const store = window.EPackStore;
  const categoryNames = {box:'Hộp giấy',bag:'Túi giấy',tube:'Tube giấy',label:'Nhãn in'};

  function escape(value) {
    return String(value ?? '').replace(/[&<>"']/g,char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  }

  function money(value) {
    return `${Math.round(Number(value) || 0).toLocaleString('vi-VN')}đ`;
  }

  function updateCartCount() {
    const count = store.getCart().reduce((sum,item) => sum + Number(item.quantity || 0),0);
    document.querySelectorAll('[data-cart-count]').forEach(node => { node.textContent = count.toLocaleString('vi-VN'); });
  }

  function mountSharedLayout() {
    const header = document.getElementById('siteHeader');
    const footer = document.getElementById('siteFooter');
    if (header) header.innerHTML = `
      <div class="announcement">Thiết kế dễ dàng · <strong>Nhận báo giá từ xưởng bao bì phù hợp</strong> · Tạm giữ thanh toán đến khi nghiệm thu</div>
      <nav class="site-nav" aria-label="Điều hướng chính">
        <a class="brand" href="index.html"><span class="brand-mark" aria-hidden="true">E</span>E-PACK</a>
        <div class="nav-links">
          <a href="category.html">Tìm bao bì</a><a href="product-detail.html?id=box-1&amp;studio=1">Thiết kế từ đầu</a><a href="index.html#flash-sale">Ưu đãi</a>
          <a href="account.html">Đơn hàng</a><a href="admin.html">Quản trị</a>
        </div>
        <div class="nav-actions">
          <a class="btn btn-outline btn-small desktop-link" href="category.html">Khám phá mẫu</a>
          <a class="cart-link" href="checkout.html" aria-label="Giỏ hàng">🛒<span class="cart-count" data-cart-count>0</span></a>
          <div class="account-control" id="accountControl"></div>
        </div>
      </nav>`;
    if (footer) footer.innerHTML = `
      <div class="wrap footer-row">
        <a class="brand" href="index.html"><span class="brand-mark" aria-hidden="true">E</span>E-PACK</a>
        <div class="footer-links"><a href="category.html">Thư viện bao bì</a><a href="account.html">Đơn hàng</a><a href="admin.html">Quản trị</a></div>
        <span>© 2026 E-PACK · Thiết kế &amp; sản xuất bao bì giấy</span>
      </div>`;
    const widget = document.getElementById('aiWidget');
    if (widget) widget.innerHTML = `
      <button class="chat-launcher" id="chatLauncher" type="button" aria-label="Mở trợ lý E-PACK AI" aria-expanded="false" aria-controls="chatPanel">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8v4a2 2 0 0 0 2 2h2v-6H6a6 6 0 0 1 12 0h-2v6h2a2 2 0 0 0 2-2v-4a8 8 0 0 0-8-8Z"></path><path d="M9 20h6"></path><circle cx="9" cy="12" r=".7" fill="currentColor"></circle><circle cx="15" cy="12" r=".7" fill="currentColor"></circle></svg>
      </button>
      <section class="chat-panel" id="chatPanel" aria-label="Trợ lý E-PACK AI" hidden>
        <header class="chat-head"><div><b>Trợ lý E-PACK AI</b><span>Tư vấn kích thước &amp; báo giá</span></div><button class="icon-button" id="closeChat" type="button" aria-label="Đóng trò chuyện">✕</button></header>
        <div class="chat-messages" id="chatMessages" aria-live="polite"><div class="chat-message">Xin chào! Bạn đang cần chọn mẫu bao bì cho sản phẩm nào?</div></div>
        <div class="chat-prompts"><button type="button">Tư vấn hộp mỹ phẩm</button><button type="button">So sánh giấy Kraft và Ivory</button><button type="button">Cách tải logo lên</button></div>
        <form class="chat-form" id="chatForm"><input id="chatInput" autocomplete="off" placeholder="Nhập câu hỏi..." aria-label="Tin nhắn"><button type="submit" aria-label="Gửi tin nhắn">➤</button></form>
      </section>`;
    if (!document.querySelector('.toast-region')) {
      const region = document.createElement('div');
      region.className = 'toast-region';
      region.setAttribute('aria-live','polite');
      document.body.append(region);
    }
    updateCartCount();
    mountAccountDialog();
    renderAccountControl();
  }

  const demoAccounts = {
    buyer:{email:'brand.demo@epack.vn',password:'Epack@2026',name:'Cà Phê Mộc',icon:'👤',links:[['Mẫu thiết kế đã lưu (3)','account.html#designs'],['Yêu cầu báo giá (2)','account.html#orders'],['Giỏ hàng bao bì','checkout.html']]},
    supplier:{email:'xuongin.saigon@epack.vn',password:'Supplier@2026',name:'Xưởng In Tân Bình',icon:'🏭',links:[['Yêu cầu báo giá mới (5)','admin.html'],['Năng lực & Máy móc xưởng','admin.html'],['Báo giá đã gửi','admin.html']]}
  };

  function renderAccountControl() {
    const control = document.getElementById('accountControl');
    if (!control) return;
    const session = store.getDemoSession();
    const account = session && demoAccounts[session.role];
    if (!account) {
      control.innerHTML = '<button class="btn btn-primary btn-small" id="openLogin" type="button">Tài khoản</button>';
      return;
    }
    control.innerHTML = `
      <details class="user-menu">
        <summary>${account.icon} ${escape(account.name)} ▾</summary>
        <div class="user-menu-panel">
          ${account.links.map(([label,href])=>`<a href="${href}">${escape(label)}</a>`).join('')}
          <button type="button" id="logoutButton">Đăng xuất</button>
        </div>
      </details>`;
  }

  function mountAccountDialog() {
    if (document.getElementById('loginDialog')) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'modal login-modal';
    dialog.id = 'loginDialog';
    dialog.setAttribute('aria-labelledby','loginTitle');
    dialog.innerHTML = `
      <header class="modal-head"><h2 id="loginTitle">Đăng nhập E-PACK</h2><button class="icon-button" id="closeLogin" type="button" aria-label="Đóng">✕</button></header>
      <div class="modal-body">
        <div class="login-tabs" role="tablist" aria-label="Chọn vai trò">
          <button type="button" role="tab" id="buyerTab" aria-selected="true">Khách đặt bao bì</button>
          <button type="button" role="tab" id="supplierTab" aria-selected="false">Xưởng đối tác</button>
        </div>
        <form class="form-stack" id="loginForm">
          <label class="field"><span>Email</span><input id="loginEmail" type="email" autocomplete="username" required></label>
          <label class="field"><span>Mật khẩu</span><input id="loginPassword" type="password" autocomplete="current-password" required></label>
          <p class="muted small" id="loginError" role="alert" hidden></p>
          <button class="btn btn-primary" type="submit">Đăng nhập</button>
          <p class="muted small" style="margin:0">Tài khoản demo được điền sẵn để bạn trải nghiệm.</p>
        </form>
      </div>`;
    document.body.append(dialog);
    let role = 'buyer';
    const updateRole = nextRole => {
      role = nextRole;
      const account = demoAccounts[role];
      document.getElementById('buyerTab').setAttribute('aria-selected',String(role==='buyer'));
      document.getElementById('supplierTab').setAttribute('aria-selected',String(role==='supplier'));
      document.getElementById('loginEmail').value = account.email;
      document.getElementById('loginPassword').value = account.password;
      document.getElementById('loginError').hidden = true;
    };
    document.getElementById('buyerTab').addEventListener('click',()=>updateRole('buyer'));
    document.getElementById('supplierTab').addEventListener('click',()=>updateRole('supplier'));
    document.getElementById('closeLogin').addEventListener('click',()=>dialog.close());
    document.getElementById('loginForm').addEventListener('submit',event=>{
      event.preventDefault();
      const account = demoAccounts[role];
      if (document.getElementById('loginEmail').value.trim()!==account.email || document.getElementById('loginPassword').value!==account.password) {
        const error=document.getElementById('loginError');
        error.textContent='Email hoặc mật khẩu demo chưa chính xác.';
        error.hidden=false;
        return;
      }
      store.saveDemoSession({role});
      renderAccountControl();
      dialog.close();
      toast(`Đăng nhập thành công với vai trò ${account.name}.`);
    });
    document.getElementById('accountControl')?.addEventListener('click',event=>{
      if (event.target.closest('#openLogin')) {
        updateRole('buyer');
        dialog.showModal();
      }
      if (event.target.closest('#logoutButton')) {
        store.clearDemoSession();
        renderAccountControl();
        toast('Bạn đã đăng xuất.');
      }
    });
  }

  function productCard(product) {
    const pricing = store.pricing({productId:product.id,quantity:1000,config:{material:product.material,dimensions:product.dimensions,finish:product.finish}});
    const scale = pricing.unit / Math.max(1,product.price);
    const originalPrice = Math.round(product.originalPrice * scale);
    const saved = store.getWishlist().includes(product.id);
    return `<article class="product-card">
      <div class="product-image-wrap">
        <img class="product-image" src="${escape(product.image)}" alt="${escape(product.name)}" loading="lazy">
        <span class="discount-badge">-${escape(product.discount)}%</span>
        <button class="favorite-btn" type="button" data-favorite="${escape(product.id)}" aria-label="Yêu thích ${escape(product.name)}" aria-pressed="${saved}">${saved?'♥':'♡'}</button>
      </div>
      <div class="product-copy">
        <span class="product-tag">${escape(categoryNames[product.category] || product.categoryName)}</span>
        <h3 class="product-title">${escape(product.name)}</h3>
        <div class="product-rating"><span aria-label="${escape(product.rating)} trên 5 sao">★ ${escape(product.rating)}</span> <span>(${escape(product.reviews)} đánh giá)</span></div>
        <div class="product-price-row"><strong class="price-current">${money(pricing.unit)}/sp</strong><span class="price-old">${money(originalPrice)}/sp</span></div>
        <button class="btn btn-primary btn-small" type="button" data-view-product="${escape(product.id)}">Xem chi tiết &amp; Tùy chỉnh</button>
      </div>
    </article>`;
  }

  function toast(message, error = false) {
    const region = document.querySelector('.toast-region');
    if (!region) return;
    const item = document.createElement('div');
    item.className = `toast${error?' error':''}`;
    item.textContent = message;
    region.append(item);
    window.setTimeout(() => item.remove(),3600);
  }

  function botAnswer(input) {
    const text = input.toLocaleLowerCase('vi');
    if (text.includes('kraft') || text.includes('ivory')) return 'Kraft có màu nâu tự nhiên, phù hợp phong cách mộc và thực phẩm khô. Ivory trắng mịn, lên màu sắc nét, thường dùng cho mỹ phẩm và hộp quà.';
    if (text.includes('logo') || text.includes('tải')) return 'Mở mẫu bao bì, chọn “Tải logo thương hiệu lên” rồi chọn PNG hoặc SVG để xem trước. File AI cần chuyển sang PNG/SVG để hiển thị trực tiếp trên trình duyệt.';
    if (text.includes('mỹ phẩm') || text.includes('kích thước') || text.includes('hộp')) return 'Bạn có thể bắt đầu với hộp nắp gài, đo sản phẩm và chừa khoảng 3–5 mm mỗi chiều. Hãy mở mẫu để thử kích thước, chất liệu và xem giá dự kiến.';
    if (text.includes('giá') || text.includes('báo giá')) return 'Giá thay đổi theo kích thước, chất liệu, số lượng và hoàn thiện. Mở chi tiết một mẫu để xem giá ước tính rồi gửi yêu cầu báo giá cho xưởng.';
    return 'E-PACK có Hộp giấy, Túi giấy, Tube giấy và Nhãn in. Hãy cho mình biết loại sản phẩm, kích thước gần đúng và số lượng để được tư vấn.';
  }

  function initChat() {
    const launcher = document.getElementById('chatLauncher');
    const panel = document.getElementById('chatPanel');
    if (!launcher || !panel) return;
    const toggle = open => {
      const shouldOpen = typeof open === 'boolean' ? open : panel.hidden;
      panel.hidden = !shouldOpen;
      launcher.setAttribute('aria-expanded',String(shouldOpen));
      if (shouldOpen) document.getElementById('chatInput').focus();
    };
    const addMessage = (text,sender) => {
      const message = document.createElement('div');
      message.className = `chat-message${sender==='user'?' user':''}`;
      message.textContent = text;
      document.getElementById('chatMessages').append(message);
      document.getElementById('chatMessages').scrollTop = document.getElementById('chatMessages').scrollHeight;
    };
    const send = text => {
      const question = text.trim();
      if (!question) return;
      addMessage(question,'user');
      document.getElementById('chatInput').value = '';
      window.setTimeout(() => addMessage(botAnswer(question),'assistant'),300);
    };
    launcher.addEventListener('click',() => toggle());
    document.getElementById('closeChat').addEventListener('click',() => toggle(false));
    document.getElementById('chatForm').addEventListener('submit',event => {event.preventDefault();send(document.getElementById('chatInput').value);});
    panel.querySelector('.chat-prompts').addEventListener('click',event => {
      const button = event.target.closest('button');
      if (button) send(button.textContent);
    });
  }

  function initGlobalActions() {
    document.addEventListener('click',event => {
      const favorite = event.target.closest('[data-favorite]');
      if (favorite) {
        event.preventDefault();
        const active = store.toggleWishlist(favorite.dataset.favorite);
        favorite.setAttribute('aria-pressed',String(active));
        favorite.textContent = active ? '♥' : '♡';
        toast(active?'Đã thêm vào danh sách yêu thích.':'Đã xóa khỏi danh sách yêu thích.');
        return;
      }
      const view = event.target.closest('[data-view-product]');
      if (view) {
        store.recordViewed(view.dataset.viewProduct);
        window.location.href = `product-detail.html?id=${encodeURIComponent(view.dataset.viewProduct)}`;
      }
    });
    window.addEventListener('epack:store-change',event => {
      if (event.detail && event.detail.key === 'cart') updateCartCount();
    });
    window.addEventListener('storage',event => {
      if (event.key && event.key.startsWith('epack.marketplace.v1.')) {
        updateCartCount();
      }
    });
    window.addEventListener('epack:storage-error',() => toast('Không thể đồng bộ localStorage; dữ liệu hiện chỉ lưu trong tab này.',true));
  }

  window.EPackUI = {escape,money,productCard,toast,categoryNames};
  mountSharedLayout();
  initGlobalActions();
  initChat();
})();
