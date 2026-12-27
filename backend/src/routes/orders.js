const express = require('express');
const multer = require('multer');
const { MAX_FILE_SIZE, saveDesignAsset, deleteDesignAsset } = require('../services/uploadService');
const {
  createCatalogOrder, listOrders, cancelOrder, getArtworkUploadTarget, attachOrderArtwork,
  confirmAdminOrderReview, updatePreflight, updateOrderStatus
} = require('../services/orderService');
const { httpError } = require('../services/rfqService');

function createOrderRouter({ db, authMiddleware, uploadDirectory, publicBaseUrl }) {
  const router = express.Router();
  const artworkUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_SIZE, files: 1, fields: 0, parts: 1 }
  });
  router.use(authMiddleware.authenticate);

  router.post('/from-catalog', authMiddleware.requireRole('Customer'), (request, response, next) => {
    try { response.status(201).json(createCatalogOrder(db, request.auth.id, request.body)); } catch (error) { next(error); }
  });
  router.get('/', (request, response, next) => {
    try { response.json(listOrders(db, request.auth)); } catch (error) { next(error); }
  });
  router.patch('/:id/cancel', authMiddleware.requireRole('Customer'), (request, response, next) => {
    try { response.json(cancelOrder(db, request.auth, request.params.id)); } catch (error) { next(error); }
  });
  router.patch('/:id/admin-review', authMiddleware.requireRole('Admin'), (request, response, next) => {
    try { response.json(confirmAdminOrderReview(db, request.auth, request.params.id, request.body)); } catch (error) { next(error); }
  });
  router.post(
    '/:id/items/:itemId/artwork',
    authMiddleware.requireRole('Customer'),
    artworkUpload.single('file'),
    async (request, response, next) => {
      let asset;
      try {
        getArtworkUploadTarget(db, request.auth, request.params.id, request.params.itemId);
        asset = await saveDesignAsset({
          file: request.file,
          assetType: 'artwork',
          uploadDirectory,
          publicBaseUrl
        });
        const order = attachOrderArtwork(
          db,
          request.auth,
          request.params.id,
          request.params.itemId,
          asset
        );
        response.status(201).json({ order });
      } catch (error) {
        if (asset) {
          try {
            await deleteDesignAsset({ fileUrl: asset.fileUrl, uploadDirectory });
          } catch (cleanupError) {
            return next(new AggregateError([error, cleanupError], 'Artwork upload failed and its temporary file could not be removed.'));
          }
        }
        next(error);
      }
    }
  );
  router.patch('/:id/preflight', (request, response, next) => {
    try {
      if (!['Supplier', 'Admin'].includes(request.auth.role)) throw httpError('Không có quyền duyệt preflight.', 403);
      response.json(updatePreflight(db, request.auth, request.params.id, request.body));
    } catch (error) { next(error); }
  });
  router.patch('/:id/status', authMiddleware.requireRole('Supplier'), (request, response, next) => {
    try { response.json(updateOrderStatus(db, request.auth, request.params.id, request.body)); } catch (error) { next(error); }
  });
  return router;
}

module.exports = { createOrderRouter };
