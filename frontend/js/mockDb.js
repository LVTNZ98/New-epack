(function () {
  // ============================================================================
  // [FEATURE: CHỨC NĂNG ĐĂNG KÝ, ĐĂNG NHẬP & PHÂN QUYỀN GUEST]
  // [TECH-SPEC: Sandbox lưu user/session và giữ ID lịch sử; Express thay thế bằng users/status, password hash và JWT.]
  // [FILES-SYNC: frontend/register.html, frontend/js/businessRules/authRules.js, backend/src/routes/auth.js (đích)]
  // ============================================================================
  const STORAGE_KEY = 'epack.marketplace.v1.users';
  const DESIGNS_STORAGE_KEY = 'epack.marketplace.v1.saved_designs';
  const LEGACY_DESIGNS_STORAGE_KEY = 'epack.marketplace.v1.designs';
  const VOUCHER_STATE_KEY = 'epack.marketplace.v1.voucherState';
  const PAYMENT_STATE_KEY = 'epack.marketplace.v1.payments';
  const MERCHANT_PAYMENT_PROFILE_KEY = 'epack.marketplace.v1.merchantPaymentProfile';
  const WORKSHOP_PRODUCTS_KEY = 'epack.marketplace.v1.workshopProducts';
  const SESSION_KEY = 'epack.marketplace.v1.authSession';
  const RETURN_KEY = 'epack.marketplace.v1.authReturnTo';
  const MAX_USERS = 8;
  const DEFAULT_MERCHANT_PAYMENT_PROFILE = {
    businessName: 'Công ty TNHH Thương mại E-PACK Việt Nam',
    representativeName: 'Nguyễn Văn A',
    contactEmail: 'contact@epack.vn',
    contactPhone: '19006868',
    bankName: 'Ngân hàng DEMO',
    accountHolder: 'E-PACK VIET NAM',
    accountNumber: '000000000000'
  };
  const seedUsers = [
    { id: 'member-customer-1', username: 'brand.demo@epack.vn', fullName: 'Cà Phê Mộc', email: 'brand.demo@epack.vn', phone: '0901234567', password: 'Epack@2026', role: 'Customer', status: 'active', createdAt: '2026-12-01T09:00:00.000Z' },
    { id: 'member-supplier-1', username: 'xuongin.saigon@epack.vn', fullName: 'Xưởng In Tân Bình', email: 'xuongin.saigon@epack.vn', phone: '0907654321', password: 'Supplier@2026', role: 'Supplier', status: 'active', businessInfo: { workshopId: 'member-supplier-1', strengths: 'Hộp giấy, Túi giấy', monthlyCapacity: 50000, machines: 'Máy in Offset, Máy in Kỹ thuật số', isVerified: true, shortDescription: '', portfolioFileUrl: '', portfolioFileName: '', portfolioUpdatedAt: '' }, createdAt: '2026-12-02T09:00:00.000Z' },
    { id: 'member-customer-2', username: 'linh@example.vn', fullName: 'Linh Nguyễn', email: 'linh@example.vn', phone: '0912345678', password: '123456', role: 'Customer', status: 'active', createdAt: '2026-12-03T09:00:00.000Z' },
    { id: 'member-supplier-2', username: 'xuong.dongnai@example.vn', fullName: 'Bao Bì Đồng Nai', email: 'xuong.dongnai@example.vn', phone: '0987654321', password: '123456', role: 'Supplier', status: 'active', businessInfo: { workshopId: 'member-supplier-2', strengths: 'Hộp quà, Bao bì thực phẩm', monthlyCapacity: 30000, machines: 'Máy in Offset', isVerified: true, shortDescription: '', portfolioFileUrl: '', portfolioFileName: '', portfolioUpdatedAt: '' }, createdAt: '2026-12-04T09:00:00.000Z' }
  ];

  const isActiveUser = user => user.status !== 'inactive';

  function readUsers() {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      writeUsers(seedUsers);
      return seedUsers.map(user => ({ ...user, businessInfo: user.businessInfo ? { ...user.businessInfo } : undefined }));
    }
    const users = JSON.parse(raw);
    if (!Array.isArray(users) || users.filter(isActiveUser).length > MAX_USERS
      || users.some(user => !user.id || !['Customer', 'Supplier'].includes(user.role)
        || (user.status !== undefined && !['active', 'inactive'].includes(user.status)))) {
      throw new Error('Dữ liệu thành viên trong Mock DB không hợp lệ.');
    }
    return users;
  }

  function writeUsers(users) {
    if (!Array.isArray(users) || users.filter(isActiveUser).length > MAX_USERS) throw new Error('Không thể lưu thêm tài khoản vào Mock DB.');
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(users));
    window.dispatchEvent(new CustomEvent('epack:users-change', { detail: { users } }));
  }

  // ============================================================================
  // [FEATURE: CHỨC NĂNG VOUCHER & TÍNH GIÁ]
  // [TECH-SPEC: Mock ghi usage/remaining; Express cần transaction nguyên tử trên vouchers và voucher_usages.]
  // [FILES-SYNC: frontend/js/businessRules/voucherRules.js, frontend/checkout.html, backend/src/services/voucherService.js (đích)]
  // ============================================================================
  function readVoucherState() {
    const raw = window.localStorage.getItem(VOUCHER_STATE_KEY);
    if (raw === null) return {};
    const state = JSON.parse(raw);
    if (!state || typeof state !== 'object' || Array.isArray(state)) {
      throw new Error('Dữ liệu lượt dùng voucher trong Mock DB không hợp lệ.');
    }
    return state;
  }

  function getVoucherUsage(code, userId) {
    const campaignState = readVoucherState()[String(code).toUpperCase()];
    return Number(campaignState?.usages?.[String(userId)] || 0);
  }

  function getVoucherRemaining(code, initialQuantity) {
    const campaignState = readVoucherState()[String(code).toUpperCase()];
    return campaignState && campaignState.remainingQuantity !== undefined
      ? Number(campaignState.remainingQuantity)
      : Number(initialQuantity);
  }

  function consumeVoucherUsage(code, userId, initialQuantity, maxPerUser) {
    const normalizedCode = String(code).toUpperCase();
    const normalizedUserId = String(userId);
    const state = readVoucherState();
    const campaignState = state[normalizedCode] || {
      remainingQuantity: Number(initialQuantity),
      usages: {}
    };
    if (campaignState.remainingQuantity === undefined) campaignState.remainingQuantity = Number(initialQuantity);
    if (!campaignState.usages) campaignState.usages = {};
    const usageCount = Number(campaignState.usages[normalizedUserId] || 0);
    if (campaignState.remainingQuantity <= 0) throw new Error('Voucher đã hết lượt phát hành.');
    if (usageCount >= Number(maxPerUser)) throw new Error('Bạn đã sử dụng hết số lượt của voucher này.');
    campaignState.remainingQuantity -= 1;
    campaignState.usages[normalizedUserId] = usageCount + 1;
    state[normalizedCode] = campaignState;
    window.localStorage.setItem(VOUCHER_STATE_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent('epack:voucher-usage-change', { detail: { code: normalizedCode, userId: normalizedUserId } }));
    return campaignState.remainingQuantity;
  }

  function readPayments() {
    const raw = window.localStorage.getItem(PAYMENT_STATE_KEY);
    if (raw === null) return [];
    const payments = JSON.parse(raw);
    if (!Array.isArray(payments) || payments.some(payment =>
      !payment || typeof payment.transactionRef !== 'string' || !Number.isFinite(Number(payment.amount))
    )) {
      throw new Error('Dữ liệu thanh toán trong Mock DB không hợp lệ.');
    }
    return payments;
  }

  function writePayments(payments) {
    if (!Array.isArray(payments)) throw new Error('Danh sách thanh toán không hợp lệ.');
    window.localStorage.setItem(PAYMENT_STATE_KEY, JSON.stringify(payments));
    window.dispatchEvent(new CustomEvent('epack:payments-change', { detail: { payments } }));
  }

  function getMerchantPaymentProfile() {
    const raw = window.localStorage.getItem(MERCHANT_PAYMENT_PROFILE_KEY);
    if (raw === null) return { ...DEFAULT_MERCHANT_PAYMENT_PROFILE };
    const profile = JSON.parse(raw);
    if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
      throw new Error('Hồ sơ thanh toán E-PACK trong Mock DB không hợp lệ.');
    }
    return { ...DEFAULT_MERCHANT_PAYMENT_PROFILE, ...profile };
  }

  function saveMerchantPaymentProfile(input = {}) {
    window.EPackAuthRules.requireRole(getSession(), ['Admin']);
    const profile = Object.fromEntries(Object.keys(DEFAULT_MERCHANT_PAYMENT_PROFILE).map(key => [
      key,
      String(input[key] || '').trim()
    ]));
    if (Object.values(profile).some(value => !value)) {
      throw new Error('Vui lòng nhập đầy đủ hồ sơ E-PACK mẫu.');
    }
    profile.accountHolder = profile.accountHolder.toUpperCase();
    profile.accountNumber = profile.accountNumber.replace(/[\s-]/g, '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.contactEmail)) {
      throw new Error('Email liên hệ của E-PACK không hợp lệ.');
    }
    if (!/^[0-9+(). -]{7,32}$/.test(profile.contactPhone)) {
      throw new Error('Số điện thoại liên hệ của E-PACK không hợp lệ.');
    }
    if (!/^\d{6,32}$/.test(profile.accountNumber)) {
      throw new Error('Số tài khoản mẫu cần có từ 6 đến 32 chữ số.');
    }
    window.localStorage.setItem(MERCHANT_PAYMENT_PROFILE_KEY, JSON.stringify(profile));
    return profile;
  }

  function getSavedDesigns() {
    const raw = window.localStorage.getItem(DESIGNS_STORAGE_KEY)
      ?? window.localStorage.getItem(LEGACY_DESIGNS_STORAGE_KEY);
    if (raw === null) return [];
    const designs = JSON.parse(raw);
    if (!Array.isArray(designs)) throw new Error('Dữ liệu thiết kế đã lưu trong Mock DB không hợp lệ.');
    const userId = getSession()?.id || 'guest';
    return designs.filter(design => design.userId === userId);
  }

  function saveSavedDesign(design) {
    if (!design || typeof design !== 'object' || !String(design.productId || '').trim()) {
      throw new Error('Thông tin thiết kế cần lưu không hợp lệ.');
    }
    const withoutBlobUrls = value => typeof value === 'string' && value.startsWith('blob:') ? '' : value;
    const config = { ...(design.config || {}) };
    ['logoUrl', 'artworkFileUrl'].forEach(key => { config[key] = withoutBlobUrls(config[key]); });
    const { logoThumbnailUrl = '', artworkThumbnailUrl = '', ...designFields } = design;
    const previewImageUrl = String(artworkThumbnailUrl || config.artworkThumbnailUrl
      || logoThumbnailUrl || config.logoThumbnailUrl || '');
    delete config.logoThumbnailUrl;
    delete config.artworkThumbnailUrl;
    const saved = {
      id: String(design.id || `design-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
      ...designFields,
      userId: getSession()?.id || 'guest',
      logoThumbnailUrl: String(logoThumbnailUrl || ''),
      artworkThumbnailUrl: String(artworkThumbnailUrl || ''),
      artworkFileUrl: withoutBlobUrls(design.artworkFileUrl || config.artworkFileUrl || ''),
      previewImageUrl,
      config,
      createdAt: design.createdAt || new Date().toISOString().slice(0, 10)
    };
    const designs = [saved, ...getSavedDesigns()].slice(0, 30);
    window.localStorage.setItem(DESIGNS_STORAGE_KEY, JSON.stringify(designs));
    window.dispatchEvent(new CustomEvent('epack:store-change', { detail: { key: 'designs', value: designs } }));
    return saved;
  }

  function getWorkshopProfile(workshopId) {
    const session = getSession();
    if (session?.role === 'Supplier'
      && String(session.businessInfo?.workshopId || session.id) === String(workshopId)) {
      return { ...(session.businessInfo || {}), workshopId: String(workshopId), userId: session.id };
    }
    const user = getUsers().find(item => item.role === 'Supplier'
      && String(item.businessInfo?.workshopId || item.id) === String(workshopId));
    if (!user) throw new Error('Không tìm thấy hồ sơ xưởng.');
    return { ...(user.businessInfo || {}), workshopId: String(workshopId), userId: user.id };
  }

  function saveWorkshopProfile(workshopId, profile) {
    const session = getSession();
    window.EPackAuthRules.requireRole(session, ['Supplier']);
    if (String(session.businessInfo?.workshopId || session.id) !== String(workshopId)) {
      throw new Error('Bạn không có quyền cập nhật hồ sơ của xưởng khác.');
    }
    const users = getUsers();
    const index = users.findIndex(user => user.id === session.id && user.role === 'Supplier');
    if (index < 0) throw new Error('Không tìm thấy tài khoản xưởng đang đăng nhập.');
    const fields = ['strengths', 'monthlyCapacity', 'machines', 'notes', 'shortDescription',
      'portfolioFileUrl', 'portfolioFileName', 'portfolioUpdatedAt'];
    const businessInfo = { ...users[index].businessInfo, workshopId: String(workshopId) };
    fields.forEach(key => {
      if (key === 'monthlyCapacity') businessInfo[key] = Math.max(0, Number(profile[key]) || 0);
      else if (profile[key] !== undefined) businessInfo[key] = String(profile[key] || '').trim();
    });
    users[index] = { ...users[index], businessInfo };
    writeUsers(users);
    return { ...businessInfo, userId: session.id };
  }

  function getWorkshopPaymentInfo(workshopId) {
    const user = getUsers().find(item => item.role === 'Supplier'
      && String(item.businessInfo?.workshopId || item.id) === String(workshopId));
    const paymentInfo = user?.businessInfo?.paymentInfo || {};
    return {
      bankName: String(paymentInfo.bankName || ''),
      accountHolder: String(paymentInfo.accountHolder || ''),
      accountNumber: String(paymentInfo.accountNumber || ''),
      branch: String(paymentInfo.branch || '')
    };
  }

  function saveWorkshopPaymentInfo(workshopId, input = {}) {
    const session = getSession();
    window.EPackAuthRules.requireRole(session, ['Supplier']);
    if (String(session.businessInfo?.workshopId || session.id) !== String(workshopId)) {
      throw new Error('Bạn không có quyền cập nhật thông tin thanh toán của xưởng khác.');
    }
    const bankName = String(input.bankName || '').trim();
    const accountHolder = String(input.accountHolder || '').trim().toUpperCase();
    const accountNumber = String(input.accountNumber || '').replace(/[\s-]/g, '');
    const branch = String(input.branch || '').trim();
    const hasAnyField = bankName || accountHolder || accountNumber || branch;
    if (accountNumber && !/^\d{6,32}$/.test(accountNumber)) {
      throw new Error('Số tài khoản cần có từ 6 đến 32 chữ số.');
    }
    if (hasAnyField && (!bankName || !accountHolder || !accountNumber)) {
      throw new Error('Vui lòng nhập đủ tên ngân hàng, chủ tài khoản và số tài khoản.');
    }
    const users = getUsers();
    const index = users.findIndex(user => user.id === session.id && user.role === 'Supplier');
    if (index < 0) throw new Error('Không tìm thấy tài khoản nhà cung cấp.');
    users[index] = {
      ...users[index],
      businessInfo: {
        ...users[index].businessInfo,
        paymentInfo: { bankName, accountHolder, accountNumber, branch }
      }
    };
    writeUsers(users);
    return { bankName, accountHolder, accountNumber, branch };
  }

  function readWorkshopProducts() {
    const raw = window.localStorage.getItem(WORKSHOP_PRODUCTS_KEY);
    if (raw === null) return [];
    const products = JSON.parse(raw);
    if (!Array.isArray(products)) throw new Error('Danh sách sản phẩm của xưởng không hợp lệ.');
    return products;
  }

  function writeWorkshopProducts(products) {
    window.localStorage.setItem(WORKSHOP_PRODUCTS_KEY, JSON.stringify(products));
    window.dispatchEvent(new CustomEvent('epack:store-change', {
      detail: { key: 'workshop-products', value: products }
    }));
  }

  function getSupplierProducts(workshopId) {
    const categories = (window.EPackStore?.getCategories() || []).map(category => ({
      id: category.key,
      slug: category.key,
      name: category.name
    }));
    return {
      workshopId: String(workshopId),
      categories,
      products: readWorkshopProducts()
        .filter(product => String(product.workshopId) === String(workshopId))
        .sort((left, right) => String(right.id).localeCompare(String(left.id)))
    };
  }

  function normalizeMockSupplierProduct(input = {}) {
    const name = String(input.name || '').trim();
    const material = String(input.material || '').trim();
    const description = String(input.description || '').trim();
    const dimensions = Array.isArray(input.dimensions) ? input.dimensions.map(Number) : [];
    const minOrderQty = Number(input.minOrderQty);
    if (!name || name.length > 160) throw new Error('Tên sản phẩm là bắt buộc và tối đa 160 ký tự.');
    if (material.length > 100) throw new Error('Chất liệu không được vượt quá 100 ký tự.');
    if (dimensions.length < 1 || dimensions.length > 3
      || dimensions.some(value => !Number.isFinite(value) || value <= 0)) {
      throw new Error('Kích thước cần có từ 1 đến 3 số dương hợp lệ.');
    }
    if (!Number.isSafeInteger(minOrderQty) || minOrderQty <= 0) {
      throw new Error('Số lượng đặt tối thiểu phải là số nguyên dương.');
    }
    if (description.length > 1000) throw new Error('Mô tả sản phẩm không được vượt quá 1000 ký tự.');
    return {
      categorySlug: String(input.categorySlug || '').trim(),
      name,
      material,
      dimensions,
      minOrderQty,
      description,
      isActive: input.isActive !== false
    };
  }

  function createSupplierProduct(workshopId, input = {}) {
    const product = normalizeMockSupplierProduct(input);
    if (!getSupplierProducts(workshopId).categories.some(category => category.slug === product.categorySlug)) {
      throw new Error('Danh mục sản phẩm không hợp lệ.');
    }
    const products = readWorkshopProducts();
    const created = {
      id: `workshop-product-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      supplierId: String(workshopId),
      workshopId: String(workshopId),
      productCode: `SUP-${String(workshopId)}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      ...product,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    products.push(created);
    writeWorkshopProducts(products);
    return created;
  }

  function updateSupplierProduct(workshopId, productId, input = {}) {
    const product = normalizeMockSupplierProduct(input);
    if (!getSupplierProducts(workshopId).categories.some(category => category.slug === product.categorySlug)) {
      throw new Error('Danh mục sản phẩm không hợp lệ.');
    }
    const products = readWorkshopProducts();
    const index = products.findIndex(item =>
      String(item.id) === String(productId) && String(item.workshopId) === String(workshopId)
    );
    if (index < 0) throw new Error('Không tìm thấy sản phẩm thuộc xưởng của bạn.');
    products[index] = { ...products[index], ...product, updatedAt: new Date().toISOString() };
    writeWorkshopProducts(products);
    return products[index];
  }

  function createPayment(payment) {
    if (!payment || !String(payment.orderId || '').trim()
      || !String(payment.transactionRef || '').trim()
      || !Number.isFinite(Number(payment.amount)) || Number(payment.amount) <= 0) {
      throw new Error('Thông tin giao dịch thanh toán không hợp lệ.');
    }
    const payments = readPayments();
    if (payments.some(item => item.orderId === String(payment.orderId) && item.status === 'pending')) {
      throw new Error('Đơn hàng đang có một giao dịch thanh toán cần xử lý.');
    }
    if (payments.some(item => item.transactionRef === payment.transactionRef)) {
      throw new Error('Mã giao dịch thanh toán đã tồn tại.');
    }
    const created = {
      id: `payment-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      paymentCode: `PAY-${Date.now()}`,
      orderId: String(payment.orderId),
      orderCode: String(payment.orderCode || payment.orderId),
      method: payment.provider,
      paymentType: payment.paymentType,
      amount: Number(payment.amount),
      status: 'pending',
      transactionRef: String(payment.transactionRef),
      paidAt: null,
      createdAt: new Date().toISOString()
    };
    payments.unshift(created);
    writePayments(payments);
    return { ...created };
  }

  function getPaymentByRef(transactionRef) {
    const reference = String(transactionRef || '');
    const payment = readPayments().find(item => item.transactionRef === reference);
    return payment ? { ...payment } : null;
  }

  function getPendingPaymentForOrder(orderId) {
    const payment = readPayments().find(item =>
      item.orderId === String(orderId) && item.status === 'pending'
    );
    return payment ? { ...payment } : null;
  }

  function hasPendingPaymentForOrder(orderId) {
    return readPayments().some(payment => payment.orderId === String(orderId) && payment.status === 'pending');
  }

  function updatePaymentStatus(transactionRef, status, paidAt = null) {
    if (!['paid', 'failed'].includes(status)) throw new Error('Trạng thái thanh toán không hợp lệ.');
    const payments = readPayments();
    const payment = payments.find(item => item.transactionRef === String(transactionRef));
    if (!payment) throw new Error('Không tìm thấy giao dịch thanh toán.');
    if (payment.status !== 'pending') throw new Error('Giao dịch này đã được xử lý.');
    payment.status = status;
    payment.paidAt = status === 'paid' ? (paidAt || new Date().toISOString()) : null;
    writePayments(payments);
    return { ...payment };
  }

  function getUsers() {
    try {
      return readUsers();
    } catch (error) {
      console.error('E-PACK: Không thể đọc Mock DB tài khoản.', error);
      throw error;
    }
  }

  function createUser(input) {
    const users = getUsers();
    window.EPackAuthRules.validateRegistration(input, users);
    const user = {
      id: `member-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      username: String(input.email).trim(),
      fullName: String(input.fullName).trim(),
      email: String(input.email).trim(),
      phone: String(input.phone).trim(),
      password: String(input.password),
      role: input.role,
      status: 'active',
      ...(input.role === 'Supplier' ? {
        businessInfo: {
          strengths: String(input.businessInfo.strengths).trim(),
          shortDescription: '',
          portfolioFileUrl: '',
          portfolioUpdatedAt: ''
        }
      } : {}),
      createdAt: new Date().toISOString()
    };
    writeUsers([...users, user]);
    return user;
  }

  function updateUser(id, changes) {
    const users = getUsers();
    const index = users.findIndex(user => user.id === id);
    if (index < 0) throw new Error('Không tìm thấy thành viên cần cập nhật.');
    const updated = { ...users[index], ...changes };
    if (updated.role !== 'Supplier') delete updated.businessInfo;
    users[index] = updated;
    writeUsers(users);
    return updated;
  }

  function deactivateUser(id) {
    const users = getUsers();
    const index = users.findIndex(user => user.id === id);
    if (index < 0) throw new Error('Không tìm thấy thành viên cần vô hiệu hóa.');
    if (!isActiveUser(users[index])) throw new Error('Thành viên này đã bị vô hiệu hóa.');
    users[index] = { ...users[index], status: 'inactive' };
    writeUsers(users);
    if (getSession()?.id === id) clearSession();
    return users[index];
  }

  function saveSession(user, token = '') {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({
      id: user.id,
      role: user.role,
      ...(token ? { token, user } : {})
    }));
    window.dispatchEvent(new CustomEvent('epack:auth-change'));
  }

  function getSession() {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (session.token && session.user) return session.user;
    if (session.id === 'admin' && session.role === 'Admin') {
      return { id: 'admin', username: 'admin', fullName: 'Quản trị viên E-PACK', email: 'admin', role: 'Admin' };
    }
    const user = getUsers().find(item => isActiveUser(item) && item.id === session.id && item.role === session.role);
    if (!user) {
      clearSession();
      return null;
    }
    return user;
  }

  function getAccessToken() {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return '';
    try {
      const session = JSON.parse(raw);
      return typeof session.token === 'string' ? session.token : '';
    } catch (error) {
      console.error('E-PACK: Không thể đọc access token trong session.', error);
      clearSession();
      return '';
    }
  }

  function clearSession() {
    window.localStorage.removeItem(SESSION_KEY);
    window.dispatchEvent(new CustomEvent('epack:auth-change'));
  }

  function setReturnTo(value) {
    if (value) window.sessionStorage.setItem(RETURN_KEY, value);
  }

  function consumeReturnTo() {
    const value = window.sessionStorage.getItem(RETURN_KEY);
    window.sessionStorage.removeItem(RETURN_KEY);
    return value;
  }

  window.EPackMockDb = {
    MAX_USERS, getUsers, createUser, updateUser, deactivateUser, deleteUser: deactivateUser, saveSession, getSession, getAccessToken, clearSession, setReturnTo, consumeReturnTo,
    getVoucherUsage, getVoucherRemaining, consumeVoucherUsage,
    getMerchantPaymentProfile, saveMerchantPaymentProfile,
    createPayment, getPaymentByRef, getPendingPaymentForOrder, hasPendingPaymentForOrder,
    updatePaymentStatus, getSavedDesigns, saveSavedDesign,
    getWorkshopProfile, saveWorkshopProfile, getWorkshopPaymentInfo, saveWorkshopPaymentInfo,
    getSupplierProducts, createSupplierProduct, updateSupplierProduct
  };
})();
