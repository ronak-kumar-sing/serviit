const express = require('express');
const router = express.Router();

// TODO: Implement review routes
// GET /provider/:providerId - Get reviews for a provider
// GET /service/:serviceId - Get reviews for a service
// POST / - Create new review (after booking completion)
// PATCH /:id - Update review
// DELETE /:id - Delete review
// POST /:id/respond - Provider responds to review

router.get('/', (req, res) => {
  res.json({ message: 'Review routes - Coming soon' });
});

module.exports = router;
