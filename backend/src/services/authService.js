const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const jwt = require('jsonwebtoken');
const { ROLE_NAMES } = require('../middleware/auth');

const BCRYPT_ROUNDS = 12;
const MAX_ACTIVE_MEMBERS = 8;
const pbkdf2 = promisify(crypto.pbkdf2);

async function verifyAspNetIdentityPassword(password, encodedHash) {
  if (typeof encodedHash !== 'string') return false;
  const hash = Buffer.from(encodedHash, 'base64');
  if (hash.toString('base64') !== encodedHash || hash.length < 13 || hash[0] !== 1) return false;

  const prf = hash.readUInt32BE(1);
  const digest = ({ 0: 'sha1', 1: 'sha256', 2: 'sha512' })[prf];
  const iterations = hash.readUInt32BE(5);
  const saltLength = hash.readUInt32BE(9);
  if (!digest || iterations < 1 || iterations > 1_000_000 || saltLength < 16 || saltLength > 64) return false;

  const subkeyLengthOffset = 13 + saltLength;
  const subkeyOffset = subkeyLengthOffset;
  const subkeyLength = hash.length - subkeyOffset;
  if (subkeyLength < 16 || subkeyLength > 64 || hash.length !== subkeyOffset + subkeyLength) return false;

  const salt = hash.subarray(13, subkeyLengthOffset);
  const expectedSubkey = hash.subarray(subkeyOffset);
  const actualSubkey = await pbkdf2(password, salt, iterations, subkeyLength, digest);
  return crypto.timingSafeEqual(actualSubkey, expectedSubkey);
}

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function publicUser(user, workshop = null) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    fullName: user.full_name,
    phone: user.phone || '',
    companyName: user.company_name || '',
    role: ROLE_NAMES[user.role],
    status: user.status,
    ...(workshop ? {
      businessInfo: {
        workshopId: workshop.id,
        strengths: workshop.short_description || '',
        monthlyCapacity: workshop.monthly_capacity,
        machines: workshop.machine_specs || '',
        isVerified: Boolean(workshop.is_verified),
        portfolioFileUrl: workshop.portfolio_file_url || '',
        portfolioUpdatedAt: workshop.portfolio_updated_at || ''
      }
    } : {})
  };
}

function ensureTermsAcceptanceColumns(db) {
  const columns = new Set(db.prepare('PRAGMA table_info(users)').all().map(column => column.name));
  if (!columns.has('terms_version')) db.exec('ALTER TABLE users ADD COLUMN terms_version TEXT');
  if (!columns.has('terms_accepted_at')) db.exec('ALTER TABLE users ADD COLUMN terms_accepted_at TEXT');
}

function createAuthService({ db, jwtSecret, siteContentService }) {
  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters.');
  }
  if (!siteContentService) throw new Error('siteContentService is required.');
  ensureTermsAcceptanceColumns(db);

  const selectUser = db.prepare('SELECT * FROM users WHERE id = ?');
  const selectWorkshop = db.prepare('SELECT * FROM print_workshops WHERE user_id = ?');
  const insertCustomer = db.prepare(`
    INSERT INTO users
      (username, email, password_hash, full_name, phone, company_name, role, status, terms_version, terms_accepted_at)
    VALUES (@username, @email, @passwordHash, @fullName, @phone, @companyName, 'CUSTOMER', 'active', @termsVersion, @termsAcceptedAt)
  `);
  const insertSupplier = db.prepare(`
    INSERT INTO users
      (username, email, password_hash, full_name, phone, company_name, role, status, terms_version, terms_accepted_at)
    VALUES (@username, @email, @passwordHash, @fullName, @phone, @companyName, 'WORKSHOP', 'active', @termsVersion, @termsAcceptedAt)
  `);
  const insertWorkshop = db.prepare(`
    INSERT INTO print_workshops
      (user_id, workshop_name, supported_categories_json, monthly_capacity, machine_specs,
       is_verified, contact_email, hotline, short_description)
    VALUES (?, ?, '[]', ?, ?, 0, ?, ?, ?)
  `);

  function issueToken(user) {
    const token = jwt.sign(
      { role: ROLE_NAMES[user.role] },
      jwtSecret,
      { algorithm: 'HS256', subject: String(user.id), expiresIn: '8h' }
    );
    return { token, user: publicUser(user, user.role === 'WORKSHOP' ? selectWorkshop.get(user.id) : null) };
  }

  async function login(identifier, password) {
    const normalized = normalizeEmail(identifier);
    if (!normalized || typeof password !== 'string' || password.length === 0) {
      throw Object.assign(new Error('Email/tên đăng nhập hoặc mật khẩu không chính xác.'), { status: 401 });
    }
    const user = db.prepare(`
      SELECT * FROM users
      WHERE lower(username) = ? OR lower(email) = ?
      LIMIT 1
    `).get(normalized, normalized);
    let passwordMatches = false;
    let shouldRehash = false;
    if (user && /^\$2[aby]\$/.test(user.password_hash)) {
      passwordMatches = await bcrypt.compare(password, user.password_hash);
    } else if (user) {
      passwordMatches = await verifyAspNetIdentityPassword(password, user.password_hash);
      shouldRehash = passwordMatches;
    } else {
      await bcrypt.compare(password, '$2b$12$C6UzMDM.H6dfI/f/IKcEe.9Oj7V8Oqb7C1gM2k/Kt0Nzn8f9zO2Xm');
    }
    if (!user || !passwordMatches || user.status !== 'active') {
      throw Object.assign(new Error('Email/tên đăng nhập hoặc mật khẩu không chính xác.'), { status: 401 });
    }
    if (shouldRehash) {
      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
      db.prepare(`
        UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND password_hash = ?
      `).run(passwordHash, user.id, user.password_hash);
    }
    return issueToken(user);
  }

  async function register(input = {}) {
    const fullName = String(input.fullName || '').trim();
    const email = normalizeEmail(input.email);
    const phone = String(input.phone || '').trim();
    const password = input.password;
    const requestedRole = input.role;
    const businessInfo = input.businessInfo && typeof input.businessInfo === 'object'
      ? input.businessInfo
      : {};
    if (!fullName) throw Object.assign(new Error('Vui lòng nhập họ tên hoặc tên doanh nghiệp.'), { status: 400 });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Object.assign(new Error('Vui lòng nhập email hợp lệ.'), { status: 400 });
    if (phone.replace(/\D/g, '').length < 9) throw Object.assign(new Error('Vui lòng nhập số điện thoại hợp lệ.'), { status: 400 });
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      throw Object.assign(new Error('Mật khẩu cần có từ 6 đến 128 ký tự.'), { status: 400 });
    }
    if (!['Customer', 'Supplier'].includes(requestedRole)) {
      throw Object.assign(new Error('Chỉ được đăng ký tài khoản Customer hoặc Supplier.'), { status: 400 });
    }
    if (input.termsAccepted !== true) {
      throw Object.assign(new Error('Bạn cần đồng ý với Điều khoản dịch vụ để đăng ký.'), { status: 400 });
    }
    const currentTermsVersion = siteContentService.get('terms-of-service').version;
    if (typeof input.termsVersion !== 'string' || input.termsVersion !== currentTermsVersion) {
      throw Object.assign(new Error('Điều khoản dịch vụ đã được cập nhật. Vui lòng tải lại trang và xác nhận lại.'), { status: 409 });
    }
    const strengths = String(businessInfo.strengths || '').trim();
    if (requestedRole === 'Supplier' && !strengths) {
      throw Object.assign(new Error('Vui lòng nhập dòng bao bì thế mạnh.'), { status: 400 });
    }
    const activeCount = db.prepare(`
      SELECT COUNT(*) AS count FROM users
      WHERE status = 'active' AND role IN ('CUSTOMER', 'WORKSHOP')
    `).get().count;
    if (activeCount >= MAX_ACTIVE_MEMBERS) {
      throw Object.assign(new Error('Hiện không thể tạo thêm tài khoản. Vui lòng liên hệ quản trị viên.'), { status: 409 });
    }
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const termsAcceptedAt = new Date().toISOString();
    const termsVersion = currentTermsVersion;
    const companyName = requestedRole === 'Supplier'
      ? fullName
      : String(input.companyName || '').trim() || null;
    const createUser = db.transaction(() => {
      let result;
      try {
        result = requestedRole === 'Supplier'
          ? insertSupplier.run({ username: email, email, passwordHash, fullName, phone, companyName, termsVersion, termsAcceptedAt })
          : insertCustomer.run({ username: email, email, passwordHash, fullName, phone, companyName, termsVersion, termsAcceptedAt });
      } catch (error) {
        if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
          throw Object.assign(new Error('Email hoặc tên đăng nhập này đã được đăng ký.'), { status: 409 });
        }
        throw error;
      }
      const userId = Number(result.lastInsertRowid);
      if (requestedRole === 'Supplier') {
        const capacity = Number(businessInfo.monthlyCapacity);
        const machineSpecs = String(businessInfo.machines || '').trim();
        insertWorkshop.run(
          userId, fullName, Number.isInteger(capacity) && capacity >= 0 ? capacity : 0,
          machineSpecs || null, email, phone, strengths.slice(0, 500)
        );
      }
      return selectUser.get(userId);
    });
    return issueToken(createUser());
  }

  return { login, register, issueToken, publicUser };
}

module.exports = { createAuthService, publicUser, BCRYPT_ROUNDS, MAX_ACTIVE_MEMBERS };
