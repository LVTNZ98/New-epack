function getAdminStatistics(db, now = new Date()) {
  const month = now.toISOString().slice(0, 7);
  const year = month.slice(0, 4);
  const previous = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
    .toISOString().slice(0, 7);
  const revenueForMonth = db.prepare(`
    SELECT COALESCE(SUM(total_amount), 0) AS total FROM orders
    WHERE status = 'completed' AND substr(created_at, 1, 7) = ?
  `);
  const monthlyRevenue = Number(revenueForMonth.get(month).total);
  const previousRevenue = Number(revenueForMonth.get(previous).total);
  const yearlyRows = db.prepare(`
    SELECT substr(created_at, 6, 2) AS month, SUM(total_amount) AS total
    FROM orders WHERE status = 'completed' AND substr(created_at, 1, 4) = ?
    GROUP BY substr(created_at, 6, 2)
  `).all(year);
  const yearlyRevenue = Array(12).fill(0);
  for (const row of yearlyRows) yearlyRevenue[Number(row.month) - 1] = Number(row.total);
  const orderStatuses = db.prepare(`
    SELECT status, COUNT(*) AS count FROM orders GROUP BY status ORDER BY status
  `).all();
  const newOrders = db.prepare(`
    SELECT COUNT(*) AS count FROM orders WHERE substr(created_at, 1, 7) = ?
  `).get(month).count;
  const productionQuantity = db.prepare(`
    SELECT COALESCE(SUM(i.quantity), 0) AS quantity
    FROM order_items i JOIN orders o ON o.id = i.order_id
    WHERE o.status = 'completed' AND substr(o.created_at, 1, 7) = ?
  `).get(month).quantity;
  const bestProduct = db.prepare(`
    SELECT v.name, SUM(i.quantity) AS quantity
    FROM order_items i JOIN orders o ON o.id = i.order_id
    JOIN product_variants v ON v.id = i.variant_id
    WHERE o.status = 'completed' AND substr(o.created_at, 1, 7) = ?
    GROUP BY v.id, v.name ORDER BY quantity DESC, v.id LIMIT 1
  `).get(month);
  const pendingRfqs = db.prepare("SELECT COUNT(*) AS count FROM rfq_requests WHERE status = 'open'")
    .get().count;
  const rfqs = db.prepare(`
    SELECT r.rfq_code AS id, COALESCE(NULLIF(u.company_name, ''), u.full_name) AS customer,
      COALESCE(v.name, 'Sản phẩm tùy chỉnh') AS product, r.status
    FROM rfq_requests r JOIN users u ON u.id = r.user_id
    LEFT JOIN product_variants v ON v.id = r.variant_id
    ORDER BY r.created_at DESC, r.id DESC LIMIT 5
  `).all();
  return {
    month,
    year,
    kpis: {
      monthlyRevenue,
      previousRevenue,
      revenueChange: previousRevenue ? (monthlyRevenue - previousRevenue) * 100 / previousRevenue : null,
      newOrders,
      productionQuantity,
      bestProduct: bestProduct?.name || 'Chưa có đơn hoàn thành',
      bestProductQuantity: bestProduct?.quantity || 0,
      pendingRfqs
    },
    yearlyRevenue,
    orderStatuses,
    rfqs
  };
}

module.exports = { getAdminStatistics };
