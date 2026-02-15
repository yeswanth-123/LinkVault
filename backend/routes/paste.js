const express = require('express');
const router = express.Router();
const multer = require('multer');
const { nanoid } = require('nanoid');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { Paste } = require('../models/database');
const { uploadToSupabase, deleteFromSupabase, downloadFromSupabase, getSignedDownloadUrl } = require('../config/supabase');
const { optionalAuth, requireAuth } = require('../middleware/auth');

// Rate limiter for paste creation (20 pastes per minute)
const createPasteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many pastes created. Please wait a minute.' },
  skip: () => process.env.DISABLE_RATE_LIMIT === 'true',
});

// Rate limiter for accessing pastes (30 attempts per minute)
const accessPasteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many access attempts. Please slow down.' },
  skip: () => process.env.DISABLE_RATE_LIMIT === 'true',
});

// Blocked file types (executables and installers)
const BLOCKED_MIME_TYPES = new Set([
  'application/x-msdownload', 'application/x-msdos-program', 'application/x-executable',
  'application/x-elf', 'application/x-dosexec', 'application/x-msi',
  'application/x-ms-installer', 'application/x-bat', 'application/x-cmd',
  'application/x-com', 'application/x-scr', 'application/x-pif',
  'application/vnd.microsoft.portable-executable',
]);

// Blocked file extensions (fallback for spoofed MIME types)
const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.com', '.msi', '.scr', '.pif',
  '.dll', '.sys', '.drv', '.cpl', '.inf', '.reg',
]);

const ANON_MAX_EXPIRY_MS = 24 * 60 * 60 * 1000;
const AUTH_MAX_EXPIRY_MS = 90 * 24 * 60 * 60 * 1000;

// Configure multer for in-memory file uploads with security filters
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = '.' + file.originalname.split('.').pop().toLowerCase();
    if (BLOCKED_MIME_TYPES.has(file.mimetype)) {
      cb(new Error(`File type not allowed: ${file.mimetype}. Executable files are blocked.`));
    } else if (BLOCKED_EXTENSIONS.has(ext)) {
      cb(new Error(`File extension not allowed: ${ext}. Executable files are blocked.`));
    } else {
      cb(null, true);
    }
  }
});

// Create new text or file paste with expiry, optional password, and burn-after-read
router.post('/', createPasteLimiter, optionalAuth, (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({ error: 'File too large. Maximum size is 50 MB.' });
        }
        return res.status(400).json({ error: err.message });
      }
      return res.status(400).json({ error: err.message });
    }
    next();
  });
}, async (req, res) => {
  try {
    const { text, expiresAt, password, isOneTime, maxViews, title } = req.body;
    const file = req.file;

    if (!text && !file) {
      return res.status(400).json({ error: 'Please provide either text or a file.' });
    }
    if (text && file) {
      return res.status(400).json({ error: 'Please provide only text or a file, not both.' });
    }

    if (text && text.length > 500000) {
      return res.status(400).json({ error: 'Text content too large. Maximum 500,000 characters.' });
    }

    const id = nanoid(12);
    const isAuthenticated = !!req.user;
    const maxExpiryMs = isAuthenticated ? AUTH_MAX_EXPIRY_MS : ANON_MAX_EXPIRY_MS;
    let expiry;
    
    if (expiresAt) {
      const expiryDate = new Date(expiresAt);
      if (isNaN(expiryDate.getTime())) {
        return res.status(400).json({ error: 'Invalid expiry date format.' });
      }
      if (expiryDate <= new Date()) {
        return res.status(400).json({ error: 'Expiry date must be in the future.' });
      }
      const diffMs = expiryDate.getTime() - Date.now();
      if (diffMs > maxExpiryMs) {
        if (!isAuthenticated) {
          return res.status(400).json({
            error: 'Anonymous users can set expiry up to 24 hours. Sign in to set expiry up to 3 months.',
            maxExpiry: '24 hours',
            requiresAuth: true,
          });
        } else {
          return res.status(400).json({
            error: 'Maximum expiry is 3 months (90 days).',
            maxExpiry: '90 days',
          });
        }
      }
      expiry = expiryDate;
    } else {
      expiry = new Date(Date.now() + 10 * 60 * 1000);
    }

    let passwordHash = null;
    if (password && password.trim() !== '') {
      passwordHash = await bcrypt.hash(password, 10);
    }

    const oneTime = isOneTime === 'true' || isOneTime === true;
    let views = null;
    if (maxViews !== undefined && maxViews !== null && maxViews !== '') {
      views = parseInt(maxViews, 10);
      if (isNaN(views) || views < 1) {
        return res.status(400).json({ error: 'Max views must be a positive integer.' });
      }
    }

    const pasteTitle = (req.user && title && typeof title === 'string' && title.trim())
      ? title.trim().slice(0, 100)
      : null;

    const pasteData = {
      pasteId: id,
      title: pasteTitle,
      type: text ? 'text' : 'file',
      passwordHash,
      isOneTime: oneTime,
      maxViews: views,
      expiresAt: expiry,
      userId: req.user ? req.user.id : null,
    };

    if (text) {
      pasteData.content = text;
    } else {
      const storageName = `${nanoid(10)}-${file.originalname}`;
      const { storagePath, publicUrl } = await uploadToSupabase(
        storageName,
        file.buffer,
        file.mimetype
      );
      pasteData.filePath = storagePath;
      pasteData.fileUrl = publicUrl;
      pasteData.fileName = file.originalname;
      pasteData.fileSize = file.size;
      pasteData.fileType = file.mimetype;
    }

    await Paste.create(pasteData);

    res.status(201).json({
      id,
      url: `/share/${id}`,
      expiresAt: expiry.toISOString()
    });
  } catch (error) {
    console.error('Upload error:', error);

    if (error.isStorageFull) {
      return res.status(507).json({ error: 'Storage is full. Unable to upload file. Please try again later.' });
    }

    if (
      error.code === 10334 ||
      error.codeName === 'ExceededMemoryLimit' ||
      (error.message && (
        error.message.includes('quota') ||
        error.message.includes('disk full') ||
        error.message.includes('exceeded') ||
        error.message.includes('storage')
      ))
    ) {
      return res.status(507).json({ error: 'Database storage is full. Unable to save content. Please try again later.' });
    }

    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Retrieve all pastes created by authenticated user with metadata
router.get('/user/my-pastes', requireAuth, async (req, res) => {
  try {
    const pastes = await Paste.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .select('pasteId title type fileName fileSize fileType isOneTime maxViews currentViews passwordHash expiresAt createdAt');

    const now = new Date();
    const results = pastes.map(p => ({
      id: p.pasteId,
      title: p.title,
      type: p.type,
      fileName: p.fileName,
      fileSize: p.fileSize,
      fileType: p.fileType,
      isOneTime: p.isOneTime,
      maxViews: p.maxViews,
      currentViews: p.currentViews,
      hasPassword: !!p.passwordHash,
      expiresAt: p.expiresAt,
      createdAt: p.createdAt,
      isExpired: p.expiresAt <= now,
      url: `/share/${p.pasteId}`,
    }));

    res.json({ pastes: results });
  } catch (error) {
    console.error('My pastes error:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Get paste metadata without exposing protected content
router.get('/:id', async (req, res) => {
  try {
    const paste = await Paste.findOne({ pasteId: req.params.id });

    if (!paste) {
      return res.status(404).json({ error: 'Content not found or link is invalid.' });
    }

    if (paste.expiresAt <= new Date()) {
      await cleanupPaste(paste);
      return res.status(410).json({ error: 'This content has expired.' });
    }

    if (paste.maxViews && paste.currentViews >= paste.maxViews) {
      await cleanupPaste(paste);
      return res.status(410).json({ error: 'This content has reached its maximum view count.' });
    }

    const response = {
      id: paste.pasteId,
      type: paste.type,
      isPasswordProtected: !!paste.passwordHash,
      isOneTime: paste.isOneTime,
      expiresAt: paste.expiresAt,
      createdAt: paste.createdAt,
    };

    if (paste.type === 'file') {
      response.fileName = paste.fileName;
      response.fileSize = paste.fileSize;
      response.fileType = paste.fileType;
    }

    res.json(response);
  } catch (error) {
    console.error('Get paste error:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Access paste content with password validation and view count increment
router.post('/:id/access', accessPasteLimiter, optionalAuth, async (req, res) => {
  try {
    const paste = await Paste.findOne({ pasteId: req.params.id });

    if (!paste) {
      return res.status(404).json({ error: 'Content not found or link is invalid.' });
    }

    const isOwner = req.user && paste.userId && paste.userId.toString() === req.user.id;

    if (paste.expiresAt <= new Date() && !isOwner) {
      await cleanupPaste(paste);
      return res.status(410).json({ error: 'This content has expired.' });
    }

    if (!isOwner && paste.maxViews && paste.currentViews >= paste.maxViews) {
      await cleanupPaste(paste);
      return res.status(410).json({ error: 'This content has reached its maximum view count.' });
    }

    if (paste.passwordHash && !isOwner) {
      const { password } = req.body;
      if (!password || typeof password !== 'string') {
        return res.status(401).json({ error: 'Password is required to access this content.' });
      }
      const isValid = await bcrypt.compare(password, paste.passwordHash);
      if (!isValid) {
        return res.status(403).json({ error: 'Incorrect password.' });
      }
    }

    if (!isOwner) {
      paste.currentViews += 1;
      await paste.save();
    }

    const response = {
      id: paste.pasteId,
      type: paste.type,
      expiresAt: paste.expiresAt,
      createdAt: paste.createdAt,
      currentViews: paste.currentViews,
      maxViews: paste.maxViews,
      isOneTime: paste.isOneTime,
    };

    if (paste.type === 'text') {
      response.content = paste.content;
    } else {
      response.fileName = paste.fileName;
      response.fileSize = paste.fileSize;
      response.fileType = paste.fileType;
      response.fileUrl = await getSignedDownloadUrl(paste.filePath, paste.fileName);
    }

    if (!isOwner && (paste.isOneTime || (paste.maxViews && paste.currentViews >= paste.maxViews))) {
      if (paste.type === 'text') {
        setTimeout(() => cleanupPaste(paste), 1000);
      }
    }

    res.json(response);
  } catch (error) {
    console.error('Access paste error:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Confirm file download completed and trigger cleanup for consumed pastes
router.post('/:id/downloaded', optionalAuth, async (req, res) => {
  try {
    const paste = await Paste.findOne({ pasteId: req.params.id });
    if (!paste) {
      return res.status(404).json({ error: 'Content not found.' });
    }

    const isOwner = req.user && paste.userId && paste.userId.toString() === req.user.id;
    if (paste.userId && !isOwner) {
      return res.status(403).json({ error: 'Not authorized.' });
    }

    const shouldCleanup = paste.isOneTime || (paste.maxViews && paste.currentViews >= paste.maxViews);

    if (shouldCleanup) {
      await cleanupPaste(paste);
      return res.json({ message: 'Content cleaned up after download.' });
    }

    res.json({ message: 'OK' });
  } catch (error) {
    console.error('Downloaded callback error:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Download file from storage with authentication and permission checks
router.get('/:id/download', async (req, res) => {
  try {
    const paste = await Paste.findOne({ pasteId: req.params.id });

    if (!paste) {
      return res.status(404).json({ error: 'Content not found or link is invalid.' });
    }

    if (paste.type !== 'file') {
      return res.status(400).json({ error: 'This paste does not contain a file.' });
    }

    if (paste.expiresAt <= new Date()) {
      await cleanupPaste(paste);
      return res.status(410).json({ error: 'This content has expired.' });
    }

    const isConsumed = (paste.isOneTime && paste.currentViews > 0) ||
                       (paste.maxViews && paste.currentViews > paste.maxViews);

    if (paste.maxViews && paste.currentViews > paste.maxViews) {
      await cleanupPaste(paste);
      return res.status(410).json({ error: 'This content has reached its maximum view count.' });
    }

    if (paste.passwordHash) {
      const password = req.query.password || req.headers['x-password'];
      if (!password) {
        return res.status(401).json({ error: 'Password is required.' });
      }
      const isValid = await bcrypt.compare(password, paste.passwordHash);
      if (!isValid) {
        return res.status(403).json({ error: 'Incorrect password.' });
      }
    }

    let fileBuffer;
    try {
      fileBuffer = await downloadFromSupabase(paste.filePath);
    } catch (dlErr) {
      console.error('Supabase download error:', dlErr);
      return res.status(404).json({ error: 'File not found in storage.' });
    }
    if (!fileBuffer) {
      return res.status(404).json({ error: 'File not found in storage.' });
    }

    const safeName = paste.fileName.replace(/[\r\n"]/g, '_');
    res.set({
      'Content-Type': paste.fileType || 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${safeName}"`,
      'Content-Length': fileBuffer.length,
    });
    res.send(fileBuffer);

    if (isConsumed) {
      cleanupPaste(paste).catch(err => console.error('Post-download cleanup error:', err));
    }
  } catch (error) {
    console.error('Download error:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Extend paste expiry (owner only)
router.patch('/:id/expiry', requireAuth, async (req, res) => {
  try {
    const paste = await Paste.findOne({ pasteId: req.params.id });

    if (!paste) {
      return res.status(404).json({ error: 'Content not found.' });
    }

    if (!paste.userId || paste.userId.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized. Only the owner can modify expiry.' });
    }

    const { expiresAt } = req.body;
    if (!expiresAt) {
      return res.status(400).json({ error: 'Please provide a new expiry date (expiresAt).' });
    }

    const newExpiry = new Date(expiresAt);
    if (isNaN(newExpiry.getTime())) {
      return res.status(400).json({ error: 'Invalid expiry date format.' });
    }
    if (newExpiry <= new Date()) {
      return res.status(400).json({ error: 'New expiry date must be in the future.' });
    }

    const diffMs = newExpiry.getTime() - Date.now();
    if (diffMs > AUTH_MAX_EXPIRY_MS) {
      return res.status(400).json({
        error: 'Maximum expiry is 3 months (90 days).',
        maxExpiry: '90 days',
      });
    }

    paste.expiresAt = newExpiry;
    await paste.save();

    res.json({
      message: 'Expiry updated successfully.',
      expiresAt: paste.expiresAt.toISOString(),
    });
  } catch (error) {
    console.error('Update expiry error:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Delete paste and its associated file (owner only)
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const paste = await Paste.findOne({ pasteId: req.params.id });

    if (!paste) {
      return res.status(404).json({ error: 'Content not found.' });
    }

    if (!paste.userId || paste.userId.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized. Only the owner can delete this paste.' });
    }

    await cleanupPaste(paste);
    res.json({ message: 'Content deleted successfully.' });
  } catch (error) {
    console.error('Delete error:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Remove paste document from database and file from storage
async function cleanupPaste(paste) {
  try {
    if (paste.type === 'file' && paste.filePath) {
      await deleteFromSupabase(paste.filePath);
    }
    await Paste.deleteOne({ pasteId: paste.pasteId });
  } catch (error) {
    console.error('Cleanup error:', error);
  }
}

module.exports = router;
module.exports.cleanupPaste = cleanupPaste;
