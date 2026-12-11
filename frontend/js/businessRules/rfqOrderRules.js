(function () {
  const ORDER_STATUSES = ['Confirmed', 'InProduction', 'Shipping', 'Completed'];
  const STATUS_LABELS = {
    Confirmed: 'Đã xác nhận',
    InProduction: 'Đang sản xuất',
    Shipping: 'Đang giao hàng',
    Completed: 'Hoàn thành'
  };

  function validateRfq(input) {
    if (!input || !String(input.productName || '').trim() || !Number.isFinite(Number(input.quantity)) || Number(input.quantity) <= 0) {
      throw new Error('Thiếu tên sản phẩm hoặc số lượng hợp lệ để tạo yêu cầu báo giá.');
    }
    return true;
  }

  function createRfq(input, buyerName, makeId) {
    validateRfq(input);
    return {
      id: makeId('RFQ'),
      buyerName,
      productId: input.productId || '',
      productName: input.productName,
      dimensions: {
        length: Number(input.dimensions?.length) || 0,
        width: Number(input.dimensions?.width) || 0,
        height: Number(input.dimensions?.height) || 0
      },
      material: input.material || '',
      finish: input.finish || '',
      quantity: Number(input.quantity),
      neededBy: input.neededBy || '',
      notes: input.notes || '',
      status: 'Pending',
      bids: [],
      createdAt: new Date().toISOString()
    };
  }

  function createBid(rfq, bidInput, supplier, makeId) {
    if (!rfq || !['Pending', 'Quoted'].includes(rfq.status)) throw new Error('Yêu cầu báo giá không còn mở.');
    if (!bidInput || Number(bidInput.unitPrice) <= 0 || Number(bidInput.leadTimeDays) <= 0) {
      throw new Error('Đơn giá và số ngày sản xuất phải lớn hơn 0.');
    }
    if (rfq.bids.some(bid => bid.supplierId === supplier.id)) throw new Error('Xưởng đã gửi báo giá cho yêu cầu này.');
    return {
      id: makeId('BID'),
      supplierId: supplier.id,
      supplierName: supplier.name,
      unitPrice: Number(bidInput.unitPrice),
      leadTimeDays: Number(bidInput.leadTimeDays),
      notes: bidInput.notes || ''
    };
  }

  function createOrder(rfq, bid) {
    if (!rfq || rfq.status !== 'Quoted') throw new Error('Yêu cầu này không còn ở trạng thái chờ chốt báo giá.');
    if (!bid) throw new Error('Không tìm thấy báo giá đã chọn.');
    return {
      id: `EP-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      rfqId: rfq.id,
      bidId: bid.id,
      buyerName: rfq.buyerName,
      supplierId: bid.supplierId,
      supplierName: bid.supplierName,
      productId: rfq.productId,
      productName: rfq.productName,
      dimensions: { ...rfq.dimensions },
      material: rfq.material,
      finish: rfq.finish,
      quantity: rfq.quantity,
      unitPrice: bid.unitPrice,
      total: bid.unitPrice * rfq.quantity,
      status: 'Confirmed',
      createdAt: new Date().toISOString()
    };
  }

  function nextOrderStatus(current, next) {
    if (!ORDER_STATUSES.includes(next)) throw new Error('Trạng thái đơn hàng không hợp lệ.');
    const currentIndex = ORDER_STATUSES.indexOf(current);
    const nextIndex = ORDER_STATUSES.indexOf(next);
    if (nextIndex !== currentIndex + 1) throw new Error(`Chỉ có thể chuyển từ ${STATUS_LABELS[current] || current} sang bước kế tiếp.`);
    return next;
  }

  window.EPackRfqOrderRules = { ORDER_STATUSES, STATUS_LABELS, validateRfq, createRfq, createBid, createOrder, nextOrderStatus };
})();
