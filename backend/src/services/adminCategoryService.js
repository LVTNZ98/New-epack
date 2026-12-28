function httpError(message, status) {
  return Object.assign(new Error(message), { status });
}

function mapCategory(row) {
  return { id: row.id, name: row.name, slug: row.slug, isActive: Boolean(row.is_active) };
}

function listCategories(db) {
  return db.prepare('SELECT * FROM categories ORDER BY sort_order, id').all().map(mapCategory);
}

function saveCategory(db, id, input) {
  const name = typeof input?.name === 'string' ? input.name.trim() : '';
  const slug = typeof input?.slug === 'string' ? input.slug.trim().toLowerCase() : '';
  if (!name || name.length > 200 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 200
      || typeof input.isActive !== 'boolean') {
    throw httpError('Tên, slug hoặc trạng thái danh mục không hợp lệ.', 400);
  }
  if (id === null) {
    id = Number(db.prepare('INSERT INTO categories (name, slug, is_active) VALUES (?, ?, ?)')
      .run(name, slug, Number(input.isActive)).lastInsertRowid);
  } else {
    const old = db.prepare('SELECT slug FROM categories WHERE id = ?').get(id);
    if (!old) throw httpError('Không tìm thấy danh mục.', 404);
    if (old.slug !== slug && (db.prepare('SELECT 1 FROM product_variants WHERE category_id = ?').get(id)
        || db.prepare('SELECT 1 FROM workshop_products WHERE category_id = ?').get(id))) {
      throw httpError('Không thể đổi slug của danh mục đang được sử dụng.', 409);
    }
    const result = db.prepare('UPDATE categories SET name = ?, slug = ?, is_active = ? WHERE id = ?')
      .run(name, slug, Number(input.isActive), id);
    if (!result.changes) throw httpError('Không tìm thấy danh mục.', 404);
  }
  return mapCategory(db.prepare('SELECT * FROM categories WHERE id = ?').get(id));
}

function deleteCategory(db, id) {
  db.transaction(() => {
    if (!db.prepare('SELECT id FROM categories WHERE id = ?').get(id)) {
      throw httpError('Không tìm thấy danh mục.', 404);
    }
    if (db.prepare('SELECT 1 FROM categories WHERE parent_id = ?').get(id)
        || db.prepare('SELECT 1 FROM product_variants WHERE category_id = ?').get(id)
        || db.prepare('SELECT 1 FROM workshop_products WHERE category_id = ?').get(id)) {
      throw httpError('Danh mục đang được sử dụng; hãy ẩn thay vì xóa.', 409);
    }
    db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  })();
}

module.exports = { listCategories, saveCategory, deleteCategory };
