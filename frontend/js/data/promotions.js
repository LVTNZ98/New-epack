(function () {
  const campaigns = Array.isArray(window.VOUCHER_CAMPAIGNS) ? window.VOUCHER_CAMPAIGNS : [];
  const campaignsByCode = new Map(campaigns.map(campaign => [campaign.code.toUpperCase(), campaign]));
  const promotionCoverImages = {
    BULK3: 'img/promotions/bulk3.png',
    BULK200: 'img/promotions/bulk200.png',
    COMBO5: 'img/promotions/combo5.png',
    MULTI5: 'img/promotions/multi5.png',
    PACK10: 'img/promotions/pack10.png',
    REFER100K: 'img/promotions/refer100k.png',
    REORDER3: 'img/promotions/reorder3.png',
    SEASONAL: 'img/promotions/seasonal.png',
    WELCOME: 'img/promotions/welcome.png'
  };

  window.getPromotionCoverImage = code => promotionCoverImages[String(code || '').trim().toUpperCase()] || '';

  window.MOCK_PROMOTIONS = campaigns.map(campaign => ({
    id: `promo_${campaign.id}`,
    badge: campaign.title,
    code: campaign.code,
    description: campaign.description,
    remaining: Number(campaign.remainingQuantity) || 0,
    status: campaign.isActive === true ? 'active' : 'inactive'
  }));

  function fetchMockPromotions() {
    const now = Date.now();
    return window.MOCK_PROMOTIONS.map(promotion => {
      const campaign = campaignsByCode.get(promotion.code.toUpperCase());
      const remaining = window.EPackMockDb
        ? window.EPackMockDb.getVoucherRemaining(promotion.code, promotion.remaining)
        : promotion.remaining;
      const startTime = Date.parse(campaign.startsAt);
      const validDays = Number(campaign.validDays);
      const isWithinValidity = Number.isFinite(startTime)
        && Number.isFinite(validDays)
        && validDays > 0
        && now >= startTime
        && now < startTime + validDays * 24 * 60 * 60 * 1000;

      return {
        ...promotion,
        remaining: Math.max(0, Number(remaining) || 0),
        status: promotion.status === 'active' && campaign.isActive === true && remaining > 0 && isWithinValidity
          ? 'active'
          : 'inactive'
      };
    });
  }

  window.fetchMockPromotions = fetchMockPromotions;
})();
