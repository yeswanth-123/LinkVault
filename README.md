# LinkVault

A secure paste sharing application for text snippets and file uploads with expiry controls, password protection, and burn-after-read functionality.


## Tech Stack

**Frontend:**
- React 19 with Vite
- Tailwind CSS for styling
- React Router for navigation
- Axios for API calls

**Backend:**
- Node.js with Express
- MongoDB for storing paste metadata and user accounts
- Supabase Storage for file uploads
- JWT for authentication
- bcrypt for password hashing

## Setup Instructions

### Prerequisites

Required software and accounts:
- Node.js (v18 or higher)
- npm or yarn
- MongoDB Atlas account (or local MongoDB)
- Supabase account (free tier supported)

### Getting Started

**1. Clone the repository**

```bash
git clone <your-repo-url>
cd Project
```

**2. Backend Setup**

```bash
cd backend
npm install
```

Create a `.env` file in the `backend` folder:

```env
PORT=4000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secret_key_here
SUPABASE_URL=your_supabase_project_url
SUPABASE_SERVICE_KEY=your_supabase_service_role_key
SUPABASE_BUCKET=uploads
```

For MongoDB Atlas: Create a cluster, obtain the connection string, and configure MONGO_URI.

For Supabase: Create a project, navigate to Settings -> API to obtain the URL and service_role key. Create a storage bucket named "uploads" with public access configured.

**3. Frontend Setup**

```bash
cd ../frontend
npm install
```

Create `.env` file in the `frontend` folder:

```env
VITE_API_URL=http://localhost:4000
```

**4. Run the Application**

Open two terminal windows:

Terminal 1 (Backend):
```bash
cd backend
npm run dev
```

Terminal 2 (Frontend):
```bash
cd frontend
npm run dev
```

Backend runs on `http://localhost:4000`, frontend on `http://localhost:3000`.

### Optional: Disable Rate Limiting for Testing

For testing purposes, rate limiting can be disabled by adding the following to backend `.env`:

```env
DISABLE_RATE_LIMIT=true
```

Remove this variable before deployment.

## API Overview

The API provides REST endpoints for authentication and paste operations.

### Authentication

**Sign Up**
```
POST /api/auth/signup
Body: { name, email, password }
Returns: { token, user }
```

**Login**
```
POST /api/auth/login
Body: { email, password }
Returns: { token, user }
```

### Paste Operations

**Create Paste**
```
POST /api/paste
Body (text): { text, expiresAt, password?, isOneTime?, maxViews?, title? }
Body (file): FormData with file + metadata
Returns: { id, url, expiresAt }
```


Anonymous users: 24-hour maximum expiry, no title storage.
Authenticated users: 90-day maximum expiry, title support enabled.

**Get Paste Metadata**
```
GET /api/paste/:id
Returns: { id, type, isPasswordProtected, expiresAt, ... }
```

**Access Paste Content**
```
POST /api/paste/:id/access
Body: { password? }
Returns: { content } for text, { fileUrl } for files
```

View count incrementation occurs during this request. The workflow is: GET paste metadata to check password requirement, then POST to /access with password to retrieve content.



**My Pastes (Auth Required)**
```
GET /api/paste/my
Headers: Authorization: Bearer <token>
Returns: Array of user's pastes
```

**Download File**
```
GET /api/paste/:id/download
Returns: File stream
```

**Extend Expiry (Owner Only)**
```
PATCH /api/paste/:id/expiry
Body: { expiresAt }
Returns: { message, expiresAt }
```

**Delete Paste (Owner Only)**
```
DELETE /api/paste/:id
Returns: { message }
```

### Rate Limiting

The application implements smart dual-tier rate limiting to prevent abuse:

- Guest auth endpoints: 5 requests per 2 minutes
- Authenticated users: 20 requests per 3 minutes  

Implementation uses express-rate-limit with memory store. Different limits apply based on authentication status detected via JWT token presence.



## Implementation Details

### Dual Storage Architecture (MongoDB + Supabase)

The application uses a two-database approach for optimal performance:
- **MongoDB**: Stores all metadata including user accounts, paste information, expiry timestamps, view counts, and password hashes
- **Supabase Storage**: Handles binary file storage with CDN delivery

**Purpose**: This separation allows efficient querying of metadata while leveraging Supabase's built-in CDN for fast file delivery.

When a file paste expires, the cleanup process deletes the file from Supabase and the document from MongoDB.


### JWT-Based Authentication

The system implements stateless authentication using JSON Web Tokens:
- Token generation occurs on successful login/signup
- 7-day expiration period
- No server-side session storage required


**Benefits**: Eliminates the need for Redis or session storage in MongoDB. The backend verifies tokens cryptographically without database lookups.

### One-Time View Implementation

Text pastes: Document deletion occurs immediately after first access.

File pastes: Requires special handling due to download timing:
1. User accesses paste (view count incremented)
2. System checks if consumed (one-time + viewed, or maxViews reached)
3. For consumed pastes: Backend proxies the download
4. Backend downloads file from Supabase to memory
5. Streams file to user
6. Deletes file from Supabase and document from MongoDB

**Purpose**: Direct Supabase URLs would fail if the file is deleted before browser completes download. Proxying ensures complete download before cleanup.



### Password Security

All passwords undergo bcrypt hashing with 10 salt rounds:
- User account passwords
- Paste protection passwords

Verification uses bcrypt.compare() for timing-attack resistance:
```javascript
const hashedPassword = await bcrypt.hash(password, 10);
const isValid = await bcrypt.compare(inputPassword, paste.passwordHash);
```

### Expiry Management

**Limits**: 
- Anonymous users: 24 hours maximum
- Authenticated users: 90 days maximum

**Dual Cleanup System**:
1. **MongoDB TTL Index**: Auto-deletes documents when `expiresAt` timestamp is reached
2. **Cron Job**: Runs every 60 seconds, finds expired pastes, deletes files from Supabase, then removes MongoDB documents

**Purpose**: TTL index handles database cleanup automatically. Cron job ensures file storage cleanup occurs. The two systems provide redundancy.

### Owner Privileges

Paste owners receive special treatment:
- View their pastes without incrementing currentViews
- Bypass password protection
- Access expired pastes (until database cleanup occurs)
- Extend expiry timestamps
- Delete pastes manually


### State Management

The frontend uses React Context API for authentication state:
- User information (name, email, token)
- Login/logout functions
- Protected route guards

Local component state handles form inputs and paste data. No Redux or external state library is required for this application scale.

### UI Design

The interface implements dark mode exclusively with glassmorphism aesthetic (backdrop blur effects, transparency, gradients). Tailwind CSS provides utility classes for responsive design.

## Security Implementation

The application implements multiple security layers:

**Password Protection**:
- bcrypt hashing with 10 salt rounds for all passwords
- Timing-attack resistant comparison using bcrypt.compare()
- No plaintext password storage

**Authentication Security**:
- JWT tokens with 7-day expiration
- Stateless verification (no session storage)
- Authorization headers required for protected routes

**Input Validation**:
- Expiry time limits enforced (24h guest, 90d auth)
- File type blocking (.exe, .dll, .bat, .sh, .cmd blocked)
- File size limit (50MB maximum via Multer)
- NoSQL injection prevention through Mongoose parameterized queries

**HTTP Security**:
- Helmet middleware for security headers
- XSS protection enabled
- Frameguard to prevent clickjacking
- CORS configured for specific origins
- Rate limiting on all endpoints

## Features

**Paste Creation**:
- Text snippets with optional syntax highlighting
- File uploads up to 50MB
- Configurable expiry (1 hour to 90 days)
- Optional password protection
- One-time view mode
- Maximum view count limiting
- Custom titles for authenticated users

**Dashboard** (Authenticated Users):
- View all created pastes
- Real-time expiry countdown
- Statistics cards (active pastes, expiring soon, etc.)
- Search and filter by title
- Extend expiry timestamps
- Manual paste deletion
- Current view tracking

**Access Control**:
- Anonymous paste creation (24h limit)
- User authentication with JWT
- Owner-only paste management
- Password-protected paste access
- Automatic cleanup of expired content

## Technical Architecture

**Frontend Components**:
```
src/
├── pages/
│   ├── UploadPage.jsx      # Paste creation form
│   ├── ViewPage.jsx        # Paste display and download
│   ├── DashboardPage.jsx   # Owner's paste manager
│   └── AuthPage.jsx        # Login/signup forms
├── components/
│   ├── Navbar.jsx          # Navigation with auth state
│   └── Footer.jsx
└── services/
    └── api.js              # Axios HTTP client
```

**Backend Routes**:
```
routes/
├── auth.js
│   ├── POST /signup       # User registration
│   └── POST /login        # User authentication
└── paste.js
    ├── POST /paste        # Create paste
    ├── GET /paste/:id     # Get metadata
    ├── POST /paste/:id/access       # Access content
    ├── GET /paste/:id/download      # Download file
    ├── GET /paste/my                # User's pastes
    ├── PATCH /paste/:id/expiry      # Extend expiry
    └── DELETE /paste/:id            # Delete paste
```

**Database Schema**:
- Users collection: name, email, passwordHash, createdAt
- Pastes collection: pasteId, type, content/filePath, userId, expiresAt, passwordHash, isOneTime, maxViews, currentViews, title

## Performance Optimizations

**Efficient File Handling**:
- Multer memory storage for temporary uploads
- Supabase CDN for file delivery
- Signed URLs with 1-hour expiration
- Backend proxy download for consumed pastes

**Database Indexing**:
- TTL index on expiresAt for automatic cleanup
- Index on userId for fast owner queries
- Compound index on pasteId for access lookup

**Frontend Optimization**:
- React.useMemo for expensive computations
- Lazy loading for route components
- Debounced search input

## Deployment Considerations

**Environment Variables**:
Ensure all environment variables are set in production:
- Strong JWT_SECRET (minimum 32 characters)
- Production MongoDB connection string
- Supabase production credentials
- CORS origins limited to production domain
- DISABLE_RATE_LIMIT removed or set to false

**HTTPS Required**:
The application transmits JWT tokens and passwords. HTTPS must be enabled in production.

**Database Backups**:
MongoDB Atlas provides automated backups. Supabase storage should have retention policies configured.

