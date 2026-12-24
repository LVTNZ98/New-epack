(function () {
  const DEMO_COMMISSION_RATE = 0.04;

  function calculateDemoSplit(totalAmount, commissionableAmount) {
    const total = Number(totalAmount);
    const base = Number(commissionableAmount);
    if (!Number.isSafeInteger(total) || total < 0
      || !Number.isSafeInteger(base) || base < 0 || base > total) {
      throw new Error('Giá trị phân bổ hoa hồng demo không hợp lệ.');
    }
    const commissionAmount = Math.round(base * DEMO_COMMISSION_RATE);
    return {
      commissionRate: DEMO_COMMISSION_RATE,
      commissionableAmount: base,
      commissionAmount,
      supplierAmount: total - commissionAmount
    };
  }

  window.EPackCommissionRules = { DEMO_COMMISSION_RATE, calculateDemoSplit };
})();
