const express = require('express');
const router = express.Router();

// TODO: Implement service routes
// GET / - Get all services (with filters)
// GET /:id - Get service by ID
// POST / - Create new service (provider only)
// PATCH /:id - Update service (provider only)
// DELETE /:id - Delete service (provider only)
// GET /search - Search services
// GET /nearby - Get nearby services (geospatial)

router.get('/', (req, res) => {
  res.json({ message: 'Service routes - Coming soon' });
});

module.exports = router;
