(function () {
  const WHITE_LABEL_FEE = 200000;
  const LOGO_REMOVAL_FEE = WHITE_LABEL_FEE;
  const materialRates = { Kraft: .95, Ivory: 1.12, Couche: 1.08, 'Carton sóng': 1.18, 'Decal nhựa': 1.25 };

  // ============================================================================
  // [FEATURE: CHỨC NĂNG THIẾT KẾ 2D/3D & WHITE-LABEL]
  // [TECH-SPEC: Ước tính từ biến thể, kích thước, vật liệu, gia công và số lượng; bỏ dấu E-PACK cộng phí cố định 200000đ.]
  // [FILES-SYNC: frontend/product-detail.html, frontend/js/store.js, frontend/js/preview3d.js, backend/src/services/pricingService.js (đích)]
  // ============================================================================
  function calculateEstimatedPrice(product, item = {}, hideEpackMark = item.hideEpackMark ?? item.config?.hideEpackMark) {
    if (!product) return { unit: 0, total: 0, whiteLabelFee: 0, logoRemovalFee: 0, totalWithLogoRemovalFee: 0 };
    const quantity = Math.max(1, Number(item.quantity) || 1);
    const config = item.config || {};
    const tier = quantity >= 10000 ? .7 : quantity >= 5000 ? .78 : quantity >= 1000 ? .9 : 1;
    const rate = materialRates[config.material || product.material] || 1;
    const dimensions = config.dimensions || product.dimensions;
    const reference = product.dimensions.reduce((total, value) => total * Math.max(Number(value) || 10, 10), 1);
    const chosen = dimensions.reduce((total, value) => total * Math.max(Number(value) || 10, 10), 1);
    const sizeRate = Math.min(2.2, Math.max(.55, Math.sqrt(chosen / reference)));
    const finishRate = config.finish === 'Ép kim' ? 1.12 : config.finish === 'Phủ UV' ? 1.08 : 1;
    const unit = Math.round(product.price * tier * rate * sizeRate * finishRate);
    const total = unit * quantity;
    const whiteLabelFee = hideEpackMark === true || config.hideEpackMark === true || config.removeEpackLogo === true
      ? WHITE_LABEL_FEE
      : 0;
    return {
      unit,
      total,
      whiteLabelFee,
      logoRemovalFee: whiteLabelFee,
      totalWithLogoRemovalFee: total + whiteLabelFee
    };
  }

  const calculatePrice = calculateEstimatedPrice;

  // ============================================================================
  // [FEATURE: CHỨC NĂNG VOUCHER & TÍNH GIÁ]
  // [TECH-SPEC: Tính giảm giá phần trăm/số tiền sau khi voucher đã hợp lệ; API phải tự lấy điều kiện và tồn kho.]
  // [FILES-SYNC: frontend/js/businessRules/voucherRules.js, frontend/js/store.js, backend/src/services/voucherService.js (đích)]
  // ============================================================================
  function applyDiscount(amount, voucher) {
    if (!voucher || !voucher.active) return { valid: false, discount: 0, total: amount };
    const discount = voucher.type === 'percent'
      ? Math.round(amount * Number(voucher.value) / 100)
      : Math.min(amount, Number(voucher.value) || 0);
    return { valid: true, discount, total: Math.max(0, amount - discount) };
  }

  window.EPackPricingRules = {
    calculateEstimatedPrice,
    calculatePrice,
    applyDiscount,
    WHITE_LABEL_FEE,
    LOGO_REMOVAL_FEE
  };
})();
