# LinkVault Database Schema

## Overview

LinkVault uses **MongoDB** as the primary database for storing user accounts and paste metadata, and **Supabase Storage** for file uploads.

- **Database**: MongoDB Atlas
- **ODM**: Mongoose (v8.23)
- **File Storage**: Supabase Storage
- **Storage Bucket**: `uploads`

---

## Collections

### 1. **users**

Stores registered user accounts for authentication and ownership tracking.

#### Schema

| Field          | Type       | Required | Unique | Default | Description                              |
|----------------|------------|----------|--------|---------|------------------------------------------|
| `_id`          | ObjectId   | Yes      | Yes    | Auto    | MongoDB document ID                      |
| `name`         | String     | Yes      | No     | —       | User's display name (trimmed)            |
| `email`        | String     | Yes      | Yes    | —       | User's email (lowercase, trimmed)        |
| `passwordHash` | String     | Yes      | No     | —       | bcrypt hash of user's password (10 rounds) |
| `createdAt`    | Date       | Yes      | No     | Auto    | Account creation timestamp               |
| `updatedAt`    | Date       | Yes      | No     | Auto    | Last update timestamp                    |

#### Indexes

- **Primary**: `_id` (default MongoDB index)
- **Unique**: `email` (ensures no duplicate email addresses)

#### Constraints

- `email`: Valid email format, lowercase
- `name`: Whitespace trimmed
- `passwordHash`: bcrypt hashed (10 rounds)
- JWT tokens used for authentication (7-day expiry)

---

### 2. **pastes**

Stores paste metadata for both text snippets and file uploads.

#### Schema

| Field          | Type       | Required | Unique | Default | Indexed    | Description                                           |
|----------------|------------|----------|--------|---------|------------|-------------------------------------------------------|
| `_id`          | ObjectId   | Yes      | Yes    | Auto    | Yes        | MongoDB document ID                                   |
| `pasteId`      | String     | Yes      | Yes    | nanoid  | Yes        | Public paste identifier (10 chars, URL-safe)          |
| `title`        | String     | No       | No     | `null`  | No         | Optional paste title (auth users only, max 100 chars) |
| `type`         | String     | Yes      | No     | —       | No         | Paste type: `'text'` or `'file'`                      |
| `content`      | String     | No       | No     | `null`  | No         | Text content (only for `type: 'text'`)                |
| `filePath`     | String     | No       | No     | `null`  | No         | Supabase storage path (for deletion)                  |
| `fileUrl`      | String     | No       | No     | `null`  | No         | Supabase public URL (for downloads)                   |
| `fileName`     | String     | No       | No     | `null`  | No         | Original filename with extension                      |
| `fileSize`     | Number     | No       | No     | `null`  | No         | File size in bytes                                    |
| `fileType`     | String     | No       | No     | `null`  | No         | MIME type (e.g., `image/png`)                         |
| `passwordHash` | String     | No       | No     | `null`  | No         | bcrypt hash if paste is password-protected            |
| `isOneTime`    | Boolean    | No       | No     | `false` | No         | Burn-after-read: delete after first access            |
| `maxViews`     | Number     | No       | No     | `null`  | No         | Delete after N views (null = unlimited)               |
| `currentViews` | Number     | No       | No     | `0`     | No         | Current view count (incremented on access)            |
| `userId`       | ObjectId   | No       | No     | `null`  | No         | Reference to `users._id` (null for anonymous pastes)  |
| `expiresAt`    | Date       | Yes      | No     | —       | Yes (TTL)  | Expiry timestamp (auto-deletes after this time)       |
| `createdAt`    | Date       | Yes      | No     | Auto    | No         | Paste creation timestamp                              |
| `updatedAt`    | Date       | Yes      | No     | Auto    | No         | Last update timestamp (e.g., expiry extension)        |

#### Indexes

- **Primary**: `_id` (default MongoDB index)
- **Unique**: `pasteId` (ensures no duplicate short IDs)
- **Standard Index**: `pasteId` (fast lookups by public ID)
- **TTL Index**: `expiresAt` with `expireAfterSeconds: 0` (auto-deletes expired pastes)

#### Constraints

- `type`: Either `'text'` or `'file'`
- `title`: Max 100 characters (authenticated users only)
- `content`: Required for text pastes, null for files
- `filePath`, `fileUrl`, `fileName`, `fileSize`, `fileType`: Required for file pastes, null for text
- `maxViews`: Positive integer ≥ 1 if set
- `currentViews`: Auto-incremented on access
- `expiresAt`: Max 24 hours (anonymous) or 90 days (authenticated)
- `passwordHash`: bcrypt hashed if paste is password-protected

#### Relationships

- **users → pastes**: One-to-Many
  - `pastes.userId` references `users._id`
  - Anonymous pastes have `userId = null`

---

## File Storage (Supabase)

Files are stored in Supabase Storage with unique identifiers. Each file is linked to its paste record via the `filePath` field.

**File Operations**:
- Upload with metadata (filename, size, MIME type)
- Download via signed URLs (1-hour expiry)
- Automatic cleanup on paste expiry or deletion

---

## Auto-Delete (TTL Index)

MongoDB automatically deletes expired pastes using a TTL index on the `expiresAt` field.


A background cron job also runs every minute to clean up associated files from Supabase Storage before MongoDB removes the records.

---

## Example Documents

### User Document

```json
{
  "_id": "507f1f77bcf86cd799439011",
  "name": "Alice Johnson",
  "email": "alice@example.com",
  "passwordHash": "$2a$10$hashed_password_here",
  "createdAt": "2026-02-10T08:30:00.000Z",
  "updatedAt": "2026-02-10T08:30:00.000Z"
}
```

### Text Paste Document (Authenticated, Password-Protected)

```json
{
  "_id": "507f1f77bcf86cd799439012",
  "pasteId": "Abc123XyZ0",
  "title": "API Keys - Production",
  "type": "text",
  "content": "API_KEY=sk_live_12345...",
  "filePath": null,
  "fileUrl": null,
  "fileName": null,
  "fileSize": null,
  "fileType": null,
  "passwordHash": "$2a$10$hashed_password_here",
  "isOneTime": false,
  "maxViews": 5,
  "currentViews": 2,
  "userId": "507f1f77bcf86cd799439011",
  "expiresAt": "2026-02-17T12:00:00.000Z",
  "createdAt": "2026-02-15T09:00:00.000Z",
  "updatedAt": "2026-02-15T10:30:00.000Z"
}
```

### File Paste Document (Anonymous, One-Time View)

```json
{
  "_id": "507f1f77bcf86cd799439013",
  "pasteId": "Qrs456Tuv9",
  "title": null,
  "type": "file",
  "content": null,
  "filePath": "unique_id-presentation.pdf",
  "fileUrl": "https://storage.example.com/uploads/unique_id-presentation.pdf",
  "fileName": "presentation.pdf",
  "fileSize": 2457600,
  "fileType": "application/pdf",
  "passwordHash": null,
  "isOneTime": true,
  "maxViews": null,
  "currentViews": 0,
  "userId": null,
  "expiresAt": "2026-02-16T09:00:00.000Z",
  "createdAt": "2026-02-15T09:00:00.000Z",
  "updatedAt": "2026-02-15T09:00:00.000Z"
}
```

---

## Notes

- All timestamps are stored in UTC
- `pasteId` uses nanoid (10 characters, URL-safe)
- Text content size limit: 16 MB (MongoDB max document size)
- Files stored externally in Supabase Storage (max 50 MB per file)
- Passwords stored as bcrypt hashes
- Background cleanup job ensures orphaned files are removed
