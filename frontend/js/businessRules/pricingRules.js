(function () {
  const LOGO_REMOVAL_FEE = 500000;
  const materialRates = { Kraft: .95, Ivory: 1.12, Couche: 1.08, 'Carton sóng': 1.18, 'Decal nhựa': 1.25 };

  function calculatePrice(product, item = {}) {
    if (!product) return { unit: 0, total: 0 };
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
    const logoRemovalFee = config.removeEpackLogo ? LOGO_REMOVAL_FEE : 0;
    return { unit, total, logoRemovalFee, totalWithLogoRemovalFee: total + logoRemovalFee };
  }

  function applyDiscount(amount, voucher) {
    if (!voucher || !voucher.active) return { valid: false, discount: 0, total: amount };
    const discount = voucher.type === 'percent'
      ? Math.round(amount * Number(voucher.value) / 100)
      : Math.min(amount, Number(voucher.value) || 0);
    return { valid: true, discount, total: Math.max(0, amount - discount) };
  }

  window.EPackPricingRules = { calculatePrice, applyDiscount, LOGO_REMOVAL_FEE };
})();
