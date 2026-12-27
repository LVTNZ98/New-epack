(function () {
  const store = window.EPackStore;
  const mockDb = window.EPackMockDb;
  const authRules = window.EPackBusinessRules.auth;
  const categoryNames = {box:'Hộp giấy',bag:'Túi giấy',tube:'Tube giấy',label:'Nhãn in'};
  const dielineImages = {box:'img/dieline-box.png',bag:'img/dieline-bag.png',tube:'img/dieline-tube.png',label:'img/dieline-label.png'};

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
        <a class="brand-logo" href="index.html" aria-label="E-PACK, về trang chủ"><img class="brand-logo-image" src="img/logo.jpg" alt=""></a>
        <div class="nav-links">
          <a href="category.html">Tìm bao bì</a><a href="product-detail.html?id=box-1&amp;studio=1">Thiết kế từ đầu</a><a href="index.html#flash-sale">Ưu đãi</a>
          <a href="account.html" id="roleDashboardLink">Đơn hàng</a>
        </div>
        <div class="nav-actions">
          <a class="btn btn-outline btn-small desktop-link" href="category.html">Khám phá mẫu</a>
          <a class="cart-link" href="checkout.html" aria-label="Giỏ hàng">🛒<span class="cart-count" data-cart-count>0</span></a>
          <div class="account-control" id="accountControl"></div>
        </div>
      </nav>`;
    if (footer) footer.innerHTML = `
      <footer class="site-footer">
        <div class="wrap">
          <div class="footer-grid">
            <section class="footer-column footer-company" aria-label="Thông tin E-PACK">
              <h2>Giới thiệu E-PACK</h2>
              <a class="brand-logo brand-logo-inverse" href="index.html" aria-label="E-PACK, về trang chủ"><img class="brand-logo-image" src="img/logo.jpg" alt=""></a>
              <p>Kết nối thương hiệu với cấu trúc bao bì phù hợp và xưởng sản xuất đáng tin cậy.</p>
              <ul class="footer-contact">
                <li><span aria-hidden="true">♙</span><span>Người đại diện: Nguyễn Văn A</span></li>
                <li><span aria-hidden="true">▤</span><span>Công ty TNHH Thương mại E-PACK Việt Nam</span></li>
                <li><span aria-hidden="true">☎</span><a href="tel:19006868">1900 6868</a></li>
                <li><span aria-hidden="true">✉</span><a href="mailto:contact@epack.vn">contact@epack.vn</a></li>
              </ul>
            </section>
            <nav class="footer-column" aria-label="Danh mục bao bì">
              <h2>Danh mục bao bì</h2>
              <a href="category.html?category=box">Hộp giấy</a>
              <a href="category.html?category=bag">Túi giấy</a>
              <a href="category.html?category=tube">Tube giấy</a>
              <a href="category.html?category=label">Nhãn in</a>
              <a href="category.html">Xem toàn bộ thư viện mẫu</a>
            </nav>
            <nav class="footer-column" aria-label="Chính sách và dành cho xưởng in">
              <h2>Chính sách &amp; xưởng in</h2>
              <a href="supplier-dashboard.html">Khu vực xưởng đối tác</a>
              <a href="product-detail.html?id=box-1&amp;studio=1">Báo giá nhanh / Thiết kế từ đầu</a>
              <a href="buyer-dashboard.html">Bảng điều khiển khách hàng</a>
              <a href="buyer-dashboard.html#buyer-orders">Đơn hàng của tôi</a>
              <a href="buyer-dashboard.html#buyer-rfqs">Yêu cầu báo giá (RFQ)</a>
              <a class="footer-link-featured" href="privacy-policy.html">Chính sách bảo mật</a>
              <a href="terms-of-service.html">Điều khoản dịch vụ</a>
            </nav>
            <section class="footer-column footer-newsletter">
              <h2>Đăng ký nhận tin ưu đãi</h2>
              <form class="newsletter-form" id="newsletterForm">
                <label class="sr-only" for="newsletterEmail">Địa chỉ email</label>
                <input id="newsletterEmail" type="email" placeholder="Email của bạn" autocomplete="email" required>
                <button type="submit" aria-label="Đăng ký nhận tin">→</button>
              </form>
              <p class="newsletter-status" data-newsletter-status aria-live="polite"></p>
              <h3>Phương thức thanh toán</h3>
              <div class="payment-badges" aria-label="VISA, Mastercard, JCB và chuyển khoản B2B">
                <span>VISA</span><span class="payment-mastercard"><i></i>Mastercard</span><span>JCB</span><span>Chuyển khoản B2B</span>
              </div>
            </section>
          </div>
          <div class="footer-bottom">
            <span>© 2026 E-PACK Vietnam. All rights reserved.</span>
            <nav aria-label="Liên kết pháp lý"><a href="privacy-policy.html">Chính sách bảo mật</a><span aria-hidden="true">•</span><a href="terms-of-service.html">Điều khoản sử dụng</a></nav>
          </div>
        </div>
      </footer>`;
    // ============================================================================
    // [FEATURE: CHỨC NĂNG TRỢ LÝ AI HYBRID CHATBOT]
    // [TECH-SPEC: Gắn launcher, lời chào, prompt và form chat vào placeholder dùng chung trên các trang.]
    // [FILES-SYNC: frontend/index.html, frontend/js/chatService.js, backend/src/routes/chat.js (đích)]
    // ============================================================================
    const widget = document.getElementById('aiWidget');
    if (widget) widget.innerHTML = `
      <button class="chat-launcher" id="chatLauncher" type="button" aria-label="Mở trợ lý tư vấn bao bì" aria-expanded="false" aria-controls="chatPanel">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.8-3.1A7.5 7.5 0 1 1 20 11.5Z"></path><path d="M8.5 11.5h.01M12.5 11.5h.01M16.5 11.5h.01"></path></svg>
        <span>Tư vấn bao bì</span>
      </button>
      <section class="chat-panel" id="chatPanel" role="dialog" aria-label="Trợ lý bao bì E-PACK" aria-modal="false" hidden>
        <header class="chat-head">
          <div class="chat-brand"><span class="chat-brand-icon" aria-hidden="true">E</span><div><b>Trợ lý bao bì E-PACK</b><span class="chat-presence"><i></i> Online</span></div></div>
          <button class="icon-button chat-minimize" id="closeChat" type="button" aria-label="Thu nhỏ trò chuyện">−</button>
        </header>
        <div class="chat-messages" id="chatMessages" aria-live="polite" aria-relevant="additions text">
          <article class="chat-message-row assistant"><span class="chat-avatar" aria-hidden="true">E</span><div class="chat-message-content"><div class="chat-message">Xin chào! Mình có thể tư vấn chất liệu, thiết kế và báo giá bao bì E-PACK.</div></div></article>
        </div>
        <dialog class="chat-consent-dialog" id="chatOrderConsent" aria-labelledby="chatConsentTitle" aria-describedby="chatConsentDescription">
          <form method="dialog">
            <h2 id="chatConsentTitle">Cho phép tra cứu đơn hàng?</h2>
            <p id="chatConsentDescription">Trợ lý sẽ gửi mã đơn, sản phẩm, trạng thái thanh toán và tiến độ của các đơn thuộc tài khoản của bạn tới dịch vụ AI để trả lời. Không gửi thông tin liên hệ, địa chỉ, dữ liệu thanh toán chi tiết hoặc artwork.</p>
            <div class="chat-consent-actions">
              <button type="submit" value="deny">Không</button>
              <button type="submit" value="allow">Đồng ý</button>
            </div>
          </form>
        </dialog>
        <div class="chat-prompts" aria-label="Gợi ý câu hỏi nhanh"><button type="button">Mã giảm giá</button><button type="button">Tư vấn chất liệu</button><button type="button">Cách nhận báo giá</button></div>
        <form class="chat-form" id="chatForm"><label class="sr-only" for="chatInput">Nhập câu hỏi</label><input id="chatInput" autocomplete="off" placeholder="Nhập câu hỏi..." aria-label="Tin nhắn"><button type="submit" aria-label="Gửi tin nhắn">➤</button></form>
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

  function renderAccountControl() {
    const control = document.getElementById('accountControl');
    if (!control) return;
    const user = mockDb.getSession();
    if (!user) {
      const dashboardLink = document.getElementById('roleDashboardLink');
      if (dashboardLink) { dashboardLink.hidden = false; dashboardLink.href = 'account.html'; dashboardLink.textContent = 'Đơn hàng'; }
      control.innerHTML = '<a class="btn btn-outline btn-small desktop-link" href="register.html">Đăng ký</a><button class="btn btn-primary btn-small" id="openLogin" type="button">Đăng nhập</button>';
      return;
    }
    const dashboard = user.role === 'Admin' ? 'admin-dashboard.html' : user.role === 'Supplier' ? 'supplier-dashboard.html' : 'buyer-dashboard.html';
    const icon = user.role === 'Supplier' ? '🏭' : user.role === 'Admin' ? '🛡️' : '👤';
    const roleLabel = user.role === 'Admin' ? 'Quản trị viên' : user.role === 'Supplier' ? 'Nhà cung ứng' : 'Khách hàng cá nhân';
    const links = user.role === 'Admin'
    ? [['Quản lý thành viên','admin-dashboard.html#members'],['Hệ thống','admin-dashboard.html#system']]
      : user.role === 'Supplier'
        ? [['Sàn yêu cầu báo giá mới','supplier-dashboard.html#rfqs'],['Đơn hàng trúng thầu','supplier-dashboard.html#orders'],['Hồ sơ năng lực xưởng','supplier-dashboard.html#profile']]
        : [['Yêu cầu báo giá','buyer-dashboard.html#buyer-rfqs'],['Đơn hàng của tôi','buyer-dashboard.html#buyer-orders'],['Mẫu thiết kế đã lưu','buyer-dashboard.html#buyer-designs'],['Giỏ hàng bao bì','checkout.html']];
    const dashboardLink = document.getElementById('roleDashboardLink');
    if (dashboardLink) {
      dashboardLink.hidden = user.role !== 'Supplier';
      dashboardLink.href = dashboard;
      dashboardLink.textContent = user.role === 'Supplier' ? 'Dashboard xưởng' : 'Dashboard khách hàng';
    }
    control.innerHTML = `
      <details class="user-menu">
        <summary>${icon} ${escape(user.fullName)} · ${roleLabel} ▾</summary>
        <div class="user-menu-panel">
          ${links.map(([label,href])=>`<a href="${href}">${escape(label)}</a>`).join('')}
          <button type="button" id="logoutButton">Đăng xuất</button>
        </div>
      </details>`;
  }

  // ============================================================================
  // [FEATURE: CHỨC NĂNG ĐĂNG KÝ, ĐĂNG NHẬP & PHÂN QUYỀN GUEST]
  // [TECH-SPEC: Tạo login dialog, đăng nhập/đăng xuất role mock và chuyển về trang returnTo sau xác thực.]
  // [FILES-SYNC: frontend/register.html, frontend/checkout.html, frontend/js/businessRules/authRules.js, backend/src/routes/auth.js (đích)]
  // ============================================================================
  function mountAccountDialog() {
    if (document.getElementById('loginDialog')) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'modal login-modal';
    dialog.id = 'loginDialog';
    dialog.setAttribute('aria-labelledby','loginTitle');
    dialog.innerHTML = `
      <header class="modal-head"><h2 id="loginTitle">Đăng nhập E-PACK</h2><button class="icon-button" id="closeLogin" type="button" aria-label="Đóng">✕</button></header>
      <div class="modal-body">
        <form class="form-stack" id="loginForm">
          <label class="field"><span>Email hoặc tên đăng nhập</span><input id="loginEmail" autocomplete="username" required></label>
          <label class="field"><span>Mật khẩu</span><input id="loginPassword" type="password" autocomplete="current-password" required></label>
          <p class="muted small" id="loginError" role="alert" hidden></p>
          <button class="btn btn-primary" type="submit">Đăng nhập</button>
          <p class="muted small" style="margin:0">Chưa có tài khoản? <a class="link-green" href="register.html">Đăng ký tại đây</a></p>
        </form>
      </div>`;
    document.body.append(dialog);
    document.getElementById('closeLogin').addEventListener('click',()=>dialog.close());
    function roleLabel(role) {
      return role === 'Admin' ? 'Quản trị viên' : role === 'Supplier' ? 'Nhà cung ứng' : 'Khách hàng cá nhân';
    }
    document.getElementById('loginForm').addEventListener('submit',async event=>{
      event.preventDefault();
      const error = document.getElementById('loginError');
      try {
        const result = await window.EPackApiService.login(
          document.getElementById('loginEmail').value,
          document.getElementById('loginPassword').value
        );
        const user = result.user;
        mockDb.saveSession(user,result.token);
        renderAccountControl();
        dialog.close();
        toast(`Đăng nhập thành công với vai trò ${roleLabel(user.role)}.`);
        const returnTo = mockDb.consumeReturnTo();
        const targetPage = returnTo || location.pathname;
        const requiredRole = getRequiredRoleForPage(targetPage);
        if (requiredRole && requiredRole !== user.role) {
          window.location.replace(getDashboardPathForRole(user.role));
        } else if (returnTo) window.location.href = returnTo;
      } catch (loginError) {
        error.textContent = loginError.message;
        error.hidden = false;
      }
    });
    document.getElementById('accountControl')?.addEventListener('click',async event=>{
      if (event.target.closest('#openLogin')) {
        document.getElementById('loginForm').reset();
        document.getElementById('loginError').hidden = true;
        dialog.showModal();
      }

      if (event.target.closest('#logoutButton')) {
        mockDb.consumeReturnTo();
        mockDb.clearSession();
        window.location.replace('index.html');
      }
    });
  }

  function getRequiredRoleForPage(path) {
    const page = String(path || '').split(/[?#]/, 1)[0].split('/').pop();
    return page === 'admin-dashboard.html' || page === 'admin.html'
      ? 'Admin'
      : page === 'supplier-dashboard.html' ? 'Supplier'
        : page === 'buyer-dashboard.html' ? 'Customer' : '';
  }

  function getDashboardPathForRole(role) {
    return ({
      Admin: 'admin-dashboard.html',
      Supplier: 'supplier-dashboard.html',
      Customer: 'buyer-dashboard.html'
    })[role] || 'index.html';
  }

  function redirectToRegistration() {
    mockDb.setReturnTo(`${location.pathname.split('/').pop()}${location.search}${location.hash}`);
    toast('Vui lòng đăng ký hoặc đăng nhập để tiến hành thanh toán');
    window.setTimeout(() => { window.location.href = 'register.html'; },1200);
  }

  function enforcePageAccess() {
    const requiredRole = getRequiredRoleForPage(location.pathname);
    if (!requiredRole) return;
    const user = mockDb.getSession();
    if (user?.role === requiredRole) return;
    mockDb.setReturnTo(`${path}${location.search}${location.hash}`);
    window.location.replace('register.html?login=1');
  }

  // ============================================================================
  // [FEATURE: CHỨC NĂNG NGƯỜI XEM & TRANG CHỦ]
  // [TECH-SPEC: Tạo card danh mục/mẫu với giá tham khảo và link cấu hình; không xác nhận giá bán cuối.]
  // [FILES-SYNC: frontend/index.html, frontend/category.html, frontend/js/store.js, backend/src/routes/catalog.js (đích)]
  // ============================================================================
  function productCard(product, options) {
    const showDieline = options?.showDieline !== false;
    const featured = options?.featured === true;
    const priceUnit = featured ? ({box:'hộp',bag:'túi',tube:'tube',label:'nhãn'}[product.category] || 'sp') : 'sp';
    const dimensions = Array.isArray(product.dimensions) ? product.dimensions.join(' × ') : '';
    const pricing = store.pricing({productId:product.id,quantity:1000,config:{material:product.material,dimensions:product.dimensions,finish:product.finish}});
    const scale = pricing.unit / Math.max(1,product.price);
    const originalPrice = Math.round(product.originalPrice * scale);
    const saved = store.getWishlist().includes(product.id);
    return `<article class="product-card${showDieline?'':' product-card--no-dieline'}${featured?' product-card--featured':''}">
      <div class="product-image-wrap">
        <img class="product-image product-image-main" src="${escape(product.image)}" alt="${escape(product.name)}" loading="lazy">
        ${showDieline?`<img class="product-image product-image-dieline" src="${escape(dielineImages[product.category]||dielineImages.box)}" alt="" aria-hidden="true" loading="lazy">`:''}
        <span class="discount-badge">-${escape(product.discount)}%</span>
        <button class="favorite-btn" type="button" data-favorite="${escape(product.id)}" aria-label="Yêu thích ${escape(product.name)}" aria-pressed="${saved}">${saved?'♥':'♡'}</button>
      </div>
      <div class="product-copy">
        <span class="product-tag">${escape(categoryNames[product.category] || product.categoryName)}</span>
        <h3 class="product-title">${escape(product.name)}</h3>
        <div class="product-rating"><span aria-label="${escape(product.rating)} trên 5 sao">★ ${escape(product.rating)}</span> <span>(${escape(product.reviews)} đánh giá)</span></div>
        ${featured?`<p class="product-size">Kích thước gợi ý: ${escape(dimensions)} mm</p>`:''}
        <div class="product-price-row"><strong class="price-current">${featured?'Từ ':''}${money(pricing.unit)}/${priceUnit}</strong><span class="price-old">${money(originalPrice)}/${priceUnit}</span></div>
        <button class="btn btn-primary btn-small" type="button" data-view-product="${escape(product.id)}">${featured?'Tùy chỉnh ngay':'Xem chi tiết &amp; Tùy chỉnh'}</button>
      </div>
    </article>`;
  }

    function initMotionEffects() {
      const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const nav=document.querySelector('.site-nav');
      let scrollFrame=0;
      const updateNav=()=>{
        scrollFrame=0;
        nav?.classList.toggle('is-scrolled',window.scrollY>50);
      };
      const scheduleNavUpdate=()=>{
        if(!scrollFrame)scrollFrame=window.requestAnimationFrame(updateNav);
      };
      window.addEventListener('scroll',scheduleNavUpdate,{passive:true});
      updateNav();
      if(reducedMotion)return;

      document.body.classList.add('motion-ready');
      const revealSelector='.hero-content,.hero-visual,.hero-preview,.section-head,.flash-strip,.category-tile,.product-card,.how-it-works-step,.inspiration-card,.detail-layout>*,.tab-panel>.panel,.summary-card,.dashboard-card';
      const cardSelector='.category-tile,.product-card';
      const tiltEnabled=window.matchMedia('(hover: hover) and (pointer: fine)').matches;
      const observed=new WeakSet();
      const tilted=new WeakSet();
      const revealObserver='IntersectionObserver' in window?new IntersectionObserver(entries=>{
        entries.forEach(entry=>{
          if(!entry.isIntersecting)return;
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        });
      },{threshold:.12,rootMargin:'0px 0px -35px 0px'}):null;

      function setupTilt(card){
        if(!tiltEnabled||tilted.has(card))return;
        tilted.add(card);
        let frame=0,pending=null;
        card.addEventListener('pointermove',event=>{
          if(event.pointerType==='touch')return;
          const bounds=card.getBoundingClientRect();
          pending={
            x:(event.clientX-bounds.left)/bounds.width-.5,
            y:(event.clientY-bounds.top)/bounds.height-.5
          };
          if(frame)return;
          frame=window.requestAnimationFrame(()=>{
            frame=0;
            if(!pending)return;
            card.style.setProperty('--tilt-x',`${-pending.y*4}deg`);
            card.style.setProperty('--tilt-y',`${pending.x*4}deg`);
          });
        });
        card.addEventListener('pointerleave',()=>{
          pending=null;
          if(frame){window.cancelAnimationFrame(frame);frame=0;}
          card.style.setProperty('--tilt-x','0deg');
          card.style.setProperty('--tilt-y','0deg');
        });
      }

      function observeNode(node){
        if(node.nodeType!==Node.ELEMENT_NODE)return;
        if(node.matches(revealSelector))prepareReveal(node);
        node.querySelectorAll(revealSelector).forEach(prepareReveal);
        if(node.matches(cardSelector))setupTilt(node);
        node.querySelectorAll(cardSelector).forEach(setupTilt);
        if(node.matches('.product-card,.category-tile')){
          const group=node.parentElement?.closest('.product-grid,.category-tiles,.related-grid,.flash-products,.design-card-grid');
          if(group)node.style.setProperty('--reveal-delay',`${[...group.children].indexOf(node)*100}ms`);
        }
        node.querySelectorAll('.product-grid,.category-tiles,.related-grid,.flash-products,.design-card-grid').forEach(group=>{
          [...group.children].forEach((child,index)=>child.style.setProperty('--reveal-delay',`${index*100}ms`));
        });
      }

      function prepareReveal(element){
        element.classList.add('scroll-reveal');
        if(!revealObserver){element.classList.add('is-visible');return;}
        if(observed.has(element))return;
        observed.add(element);
        revealObserver.observe(element);
      }

      observeNode(document.body);
      const mutations=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(observeNode)));
      mutations.observe(document.body,{childList:true,subtree:true});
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

  // ============================================================================
  // [FEATURE: CHỨC NĂNG TRỢ LÝ AI HYBRID CHATBOT]
  // [TECH-SPEC: Gửi hội thoại qua chatService, render câu trả lời/action an toàn và báo lỗi khi tải service thất bại.]
  // [FILES-SYNC: frontend/js/app.js, frontend/js/chatService.js, frontend/js/apiService.js, backend/src/routes/chat.js (đích)]
  // ============================================================================
  function initChat() {
    const launcher = document.getElementById('chatLauncher');
    const panel = document.getElementById('chatPanel');
    if (!launcher || !panel) return;
    const messages = document.getElementById('chatMessages');
    const form = document.getElementById('chatForm');
    const input = document.getElementById('chatInput');
    const submit = form.querySelector('button[type="submit"]');
    const consentDialog = document.getElementById('chatOrderConsent');
    const history = [];
    let servicePromise;
    let sending = false;
    const actions = [
      {label:'🎨 Thiết kế từ đầu',href:'product-detail.html?id=box-1&studio=1'},
      {label:'📋 Xem mẫu nổi bật',href:'category.html'}
    ];
    const loadScript = src => new Promise((resolve,reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`Không tải được ${src}.`));
      document.head.append(script);
    });
    const getChatService = () => {
      if (!servicePromise) {
        servicePromise = (async() => {
          if (!window.EPackApiService) await loadScript('js/apiService.js');
          if (!window.EPackChatService) await loadScript('js/chatService.js');
          if (!window.EPackChatService?.sendMessage) throw new Error('Chat service chưa sẵn sàng.');
          return window.EPackChatService;
        })().catch(error => {
          servicePromise = null;
          throw error;
        });
      }
      return servicePromise;
    };
    const toggle = open => {
      const shouldOpen = typeof open === 'boolean' ? open : panel.hidden;
      panel.hidden = !shouldOpen;
      launcher.setAttribute('aria-expanded',String(shouldOpen));
      if (shouldOpen) input.focus();
    };
    const addMessage = (text,sender,messageActions=[],quota) => {
      const row = document.createElement('article');
      row.className = `chat-message-row ${sender}`;
      if (sender === 'assistant') {
        const avatar = document.createElement('span');
        avatar.className = 'chat-avatar';
        avatar.setAttribute('aria-hidden','true');
        avatar.textContent = 'E';
        row.append(avatar);
      }
      const content = document.createElement('div');
      content.className = 'chat-message-content';
      const bubble = document.createElement('div');
      bubble.className = `chat-message${sender==='user'?' user':''}`;
      bubble.textContent = text;
      content.append(bubble);
      if (sender === 'assistant' && quota && Number.isFinite(quota.remaining)) {
        const quotaStatus = document.createElement('small');
        quotaStatus.className = 'chat-quota-status';
        quotaStatus.textContent = `Còn ${quota.remaining}/${quota.limit} lượt AI hôm nay (giờ Việt Nam).`;
        content.append(quotaStatus);
      }
      if (sender === 'assistant' && messageActions.length) {
        const actionList = document.createElement('div');
        actionList.className = 'chat-actions';
        messageActions.forEach(action => {
          const link = document.createElement('a');
          link.href = action.href;
          link.className = 'chat-action-chip';
          link.textContent = action.label;
          actionList.append(link);
        });
        content.append(actionList);
      }
      row.append(content);
      messages.append(row);
      messages.scrollTop = messages.scrollHeight;
      return row;
    };
    const requestOrderStatusConsent = () => new Promise(resolve => {
      const onClose = () => resolve(consentDialog.returnValue === 'allow');
      consentDialog.addEventListener('close',onClose,{once:true});
      consentDialog.showModal();
    });
    const addTyping = () => {
      const row = document.createElement('article');
      row.className = 'chat-message-row assistant chat-typing';
      row.setAttribute('role','status');
      row.setAttribute('aria-label','Trợ lý đang nhập');
      row.innerHTML = '<span class="chat-avatar" aria-hidden="true">E</span><div class="chat-message"><i></i><i></i><i></i></div>';
      messages.append(row);
      messages.scrollTop = messages.scrollHeight;
      return row;
    };
    const send = async text => {
      const question = text.trim();
      if (!question || sending) return;
      sending = true;
      input.value = '';
      input.disabled = true;
      submit.disabled = true;
      addMessage(question,'user');
      history.push({role:'user',text:question});
      let typing = addTyping();
      try {
        const service = await getChatService();
        let includeOrderStatus = false;
        if (service.asksForOrderStatus(question)) {
          typing.remove();
          includeOrderStatus = await requestOrderStatusConsent();
          if (!includeOrderStatus) {
            history.pop();
            addMessage('Không sao. Mình sẽ không tra cứu hoặc gửi thông tin đơn hàng đi.', 'assistant');
            return;
          }
          typing = addTyping();
        }
        const response = await service.sendMessage(
          question,history.slice(0,-1),{includeOrderStatus}
        );
        typing.remove();
        addMessage(response.reply,'assistant',response.actions || [],response.quota);
        history.push({role:'assistant',text:response.reply});
        history.splice(0,Math.max(0,history.length-4));
      } catch (error) {
        console.error('E-PACK: Không thể tải hoặc gọi trợ lý bao bì.',error);
        typing.remove();
        addMessage('Mình có thể tư vấn bao bì E-PACK. Hiện chưa kết nối được trợ lý; hãy xem mẫu hoặc bắt đầu thiết kế rồi gửi yêu cầu báo giá cho xưởng.', 'assistant',actions);
      } finally {
        sending = false;
        input.disabled = false;
        submit.disabled = false;
        input.focus();
      }
    };
    launcher.addEventListener('click',() => toggle());
    document.getElementById('closeChat').addEventListener('click',() => toggle(false));
    form.addEventListener('submit',event => {event.preventDefault();void send(input.value);});
    panel.querySelector('.chat-prompts').addEventListener('click',event => {
      const button = event.target.closest('button');
      if (button) void send(button.textContent);
    });
  }

  function initGlobalActions() {
    document.addEventListener('submit',event => {
      const form = event.target.closest('#newsletterForm');
      if (!form) return;
      event.preventDefault();
      form.parentElement.querySelector('[data-newsletter-status]').textContent = 'Cảm ơn bạn đã đăng ký!';
      form.reset();
    });
    document.addEventListener('click',event => {
      const target = event.target.closest('a,button,input[type="submit"]');
      if (target && (target.matches('[data-accept-bid]') || /\b(thanh toán|đặt hàng ngay|chốt xưởng này|chọn xưởng này)\b/i.test(target.textContent || target.value || ''))) {
        if (!mockDb.getSession()) {
          event.preventDefault();
          event.stopImmediatePropagation();
          redirectToRegistration();
          return;
        }
      }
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
    document.addEventListener('submit',event=>{
      if (event.target.matches('#checkoutForm')) {
        if (!mockDb.getSession()) {
          event.preventDefault();
          event.stopImmediatePropagation();
          redirectToRegistration();
        }
      }
    },true);
    window.addEventListener('epack:store-change',event => {
      if (event.detail && event.detail.key === 'cart') updateCartCount();
    });
    window.addEventListener('storage',event => {
      if (event.key && event.key.startsWith('epack.marketplace.v1.')) {
        updateCartCount();
      }
    });
    window.addEventListener('epack:storage-error',() => toast('Không thể đồng bộ localStorage; dữ liệu hiện chỉ lưu trong tab này.',true));
    window.addEventListener('epack:integration-fallback',event => {
      if (event.detail?.module === 'rfq') {
        toast('Không kết nối được API RFQ; đang dùng dữ liệu mock trong trình duyệt.',true);
      }
    });
  }

  window.EPackUI = {escape,money,productCard,toast,categoryNames};
  mountSharedLayout();
  initMotionEffects();
  initGlobalActions();
  initChat();
  enforcePageAccess();
})();
