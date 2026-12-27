const crypto = require('node:crypto');
const { calculatePrice, WHITE_LABEL_FEE } = require('./pricingService');
const { validateVoucher } = require('./voucherService');
const { getRfqRow, mapRfq, httpError } = require('./rfqService');
const { parseJson } = require('./matchingService');

function makeOrderCode() {
  const date = new Date();
  const yyyymmdd = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  return `EP-${yyyymmdd}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function validateSavedDesign(db, userId, variantId, savedDesignId) {
  if (!savedDesignId) return null;
  const id = Number(savedDesignId);
  const design = Number.isSafeInteger(id)
    ? db.prepare('SELECT id, variant_id, config_json, artwork_file_url FROM saved_designs WHERE id = ? AND user_id = ?')
      .get(id, userId)
    : null;
  if (!design || design.variant_id !== variantId) {
    throw httpError('Thiết kế không tồn tại hoặc không thuộc tài khoản của bạn.', 403);
  }
  return design;
}

function calculateVoucher(db, userId, code, subtotal, itemCount, factoryPromoCode) {
  if (!code) return { voucherId: null, discountAmount: 0 };
  const result = validateVoucher(db, {
    code,
    userId,
    orderContext: {
      total: subtotal,
      orderValue: subtotal,
      productLines: itemCount,
      factoryPromoCode: factoryPromoCode || ''
    }
  });
  if (!result.valid) throw httpError(result.message, 422);
  return { voucherId: result.voucher.id, discountAmount: result.discount };
}

function mapStatus(row) {
  if (row.status === 'cancelled') return 'Cancelled';
  if (row.status === 'completed') return 'COMPLETED';
  if (row.status === 'shipping') return 'SHIPPING';
  if (row.status === 'in_production') return 'IN_PRODUCTION';
  if (row.status === 'confirmed') {
    return ['deposit_paid', 'paid'].includes(row.payment_status) ? 'FILE_REVIEW' : 'Accepted';
  }
  if (row.status === 'pending') {
    return row.rfq_id ? 'Accepted' : 'AwaitingPayment';
  }
  return row.status;
}

function getDimensionValues(value) {
  const parsed = Array.isArray(value) ? value : Object.values(value || {});
  return parsed.filter(item => item !== undefined && item !== null && item !== '')
    .map(Number);
}

function isCustomOrderItem(item, sourceType) {
  if (sourceType === 'rfq') return true;
  const config = item.config;
  if (config.artworkFileUrl || config.artworkFileName || config.artworkThumbnailUrl
    || config.logoUrl || config.logoFileName || config.logoName || config.logoThumbnailUrl
    || config.hideEpackMark === true || config.removeEpackLogo === true) return true;
  if (config.purchaseType === 'custom_design') return true;
  if (config.purchaseType === 'product_purchase') return false;
  const actualDimensions = getDimensionValues(config.dimensions);
  const catalogDimensions = getDimensionValues(parseJson(item.default_dimensions_json, []));
  if (actualDimensions.length && catalogDimensions.length
    && (actualDimensions.length !== catalogDimensions.length
      || actualDimensions.some((value, index) => value !== catalogDimensions[index]))) return true;
  const material = String(config.material || '').trim().toLocaleLowerCase('vi');
  const catalogMaterial = String(item.default_material || '').trim().toLocaleLowerCase('vi');
  if (material && catalogMaterial && material !== catalogMaterial) return true;
  const finish = String(config.finish || '').trim().toLocaleLowerCase('vi');
  const catalogFinish = String(item.default_finish || '').trim().toLocaleLowerCase('vi');
  return Boolean(finish && catalogFinish && finish !== catalogFinish);
}

function loadOrder(db, orderId) {
  const row = db.prepare(`
    SELECT o.*, r.rfq_code, r.status AS rfq_status, u.full_name AS buyer_name,
      u.email AS buyer_email, u.phone AS buyer_phone,
      w.workshop_name, v.id AS variant_id, v.name AS product_name, v.material AS variant_material,
      c.slug AS category_slug, d.id AS design_id, d.design_name, d.config_json AS design_config,
      d.artwork_file_url, d.preview_image_url, d.preflight_status,
      oi.quantity AS item_quantity, oi.unit_price AS item_unit_price, oi.line_total AS item_line_total,
      v.dimensions_json AS default_dimensions_json, v.print_spec AS default_finish
    FROM orders o
    JOIN users u ON u.id = o.user_id
    LEFT JOIN print_workshops w ON w.id = o.workshop_id
    LEFT JOIN rfq_requests r ON r.id = o.rfq_id
    LEFT JOIN order_items oi ON oi.order_id = o.id
    LEFT JOIN product_variants v ON v.id = oi.variant_id
    LEFT JOIN categories c ON c.id = v.category_id
    LEFT JOIN saved_designs d ON d.id = oi.saved_design_id
    WHERE o.id = ?
    ORDER BY oi.id LIMIT 1
  `).get(Number(orderId));
  if (!row) return null;
  const config = parseJson(row.design_config, {});
  const specs = row.rfq_id ? parseJson(db.prepare('SELECT specs_json FROM rfq_requests WHERE id = ?').get(row.rfq_id)?.specs_json, {}) : {};
  const subtotal = Number(row.subtotal);
  const discountAmount = Number(row.discount_amount);
  const shippingFee = Number(row.shipping_fee);
  const totalAmount = Number(row.total_amount);
  const quantity = Number(row.item_quantity || 0);
  const unitPrice = Number(row.item_unit_price || 0);
  const review = db.prepare(`
    SELECT product_type, confirmed_by, confirmed_at
    FROM admin_order_reviews WHERE order_id = ?
  `).get(row.id) || null;
  const sourceType = row.rfq_id ? 'rfq' : 'catalog';
  const items = db.prepare(`
    SELECT oi.id, oi.variant_id, oi.saved_design_id, oi.quantity, oi.unit_price, oi.line_total,
      v.name AS product_name, v.material AS variant_material, d.config_json AS design_config,
      d.artwork_file_url, d.preview_image_url, v.dimensions_json AS default_dimensions_json,
      v.print_spec AS default_finish
    FROM order_items oi
    LEFT JOIN product_variants v ON v.id = oi.variant_id
    LEFT JOIN saved_designs d ON d.id = oi.saved_design_id
    WHERE oi.order_id = ?
    ORDER BY oi.id
  `).all(row.id).map(item => {
    const itemConfig = parseJson(item.design_config, {});
    const inferredProductType = isCustomOrderItem({
      config: itemConfig,
      default_dimensions_json: item.default_dimensions_json,
      default_material: item.variant_material,
      default_finish: item.default_finish
    }, sourceType) ? 'custom_design' : 'product_purchase';
    const productType = review?.product_type || inferredProductType;
    const requiresArtwork = productType === 'custom_design'
      || (productType === 'other' && inferredProductType === 'custom_design');
    return {
      itemId: String(item.id),
      productId: item.variant_id === null ? '' : String(item.variant_id),
      productName: item.product_name || '',
      variantId: item.variant_id,
      savedDesignId: item.saved_design_id === null ? '' : String(item.saved_design_id),
      quantity: Number(item.quantity),
      unitPrice: Number(item.unit_price),
      lineTotal: Number(item.line_total),
      dimensions: itemConfig.dimensions || specs.dimensions || {},
      material: itemConfig.material || specs.material || item.variant_material || '',
      artworkFileUrl: item.artwork_file_url || '',
      artworkFileName: itemConfig.artworkFileName || '',
      artworkThumbnailUrl: itemConfig.artworkThumbnailUrl || item.preview_image_url || '',
      inferredProductType,
      requiresArtwork
    };
  });
  const inferredProductType = items.some(item => item.inferredProductType === 'custom_design')
    ? 'custom_design'
    : items.length ? 'product_purchase' : 'other';
  const productType = review?.product_type || inferredProductType;
  const payments = db.prepare(`
    SELECT payment_code, method, payment_type, amount, status, transaction_ref,
      paid_at, created_at
    FROM payments
    WHERE order_id = ?
    ORDER BY COALESCE(paid_at, created_at), id
  `).all(row.id).map(payment => ({
    paymentCode: payment.payment_code,
    method: payment.method,
    paymentType: payment.payment_type,
    amount: Number(payment.amount),
    status: payment.status,
    transactionRef: payment.transaction_ref || '',
    paidAt: payment.paid_at || '',
    createdAt: payment.created_at
  }));
  const latestPaidAt = payments
    .filter(payment => payment.status === 'success')
    .map(payment => payment.paidAt)
    .filter(Boolean)
    .at(-1) || '';
  const whiteLabelFee = config.hideEpackMark === true || specs.hideEpackMark === true
    ? WHITE_LABEL_FEE
    : Math.max(0, subtotal - Number(row.item_line_total || 0));
  return {
    id: row.order_code,
    dbId: row.id,
    orderCode: row.order_code,
    sourceType: row.rfq_id ? 'rfq' : 'catalog',
    fixedPrice: row.rfq_id ? false : true,
    userId: String(row.user_id),
    buyerName: row.buyer_name,
    buyerEmail: row.buyer_email || '',
    buyerPhone: row.buyer_phone || '',
    workshopId: row.workshop_id === null ? '' : String(row.workshop_id),
    supplierId: row.workshop_id === null ? '' : String(row.workshop_id),
    supplierName: row.workshop_name || '',
    rfqId: row.rfq_code || '',
    rfqStatus: row.rfq_status === 'accepted' ? 'Accepted' : row.rfq_status || '',
    bidId: row.rfq_quote_id === null ? '' : String(row.rfq_quote_id),
    savedDesignId: row.design_id === null ? '' : String(row.design_id),
    designName: row.design_name || '',
    productId: row.variant_id === null ? '' : String(row.variant_id),
    variantId: row.variant_id,
    productName: row.product_name || 'Đơn sản xuất bao bì',
    productCategory: row.category_slug || '',
    dimensions: specs.dimensions || config.dimensions || {},
    material: specs.material || config.material || row.variant_material || '',
    finish: specs.finish || config.finish || '',
    quantity,
    logoUrl: config.logoUrl || '',
    logoFileName: config.logoFileName || '',
    logoThumbnailUrl: config.logoThumbnailUrl || '',
    artworkFileUrl: row.artwork_file_url || '',
    artworkFileName: config.artworkFileName || '',
    artworkThumbnailUrl: config.artworkThumbnailUrl || row.preview_image_url || '',
    logoPlacement: config.logoPlacement || specs.logoPlacement || 'FRONT',
    hideEpackMark: config.hideEpackMark === true || specs.hideEpackMark === true,
    removeEpackLogo: config.hideEpackMark === true || specs.hideEpackMark === true,
    logoRemovalFee: whiteLabelFee,
    unitPrice,
    subtotal,
    discountAmount,
    shippingFee,
    totalAmount,
    total: totalAmount,
    depositAmount: Number(row.deposit_amount),
    paymentStatus: row.payment_status === 'deposit_paid' ? 'deposited' : row.payment_status,
    payments,
    paidAt: latestPaidAt,
    inferredProductType,
    productType,
    adminReviewConfirmedAt: review?.confirmed_at || '',
    adminReviewConfirmedBy: review?.confirmed_by || null,
    status: mapStatus(row),
    preflightStatus: row.preflight_status || 'pending',
    voucherId: row.voucher_id,
    voucherCode: row.voucher_id
      ? db.prepare('SELECT code FROM vouchers WHERE id = ?').get(row.voucher_id)?.code || ''
      : '',
    notes: row.notes || '',
    createdAt: row.created_at,
    items
  };
}

function createCatalogOrder(db, userId, input = {}) {
  const items = input.items;
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
    throw httpError('Đơn hàng cần có từ 1 đến 50 dòng sản phẩm.');
  }
  const createOrder = db.transaction(() => {
    const shippingFee = 0;
    const lines = items.map(item => {
      const variantId = Number(item.variantId);
      if (!Number.isSafeInteger(variantId) || variantId <= 0) throw httpError('variantId không hợp lệ.');
      const design = validateSavedDesign(db, userId, variantId, item.savedDesignId);
      const config = item.config && typeof item.config === 'object' ? item.config : item;
      const price = calculatePrice(db, {
        variantId,
        quantity: item.quantity,
        dimensions: config.dimensions,
        material: config.material,
        finish: config.finish,
        hideEpackMark: config.hideEpackMark === true || config.removeEpackLogo === true
      });
      return {
        variantId,
        quantity: price.quantity,
        unitPrice: price.unitPrice,
        lineTotal: price.subtotal,
        whiteLabelFee: price.whiteLabelFee,
        design
      };
    });
    const subtotal = lines.reduce((sum, line) => sum + line.lineTotal + line.whiteLabelFee, 0);
    const { voucherId, discountAmount } = calculateVoucher(
      db, userId, input.voucherCode, subtotal, lines.length, input.factoryPromoCode
    );
    const totalAmount = subtotal - discountAmount + shippingFee;
    const depositAmount = Math.round(totalAmount * 0.5);
    if (totalAmount <= 0) throw httpError('Tổng thanh toán phải lớn hơn 0.');
    let shippingAddressId = null;
    if (input.shippingAddressId !== undefined && input.shippingAddressId !== null && input.shippingAddressId !== '') {
      shippingAddressId = Number(input.shippingAddressId);
      if (!Number.isSafeInteger(shippingAddressId)
        || !db.prepare('SELECT 1 FROM user_addresses WHERE id = ? AND user_id = ?').get(shippingAddressId, userId)) {
        throw httpError('Địa chỉ giao hàng không hợp lệ hoặc không thuộc tài khoản.', 403);
      }
    }
    const orderCode = makeOrderCode();
    const result = db.prepare(`
      INSERT INTO orders
        (order_code, user_id, shipping_address_id, voucher_id, subtotal, discount_amount,
         shipping_fee, total_amount, deposit_amount, status, payment_status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'unpaid', ?)
    `).run(
      orderCode, userId, shippingAddressId, voucherId, subtotal, discountAmount, shippingFee,
      totalAmount, depositAmount, String(input.notes || '').trim().slice(0, 2000) || null
    );
    const orderId = Number(result.lastInsertRowid);
    const insertItem = db.prepare(`
      INSERT INTO order_items (order_id, variant_id, saved_design_id, quantity, unit_price, line_total)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const line of lines) {
      insertItem.run(orderId, line.variantId, line.design?.id || null, line.quantity, line.unitPrice, line.lineTotal);
    }
    return orderId;
  });
  return loadOrder(db, createOrder.immediate());
}

function acceptQuote(db, userId, rfqIdentifier, quoteIdentifier, input = {}) {
  const createOrder = db.transaction(() => {
    const rfq = getRfqRow(db, rfqIdentifier);
    if (!rfq) throw httpError('Không tìm thấy yêu cầu báo giá.', 404);
    if (rfq.user_id !== userId) throw httpError('Bạn không có quyền chốt yêu cầu báo giá này.', 403);
    if (!['open', 'quoted'].includes(rfq.status)) throw httpError('Yêu cầu này không còn ở trạng thái chờ chốt.', 409);
    const quote = db.prepare(`
      SELECT q.*, w.workshop_name FROM rfq_quotes q
      JOIN print_workshops w ON w.id = q.workshop_id
      WHERE q.rfq_id = ? AND (CAST(q.id AS TEXT) = ? OR CAST(q.workshop_id AS TEXT) = ?)
    `).get(rfq.id, String(quoteIdentifier), String(quoteIdentifier));
    if (!quote) throw httpError('Không tìm thấy báo giá thuộc yêu cầu này.', 404);
    const specs = parseJson(rfq.specs_json, {});
    const design = rfq.saved_design_id
      ? db.prepare('SELECT config_json FROM saved_designs WHERE id = ? AND user_id = ?').get(rfq.saved_design_id, userId)
      : null;
    const config = parseJson(design?.config_json, {});
    const quantity = Number(rfq.quantity);
    const unitPrice = Number(quote.unit_price);
    const lineTotal = quantity * unitPrice;
    const whiteLabelFee = config.hideEpackMark === true || specs.hideEpackMark === true ? WHITE_LABEL_FEE : 0;
    const subtotal = lineTotal + whiteLabelFee;
    const shippingFee = 0;
    const { voucherId, discountAmount } = calculateVoucher(
      db, userId, input.voucherCode, subtotal, 1, input.factoryPromoCode
    );
    const totalAmount = subtotal - discountAmount + shippingFee;
    const depositAmount = Math.round(totalAmount * 0.5);
    const orderCode = makeOrderCode();
    const result = db.prepare(`
      INSERT INTO orders
        (order_code, user_id, workshop_id, rfq_id, rfq_quote_id, voucher_id, subtotal,
         discount_amount, shipping_fee, total_amount, deposit_amount, status, payment_status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'unpaid', ?)
    `).run(
      orderCode, userId, quote.workshop_id, rfq.id, quote.id, voucherId, subtotal,
      discountAmount, shippingFee, totalAmount, depositAmount,
      String(input.notes || `Đơn được tạo từ ${rfq.rfq_code}.`).trim().slice(0, 2000)
    );
    const orderId = Number(result.lastInsertRowid);
    db.prepare(`
      INSERT INTO order_items (order_id, variant_id, saved_design_id, quantity, unit_price, line_total)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(orderId, rfq.variant_id, rfq.saved_design_id, quantity, unitPrice, lineTotal);
    db.prepare('UPDATE rfq_quotes SET is_selected = CASE WHEN id = ? THEN 1 ELSE 0 END WHERE rfq_id = ?')
      .run(quote.id, rfq.id);
    db.prepare("UPDATE rfq_requests SET status = 'accepted', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
      .run(rfq.id);
    return orderId;
  });
  return loadOrder(db, createOrder.immediate());
}

function listOrders(db, user) {
  let rows;
  if (user.role === 'Customer') {
    rows = db.prepare('SELECT id FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC').all(user.id);
  } else if (user.role === 'Supplier') {
    const workshop = db.prepare('SELECT id FROM print_workshops WHERE user_id = ?').get(user.id);
    rows = workshop
      ? db.prepare('SELECT id FROM orders WHERE workshop_id = ? ORDER BY created_at DESC, id DESC').all(workshop.id)
      : [];
  } else {
    rows = db.prepare('SELECT id FROM orders ORDER BY created_at DESC, id DESC').all();
  }
  const pendingPayment = user.role === 'Customer'
    ? db.prepare(`
      SELECT transaction_ref, payment_type, amount, created_at
      FROM payments
      WHERE order_id = ? AND status = 'pending'
      ORDER BY id DESC LIMIT 1
    `)
    : null;
  const orders = rows.map(row => {
    const order = loadOrder(db, row.id);
    if (pendingPayment) {
      const payment = pendingPayment.get(row.id);
      order.pendingPayment = payment
        ? {
          transactionRef: payment.transaction_ref,
          paymentType: payment.payment_type,
          amount: Number(payment.amount),
          createdAt: payment.created_at,
          status: 'pending'
        }
        : null;
    }
    if (user.role !== 'Admin') {
      delete order.buyerEmail;
      delete order.buyerPhone;
      delete order.payments;
      delete order.paidAt;
    }
    return order;
  });
  const summary = user.role === 'Admin' ? db.prepare(`
    SELECT COUNT(*) AS orderCount, COALESCE(SUM(total_amount), 0) AS totalRevenue,
      SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS fileReviewCount,
      SUM(CASE WHEN status = 'in_production' THEN 1 ELSE 0 END) AS productionCount
    FROM orders
  `).get() : undefined;
  return { orders, ...(summary ? { summary } : {}) };
}

function cancelOrder(db, user, identifier) {
  if (user.role !== 'Customer') throw httpError('Chỉ khách hàng mới có thể hủy đơn hàng.', 403);
  const owned = getOwnedOrder(db, user, identifier);
  const cancel = db.transaction(() => {
    const order = db.prepare('SELECT status, payment_status FROM orders WHERE id = ?').get(owned.id);
    if (!order) throw httpError('Không tìm thấy đơn hàng.', 404);
    if (order.status !== 'pending' || order.payment_status !== 'unpaid') {
      throw httpError('Chỉ có thể hủy đơn hàng chưa thanh toán và chưa xử lý.', 409);
    }
    if (db.prepare("SELECT 1 FROM payments WHERE order_id = ? AND status = 'success'").get(owned.id)) {
      throw httpError('Đơn hàng đã có thanh toán thành công nên không thể hủy trực tiếp.', 409);
    }
    if (db.prepare("SELECT 1 FROM payments WHERE order_id = ? AND status = 'pending'").get(owned.id)) {
      throw httpError('Đơn hàng đang có giao dịch thanh toán cần xử lý. Hãy hủy giao dịch tại VNPay trước khi hủy đơn.', 409);
    }
    const changed = db.prepare(`
      UPDATE orders SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND status = 'pending' AND payment_status = 'unpaid'
    `).run(owned.id);
    if (changed.changes !== 1) throw httpError('Trạng thái đơn hàng vừa thay đổi; vui lòng tải lại.', 409);
    return loadOrder(db, owned.id);
  });
  return cancel.immediate();
}

function getOwnedOrder(db, user, identifier) {
  const row = db.prepare('SELECT id, order_code, user_id, workshop_id FROM orders WHERE order_code = ? OR CAST(id AS TEXT) = ?')
    .get(String(identifier), String(identifier));
  if (!row) throw httpError('Không tìm thấy đơn hàng.', 404);
  if (user.role === 'Customer' && row.user_id !== user.id) throw httpError('Bạn không có quyền truy cập đơn hàng này.', 403);
  if (user.role === 'Supplier') {
    const workshop = db.prepare('SELECT id FROM print_workshops WHERE user_id = ?').get(user.id);
    if (!workshop || row.workshop_id !== workshop.id) throw httpError('Đơn hàng không thuộc xưởng của bạn.', 403);
  }
  return row;
}

function confirmAdminOrderReview(db, user, identifier, input = {}) {
  if (user.role !== 'Admin') throw httpError('Chỉ Admin mới được xác nhận thông tin đơn hàng.', 403);
  const order = getOwnedOrder(db, user, identifier);
  const productType = String(input.productType || '');
  if (!['product_purchase', 'custom_design', 'other'].includes(productType)) {
    throw httpError('Loại sản phẩm không hợp lệ.');
  }
  db.prepare(`
    INSERT INTO admin_order_reviews (order_id, product_type, confirmed_by, confirmed_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(order_id) DO UPDATE SET
      product_type = excluded.product_type,
      confirmed_by = excluded.confirmed_by,
      confirmed_at = CURRENT_TIMESTAMP
  `).run(order.id, productType, user.id);
  return loadOrder(db, order.id);
}

function getArtworkUploadTarget(db, user, orderIdentifier, itemIdentifier) {
  if (user.role !== 'Customer') throw httpError('Chỉ khách hàng mới có thể tải artwork lên đơn hàng.', 403);
  const order = getOwnedOrder(db, user, orderIdentifier);
  const itemId = Number(itemIdentifier);
  if (!Number.isSafeInteger(itemId) || itemId <= 0) throw httpError('Dòng sản phẩm không hợp lệ.');
  const item = db.prepare(`
    SELECT oi.id, oi.saved_design_id, oi.variant_id, v.name AS product_name,
      d.user_id AS design_user_id, d.artwork_file_url
    FROM order_items oi
    JOIN product_variants v ON v.id = oi.variant_id
    LEFT JOIN saved_designs d ON d.id = oi.saved_design_id
    WHERE oi.id = ? AND oi.order_id = ?
  `).get(itemId, order.id);
  if (!item) throw httpError('Không tìm thấy dòng sản phẩm trong đơn hàng.', 404);
  if (item.saved_design_id && item.design_user_id !== user.id) {
    throw httpError('Thiết kế không thuộc tài khoản của bạn.', 403);
  }
  const orderState = db.prepare('SELECT status, payment_status FROM orders WHERE id = ?').get(order.id);
  if (orderState.status !== 'confirmed' || !['paid', 'deposit_paid'].includes(orderState.payment_status)) {
    throw httpError('Chỉ đơn đã thanh toán và đang chờ duyệt file mới nhận artwork.', 409);
  }
  const orderDetails = loadOrder(db, order.id);
  const orderItem = orderDetails.items.find(entry => entry.itemId === String(itemId));
  if (!orderItem?.requiresArtwork) {
    throw httpError('Đơn hàng được xác định là sản phẩm mua sẵn, không cần artwork.', 409);
  }
  if (item.artwork_file_url) throw httpError('Dòng sản phẩm này đã có artwork.', 409);
  return { order, item };
}

function attachOrderArtwork(db, user, orderIdentifier, itemIdentifier, asset) {
  const { order, item } = getArtworkUploadTarget(db, user, orderIdentifier, itemIdentifier);
  const fileName = String(asset?.fileName || '').split(/[\\/]/).pop().trim().slice(0, 255);
  if (!fileName || typeof asset?.fileUrl !== 'string' || !asset.fileUrl.trim()) {
    throw httpError('Thông tin file artwork không hợp lệ.');
  }
  const config = item.saved_design_id
    ? parseJson(db.prepare('SELECT config_json FROM saved_designs WHERE id = ?').get(item.saved_design_id)?.config_json, {})
    : {};
  const savedConfig = {
    ...config,
    artworkFileName: fileName,
    artworkThumbnailUrl: ''
  };
  const attach = db.transaction(() => {
    const currentTarget = getArtworkUploadTarget(db, user, orderIdentifier, itemIdentifier);
    if (currentTarget.item.saved_design_id) {
      const updated = db.prepare(`
        UPDATE saved_designs
        SET artwork_file_url = ?, preview_image_url = NULL, config_json = ?,
          preflight_status = 'pending', updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND user_id = ? AND COALESCE(artwork_file_url, '') = ''
      `).run(asset.fileUrl, JSON.stringify(savedConfig), currentTarget.item.saved_design_id, user.id);
      if (updated.changes !== 1) throw httpError('Artwork vừa được cập nhật; vui lòng tải lại đơn hàng.', 409);
    } else {
      const created = db.prepare(`
        INSERT INTO saved_designs
          (user_id, variant_id, design_name, config_json, artwork_file_url, status)
        VALUES (?, ?, ?, ?, ?, 'submitted')
      `).run(
        user.id,
        currentTarget.item.variant_id,
        `Artwork ${order.order_code} - ${currentTarget.item.product_name}`.slice(0, 120),
        JSON.stringify(savedConfig),
        asset.fileUrl
      );
      const linked = db.prepare(`
        UPDATE order_items SET saved_design_id = ?
        WHERE id = ? AND order_id = ? AND saved_design_id IS NULL
      `).run(Number(created.lastInsertRowid), currentTarget.item.id, order.id);
      if (linked.changes !== 1) throw httpError('Dòng sản phẩm vừa được cập nhật; vui lòng tải lại đơn hàng.', 409);
    }
    return loadOrder(db, order.id);
  });
  return attach.immediate();
}

function updatePreflight(db, user, identifier, input = {}) {
  const row = getOwnedOrder(db, user, identifier);
  if (!['Supplier', 'Admin'].includes(user.role)) throw httpError('Chỉ Supplier hoặc Admin mới được kiểm duyệt file.', 403);
  const order = loadOrder(db, row.id);
  if (order.status !== 'FILE_REVIEW') throw httpError('Chỉ đơn đang chờ duyệt file mới được kiểm tra.', 409);
  if (user.role === 'Admin' && !order.adminReviewConfirmedAt) {
    throw httpError('Admin cần mở Chi tiết và xác nhận thông tin đơn trước khi duyệt.', 409);
  }
  if (order.items.some(item =>
    item.requiresArtwork && (!item.artworkFileUrl || !item.artworkFileName)
  )) {
    throw httpError('Cần đính kèm file artwork cho từng dòng sản phẩm thiết kế trước khi duyệt.', 409);
  }
  const result = String(input.result || input.status || '').toUpperCase();
  if (!['PASSED', 'ERROR_RGB', 'ERROR_BLEED'].includes(result)) throw httpError('Kết quả preflight không hợp lệ.');
  const updated = db.transaction(() => {
    const items = order.items
      .filter(item => item.requiresArtwork && item.savedDesignId)
      .map(item => ({ saved_design_id: Number(item.savedDesignId) }));
    for (const item of items) {
      db.prepare(`
        UPDATE saved_designs SET preflight_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
      `).run(result === 'PASSED' ? 'passed' : 'failed', item.saved_design_id);
    }
    if (result === 'PASSED') {
      db.prepare("UPDATE orders SET status = 'in_production', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .run(row.id);
    }
    return loadOrder(db, row.id);
  })();
  if (user.role !== 'Admin') {
    delete updated.buyerEmail;
    delete updated.buyerPhone;
    delete updated.payments;
    delete updated.paidAt;
  }
  return { ...updated, preflightResult: result, preflightNotes: String(input.notes || '').trim().slice(0, 1000) };
}

function updateOrderStatus(db, user, identifier, input = {}) {
  if (user.role !== 'Supplier') throw httpError('Chỉ Supplier mới được cập nhật tiến độ đơn hàng.', 403);
  const row = getOwnedOrder(db, user, identifier);
  const next = String(input.status || '').toUpperCase();
  const transitions = { IN_PRODUCTION: 'in_production', SHIPPING: 'shipping', COMPLETED: 'completed' };
  const current = loadOrder(db, row.id).status;
  const allowed = { IN_PRODUCTION: 'SHIPPING', SHIPPING: 'COMPLETED' };
  if (allowed[current] !== next) throw httpError('Chỉ có thể cập nhật tiến độ theo thứ tự sản xuất, giao hàng, hoàn thành.', 409);
  db.prepare('UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(transitions[next], row.id);
  const updated = loadOrder(db, row.id);
  delete updated.buyerEmail;
  delete updated.buyerPhone;
  delete updated.payments;
  delete updated.paidAt;
  return updated;
}

module.exports = {
  makeOrderCode,
  createCatalogOrder,
  acceptQuote,
  listOrders,
  cancelOrder,
  getOwnedOrder,
  confirmAdminOrderReview,
  getArtworkUploadTarget,
  attachOrderArtwork,
  updatePreflight,
  updateOrderStatus,
  loadOrder,
  calculateVoucher,
  httpError
};
