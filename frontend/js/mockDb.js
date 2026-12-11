(function () {
  const STORAGE_KEY = 'epack.marketplace.v1.users';
  const SESSION_KEY = 'epack.marketplace.v1.authSession';
  const RETURN_KEY = 'epack.marketplace.v1.authReturnTo';
  const MAX_USERS = 8;
  const seedUsers = [
    { id: 'member-customer-1', username: 'brand.demo@epack.vn', fullName: 'Cà Phê Mộc', email: 'brand.demo@epack.vn', phone: '0901234567', password: 'Epack@2026', role: 'Customer', createdAt: '2026-12-01T09:00:00.000Z' },
    { id: 'member-supplier-1', username: 'xuongin.saigon@epack.vn', fullName: 'Xưởng In Tân Bình', email: 'xuongin.saigon@epack.vn', phone: '0907654321', password: 'Supplier@2026', role: 'Supplier', businessInfo: { strengths: 'Hộp giấy, Túi giấy', monthlyCapacity: 50000 }, createdAt: '2026-12-02T09:00:00.000Z' },
    { id: 'member-customer-2', username: 'linh@example.vn', fullName: 'Linh Nguyễn', email: 'linh@example.vn', phone: '0912345678', password: '123456', role: 'Customer', createdAt: '2026-12-03T09:00:00.000Z' },
    { id: 'member-supplier-2', username: 'xuong.dongnai@example.vn', fullName: 'Bao Bì Đồng Nai', email: 'xuong.dongnai@example.vn', phone: '0987654321', password: '123456', role: 'Supplier', businessInfo: { strengths: 'Hộp quà, Bao bì thực phẩm', monthlyCapacity: 30000 }, createdAt: '2026-12-04T09:00:00.000Z' }
  ];

  function readUsers() {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      writeUsers(seedUsers);
      return seedUsers.map(user => ({ ...user, businessInfo: user.businessInfo ? { ...user.businessInfo } : undefined }));
    }
    const users = JSON.parse(raw);
    if (!Array.isArray(users) || users.length > MAX_USERS || users.some(user => !user.id || !['Customer', 'Supplier'].includes(user.role))) {
      throw new Error('Dữ liệu thành viên trong Mock DB không hợp lệ.');
    }
    return users;
  }

  function writeUsers(users) {
    if (!Array.isArray(users) || users.length > MAX_USERS) throw new Error('Không thể lưu thêm tài khoản vào Mock DB.');
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(users));
    window.dispatchEvent(new CustomEvent('epack:users-change', { detail: { users } }));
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
      ...(input.role === 'Supplier' ? { businessInfo: { strengths: String(input.businessInfo.strengths).trim() } } : {}),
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

  function deleteUser(id) {
    const users = getUsers();
    const remaining = users.filter(user => user.id !== id);
    if (remaining.length === users.length) throw new Error('Không tìm thấy thành viên cần xóa.');
    writeUsers(remaining);
    if (getSession()?.id === id) clearSession();
  }

  function saveSession(user) {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ id: user.id, role: user.role }));
    window.dispatchEvent(new CustomEvent('epack:auth-change'));
  }

  function getSession() {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (session.id === 'admin' && session.role === 'Admin') {
      return { id: 'admin', username: 'admin', fullName: 'Quản trị viên E-PACK', email: 'admin', role: 'Admin' };
    }
    const user = getUsers().find(item => item.id === session.id && item.role === session.role);
    if (!user) {
      clearSession();
      return null;
    }
    return user;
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

  window.EPackMockDb = { MAX_USERS, getUsers, createUser, updateUser, deleteUser, saveSession, getSession, clearSession, setReturnTo, consumeReturnTo };
})();
