const express = require('express');

function createChatRouter({ replyToChat, authMiddleware }) {
  const router = express.Router();

  router.post(
    '/',
    authMiddleware.authenticate,
    authMiddleware.requireRole('Customer', 'Supplier'),
    async (request, response, next) => {
      try {
        response.json(await replyToChat(request.body, request.auth));
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}

module.exports = { createChatRouter };
