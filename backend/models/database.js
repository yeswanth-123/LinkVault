const mongoose = require('mongoose');

// User schema for storing account information and authentication
const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
}, {
  timestamps: true
});

const User = mongoose.model('User', userSchema);

// Paste schema for storing text and file paste metadata
const pasteSchema = new mongoose.Schema({
  pasteId: { type: String, required: true, unique: true, index: true },
  title: { type: String, default: null, trim: true, maxlength: 100 },
  type: { type: String, required: true, enum: ['text', 'file'] },
  content: { type: String, default: null },
  filePath: { type: String, default: null },
  fileUrl: { type: String, default: null },
  fileName: { type: String, default: null },
  fileSize: { type: Number, default: null },
  fileType: { type: String, default: null },
  passwordHash: { type: String, default: null },
  isOneTime: { type: Boolean, default: false },
  maxViews: { type: Number, default: null },
  currentViews: { type: Number, default: 0 },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  expiresAt: { type: Date, required: true },
}, {
  timestamps: true
});

// Auto-delete documents when expiresAt timestamp is reached
pasteSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const Paste = mongoose.model('Paste', pasteSchema);

// Connect to MongoDB
const connectDB = async () => {
  try {
    const mongoURI = process.env.MONGO_URI || 'mongodb://localhost:27017/linkvault';
    await mongoose.connect(mongoURI);
    console.log('MongoDB connected successfully.');
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
};

module.exports = { User, Paste, connectDB };
