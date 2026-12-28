const { mapVoucher } = require('./voucherService');

function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}

function listVouchers(db) {
  return db.prepare('SELECT * FROM vouchers ORDER BY id DESC').all().map(mapVoucher);
}

function saveVoucher(db, id, input) {
  return db.transaction(() => {
    const old = id === null ? null : db.prepare('SELECT * FROM vouchers WHERE id = ?').get(id);
    if (id !== null && !old) fail('Không tìm thấy voucher.', 404);
    const code = typeof input?.code === 'string' ? input.code.trim().toUpperCase() : '';
    const title = typeof input?.title === 'string' ? input.title.trim() : '';
    const description = typeof input?.description === 'string' ? input.description.trim() : '';
    const discountType = input?.discountType;
    const discountValue = Number(input?.discountValue);
    const validDays = Number(input?.validDays);
    const totalQuantity = Number(input?.totalQuantity);
    const startsAt = typeof input?.startsAt === 'string' ? input.startsAt.trim() : '';
    if (!/^[A-Z0-9]{3,20}$/.test(code) || !title || title.length > 200
        || !description || description.length > 1000
        || !['percent', 'fixed'].includes(discountType)
        || !Number.isFinite(discountValue) || discountValue <= 0
        || (discountType === 'percent' && discountValue > 100)
        || typeof input.validDays !== 'number' || typeof input.totalQuantity !== 'number'
        || typeof input.discountValue !== 'number'
        || !Number.isSafeInteger(validDays) || validDays <= 0
        || !Number.isSafeInteger(totalQuantity) || totalQuantity < 0
        || !Number.isFinite(Date.parse(startsAt))
        || typeof input.isActive !== 'boolean') {
      fail('Thông tin voucher không hợp lệ.');
    }
    if (old && (old.total_quantity === null || old.remaining_quantity === null)) {
      fail('Không thể thay đổi voucher chưa xác định số lượng phát hành.', 409);
    }
    if (db.prepare('SELECT id FROM vouchers WHERE upper(code) = ? AND id != ?').get(code, id ?? -1)) {
      fail('Mã voucher đã được sử dụng.', 409);
    }
    if (old && db.prepare(`
      SELECT 1 FROM orders WHERE voucher_id = ? AND status != 'cancelled'
      AND payment_status = 'unpaid' LIMIT 1
    `).get(id)) {
      fail('Voucher đang gắn với đơn chưa thanh toán; không thể thay đổi.', 409);
    }
    const used = old ? old.total_quantity - old.remaining_quantity : 0;
    if (totalQuantity < used) fail('Tổng số lượng không được nhỏ hơn số lượng đã sử dụng.', 409);
    const values = {
      code, title, description, discountType, discountValue, validDays, totalQuantity,
      remainingQuantity: totalQuantity - used, startsAt: new Date(startsAt).toISOString(),
      isActive: Number(input.isActive)
    };
    if (id === null) {
      id = Number(db.prepare(`
        INSERT INTO vouchers (code, title, description, discount_type, discount_value,
          valid_days, total_quantity, remaining_quantity, starts_at, is_active)
        VALUES (@code, @title, @description, @discountType, @discountValue,
          @validDays, @totalQuantity, @remainingQuantity, @startsAt, @isActive)
      `).run(values).lastInsertRowid);
    } else {
      db.prepare(`
        UPDATE vouchers SET code=@code, title=@title, description=@description,
          discount_type=@discountType, discount_value=@discountValue, valid_days=@validDays,
          total_quantity=@totalQuantity, remaining_quantity=@remainingQuantity,
          starts_at=@startsAt, is_active=@isActive WHERE id=@id
      `).run({ ...values, id });
    }
    return mapVoucher(db.prepare('SELECT * FROM vouchers WHERE id = ?').get(id));
  })();
}

function deleteVoucher(db, id) {
  db.transaction(() => {
    if (!db.prepare('SELECT id FROM vouchers WHERE id = ?').get(id)) fail('Không tìm thấy voucher.', 404);
    if (db.prepare('SELECT 1 FROM orders WHERE voucher_id = ?').get(id)
        || db.prepare('SELECT 1 FROM voucher_usages WHERE voucher_id = ?').get(id)) {
      fail('Voucher đã được sử dụng hoặc gắn với đơn hàng; hãy tắt thay vì xóa.', 409);
    }
    db.prepare('DELETE FROM vouchers WHERE id = ?').run(id);
  })();
}

module.exports = { listVouchers, saveVoucher, deleteVoucher };
