# AI Agent Prompt: Generate Mongoose Schemas from UI Design

## Context
You are a Senior Backend Engineer specializing in MongoDB and Mongoose. You will receive a UI design/wireframe and must generate production-ready Mongoose schemas with proper relationships, validation, and indexing.

---

## Input Provided
**UI Design showing:**
1. **User Model** with three roles:
   - Provider (with isApproved, skills/tools, experience, rates, availability, documentation, rating, completedJobs, totalEarning)
   - Customer (with bookmark, totalBooking)
   - Admin (with full access, eventOrData, canVerifyTheUser)

2. **Provider Approval Screen** showing:
   - Service details (Name, username, location, fee according to time, time of service)
   - Approval workflow

3. **Customer Booking Screen** showing:
   - Provider selection with photo/video
   - Service details (title, description, tools, both rate, rating)
   - Booking form (location, time/area, selectProviderTime, methodPayment)
   - Wait for approval status

---

## Your Task

Generate complete Mongoose schemas following these requirements:

### 1. **User Schema (Single Collection with Role Discrimination)**

**Base Fields (All Users):**
- `user_name` (unique, indexed)
- `user_phone` (validated, indexed)
- `password` (hashed using bcrypt pre-save hook, select: false)
- `email` (unique, validated, lowercase)
- `role` (enum: ['provider', 'customer', 'admin'], indexed)
- `isVerified` (boolean for email verification)
- `refreshToken` (for JWT refresh strategy)
- `lastLogin` (timestamp)
- `avatar` (object with url and publicId for Cloudinary)
- `createdAt`, `updatedAt` (timestamps: true)

**Provider-Specific Fields (providerProfile object):**
```javascript
providerProfile: {
  isApproved: Boolean (default: false, admin approval required)

  // Services provided by this provider (instead of skills)
  servicesOffered: [{
    serviceName: String (required, e.g., "Plumbing", "Home Cleaning")
    description: String (brief description of this specific service)
    category: ObjectId (ref: 'Category')
  }]

  // Portfolio media (photos and videos of work)
  portfolio: {
    photos: [{
      url: String (Cloudinary URL)
      publicId: String (Cloudinary public_id for deletion)
      caption: String (optional description)
      uploadedAt: Date (default: Date.now)
    }]
    videos: [{
      url: String (Cloudinary URL)
      publicId: String (Cloudinary public_id for deletion)
      thumbnail: String (video thumbnail URL)
      caption: String (optional description)
      duration: Number (in seconds)
      uploadedAt: Date (default: Date.now)
    }]
  }

  experience: Number (years)
  pricing: {
    hourlyRate: Number
    areaRate: Number (for area-based pricing)
    currency: String (default: 'INR')
  }
  availability: [{
    day: String (enum: days of week)
    slots: [{
      startTime: String
      endTime: String
      isBooked: Boolean
    }]
  }]
  documentation: [{
    type: String (enum: ['id_proof', 'certificate', 'license'])
    url: String
    publicId: String (Cloudinary)
  }]
  rating: {
    average: Number (0-5, default: 0)
    count: Number (default: 0)
  }
  completedJobs: Number (default: 0)
  totalEarning: Number (default: 0)
  location: {
    type: { type: String, enum: ['Point'], default: 'Point' }
    coordinates: [Number] // [longitude, latitude]
    address: String
  }
}
```

**Customer-Specific Fields (customerProfile object):**
```javascript
customerProfile: {
  bookmarks: [{ type: ObjectId, ref: 'Service' }]
  totalBookings: Number (default: 0)
}
```

**Admin-Specific Fields (adminProfile object):**
```javascript
adminProfile: {
  permissions: [String] // ['verify_providers', 'manage_users', 'view_analytics', etc.]
  canVerifyUsers: Boolean (default: true)
  eventOrData: Mixed (for analytics/logs)
}
```

**Indexes Required:**
- `{ email: 1 }` (unique)
- `{ user_name: 1 }` (unique)
- `{ role: 1 }`
- `{ 'providerProfile.isApproved': 1 }`
- `{ 'providerProfile.servicesOffered.serviceName': 1 }` (text index for search)
- `{ 'providerProfile.location': '2dsphere' }` (geospatial)

**Middleware:**
- Pre-save: Hash password if modified
- Pre-save: Update passwordChangedAt
- Instance method: `comparePassword(candidatePassword)`
- Instance method: `changedPasswordAfter(JWTTimestamp)`

---

### 2. **Service Schema**

Based on the Provider Approval Screen showing service details:

```javascript
{
  provider: ObjectId (ref: 'User', required, indexed)
  title: String (required, trim, maxlength: 100) // "Name of Service" from UI
  description: String (required, maxlength: 2000)
  category: ObjectId (ref: 'Category', required, indexed)

  // Service name from provider's offered services
  serviceName: String (required, indexed) // e.g., "Plumbing", "Electrical Work"

  // Portfolio for this specific service
  media: {
    photos: [{
      url: String (Cloudinary URL)
      publicId: String
      caption: String
      isPrimary: Boolean (default: false) // One primary photo for listing
      uploadedAt: Date (default: Date.now)
    }]
    videos: [{
      url: String (Cloudinary URL)
      publicId: String
      thumbnail: String (auto-generated thumbnail)
      caption: String
      duration: Number (in seconds)
      uploadedAt: Date (default: Date.now)
    }]
  }

  pricing: {
    type: String (enum: ['hourly', 'area_based', 'fixed'])
    hourlyRate: Number
    areaRate: Number
    currency: String (default: 'INR')
  }

  timeOfService: {
    estimatedDuration: Number (in minutes)
    unit: String (enum: ['minutes', 'hours', 'days'])
  }

  location: {
    type: { type: String, enum: ['Point'] }
    coordinates: [Number]
    address: String
    city: String (indexed)
    state: String
  }

  rating: {
    average: Number (default: 0)
    count: Number (default: 0)
  }

  isActive: Boolean (default: true)
  views: Number (default: 0)

  createdAt, updatedAt
}
```

**Indexes:**
- `{ provider: 1, isActive: 1 }`
- `{ category: 1, isActive: 1 }`
- `{ serviceName: 1 }` (text index for searching services)
- `{ location: '2dsphere' }`
- `{ 'location.city': 1 }`
- `{ 'media.photos.isPrimary': 1 }` (for quick primary image retrieval)

---

### 3. **Booking Schema**

Based on the Customer Booking Screen workflow:

```javascript
{
  bookingId: String (unique, auto-generated: 'BKG202401XXXX')

  customer: ObjectId (ref: 'User', required, indexed)
  provider: ObjectId (ref: 'User', required, indexed)
  service: ObjectId (ref: 'Service', required)

  // From booking form
  location: {
    type: String (enum: ['customer_location', 'provider_location'])
    address: String
    coordinates: [Number]
  }

  scheduledDate: Date (required, indexed)
  scheduledTime: {
    start: String (required) // "09:00"
    end: String (required)   // "11:00"
  }

  pricingDetails: {
    serviceAmount: Number (required)
    platformFee: Number
    tax: Number
    totalAmount: Number (required)
    currency: String (default: 'INR')
  }

  paymentMethod: String (enum: ['card', 'upi', 'wallet', 'cash'], required)

  // Workflow status (from "wait for approval" UI)
  status: String (
    enum: ['pending', 'approved', 'rejected', 'in_progress', 'completed', 'cancelled', 'disputed'],
    default: 'pending',
    indexed
  )

  statusHistory: [{
    status: String
    timestamp: Date (default: Date.now)
    note: String
  }]

  // Provider approval
  providerResponse: {
    status: String (enum: ['pending', 'accepted', 'rejected'])
    message: String
    respondedAt: Date
  }

  customerNotes: String
  providerNotes: String

  cancellation: {
    cancelledBy: String (enum: ['customer', 'provider', 'admin'])
    reason: String
    cancelledAt: Date
    refundStatus: String (enum: ['pending', 'processed', 'failed'])
  }

  completedAt: Date

  __v: Number (for optimistic locking - prevent double booking)

  createdAt, updatedAt
}
```

**Indexes:**
- `{ customer: 1, createdAt: -1 }`
- `{ provider: 1, createdAt: -1 }`
- `{ status: 1 }`
- `{ scheduledDate: 1 }`
- `{ bookingId: 1 }` (unique)

**Pre-save Middleware:**
- Generate unique bookingId if new
- Update statusHistory when status changes

**Prevent Double Booking Logic:**
```javascript
// Use optimistic locking with __v (version key)
const booking = await Booking.findOneAndUpdate(
  { _id: bookingId, __v: currentVersion },
  { status: 'approved', $inc: { __v: 1 } },
  { new: true }
);
```

---

### 4. **Review Schema** (Linked to Booking)

```javascript
{
  booking: ObjectId (ref: 'Booking', required, unique)
  customer: ObjectId (ref: 'User', required, indexed)
  provider: ObjectId (ref: 'User', required, indexed)

  rating: Number (required, min: 1, max: 5)
  comment: String (maxlength: 1000)

  aspects: {
    professionalism: Number (1-5)
    communication: Number (1-5)
    quality: Number (1-5)
    timeliness: Number (1-5)
  }

  response: {
    text: String (provider's response)
    respondedAt: Date
  }

  isVerified: Boolean (default: true)
  isFlagged: Boolean (default: false)

  createdAt, updatedAt
}
```

**Post-save Middleware:**
```javascript
// Automatically update provider's average rating
reviewSchema.post('save', async function() {
  // Aggregate all reviews for this provider
  // Update User.providerProfile.rating.average and count
});
```

---

### 5. **Transaction Schema** (Payment Tracking)

```javascript
{
  transactionId: String (unique, auto-generated: 'TXN202401XXXXX')
  booking: ObjectId (ref: 'Booking', required, indexed)
  customer: ObjectId (ref: 'User', required, indexed)
  provider: ObjectId (ref: 'User', required, indexed)

  amount: Number (required)
  currency: String (default: 'INR')

  type: String (enum: ['payment', 'refund', 'payout'], required)
  status: String (enum: ['pending', 'completed', 'failed', 'refunded'], default: 'pending', indexed)

  paymentGateway: String (enum: ['stripe', 'razorpay', 'paypal'])
  gatewayTransactionId: String
  gatewayResponse: Mixed

  breakdown: {
    serviceAmount: Number
    platformFee: Number
    tax: Number
    providerEarnings: Number
  }

  description: String
  failureReason: String

  createdAt, updatedAt
}
```

---

### 6. **Category Schema** (Service Categories)

```javascript
{
  name: String (required, unique, trim)
  slug: String (unique, lowercase, auto-generated)
  description: String
  icon: String (URL or icon class)
  isActive: Boolean (default: true)
  parentCategory: ObjectId (ref: 'Category', default: null) // For subcategories

  createdAt, updatedAt
}
```

**Pre-save Middleware:**
- Auto-generate slug from name (e.g., "Home Repair" → "home-repair")

---

## Output Format

Provide the complete Mongoose schemas as separate files:

1. `backend/src/models/User.js` - Complete User model with all three role profiles
2. `backend/src/models/Service.js` - Service model
3. `backend/src/models/Booking.js` - Booking model with approval workflow
4. `backend/src/models/Review.js` - Review model with post-save hooks
5. `backend/src/models/Transaction.js` - Transaction model
6. `backend/src/models/Category.js` - Category model
7. `backend/src/models/index.js` - Export all models

---

## Additional Requirements

1. **Validation Rules:**
   - Use Mongoose validators (required, enum, min, max, match, unique)
   - Add custom error messages
   - Validate phone numbers (10 digits)
   - Validate emails (regex pattern)

2. **Security:**
   - Password field must have `select: false`
   - Use bcrypt pre-save hook (cost factor: 12)
   - Store refresh tokens hashed
   - Never expose sensitive fields in API responses

3. **Performance:**
   - Add compound indexes for common query patterns
   - Use geospatial index for location-based searches
   - Index foreign keys (ObjectId references)
   - Index status fields and timestamps

4. **Business Logic:**
   - Booking status workflow enforcement
   - Prevent double-booking using optimistic locking
   - Auto-update provider ratings after reviews
   - Generate unique IDs for bookings and transactions

5. **Relationships:**
   - Use ObjectId references with `ref` for populate()
   - Add virtual populate where needed
   - Maintain referential integrity

---

## Testing Checklist

After generating schemas, verify:
- [ ] All required fields have proper validation
- [ ] Indexes are created for frequently queried fields
- [ ] Password hashing works on user creation
- [ ] Role-based fields only exist for relevant roles
- [ ] Booking workflow transitions are valid
- [ ] Double-booking prevention logic is sound
- [ ] Review post-save hook updates provider rating
- [ ] Unique constraints work (email, username, bookingId)
- [ ] Geospatial queries work for location-based search
- [ ] All timestamps are automatically managed

---

## Example Usage After Schema Generation

```javascript
// Create a provider user with services and portfolio
const provider = await User.create({
  user_name: 'john_plumber',
  email: 'john@example.com',
  password: 'SecurePass123',
  user_phone: '9876543210',
  role: 'provider',
  providerProfile: {
    servicesOffered: [
      {
        serviceName: 'Plumbing',
        description: 'Expert in residential and commercial plumbing',
        category: plumbingCategoryId
      },
      {
        serviceName: 'Pipe Fitting',
        description: 'Specialized in pipe installation and repair',
        category: plumbingCategoryId
      }
    ],
    portfolio: {
      photos: [
        {
          url: 'https://res.cloudinary.com/xxx/image1.jpg',
          publicId: 'portfolio/image1',
          caption: 'Kitchen sink installation',
          uploadedAt: new Date()
        },
        {
          url: 'https://res.cloudinary.com/xxx/image2.jpg',
          publicId: 'portfolio/image2',
          caption: 'Bathroom renovation work'
        }
      ],
      videos: [
        {
          url: 'https://res.cloudinary.com/xxx/video1.mp4',
          publicId: 'portfolio/video1',
          thumbnail: 'https://res.cloudinary.com/xxx/video1_thumb.jpg',
          caption: 'Time-lapse of complete plumbing installation',
          duration: 120 // 2 minutes
        }
      ]
    },
    experience: 5,
    pricing: { hourlyRate: 500 },
    location: {
      coordinates: [77.1025, 28.7041],
      address: 'New Delhi'
    }
  }
});

// Create a service listing with photos and videos
const service = await Service.create({
  provider: providerId,
  title: 'Professional Plumbing Services',
  description: 'Expert plumbing solutions for your home and office',
  category: plumbingCategoryId,
  serviceName: 'Plumbing',
  media: {
    photos: [
      {
        url: 'https://res.cloudinary.com/xxx/service_photo1.jpg',
        publicId: 'services/photo1',
        caption: 'Before and after kitchen plumbing',
        isPrimary: true // This will be the main listing image
      },
      {
        url: 'https://res.cloudinary.com/xxx/service_photo2.jpg',
        publicId: 'services/photo2',
        caption: 'Bathroom fixtures installation'
      }
    ],
    videos: [
      {
        url: 'https://res.cloudinary.com/xxx/service_video1.mp4',
        publicId: 'services/video1',
        thumbnail: 'https://res.cloudinary.com/xxx/video1_thumb.jpg',
        caption: 'Service demonstration video',
        duration: 90
      }
    ]
  },
  pricing: {
    type: 'hourly',
    hourlyRate: 500
  },
  location: {
    coordinates: [77.1025, 28.7041],
    address: 'New Delhi, India',
    city: 'New Delhi',
    state: 'Delhi'
  }
});

// Create a booking
const booking = await Booking.create({
  customer: customerId,
  provider: providerId,
  service: serviceId,
  location: { address: '123 Main St' },
  scheduledDate: new Date('2024-02-01'),
  scheduledTime: { start: '10:00', end: '12:00' },
  pricingDetails: { totalAmount: 1000 },
  paymentMethod: 'card'
});

// Provider approves booking
booking.status = 'approved';
booking.providerResponse = {
  status: 'accepted',
  message: 'I will be there on time',
  respondedAt: new Date()
};
await booking.save();
```

---

## Generate Now

Based on this prompt and the UI design provided, generate complete, production-ready Mongoose schemas with all validations, indexes, middleware, and relationships properly configured.