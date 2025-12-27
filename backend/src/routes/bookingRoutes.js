const express = require('express');
const router = express.Router();

// TODO: Implement booking routes
// GET / - Get all bookings for current user
// GET /:id - Get booking by ID
// POST / - Create new booking (customer only)
// PATCH /:id/approve - Approve booking (provider only)
// PATCH /:id/reject - Reject booking (provider only)
// PATCH /:id/cancel - Cancel booking
// PATCH /:id/complete - Mark as completed

router.get('/', (req, res) => {
  res.json({ message: 'Booking routes - Coming soon' });
});

module.exports = router;
