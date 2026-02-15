import { useState, useRef } from 'react';
import { uploadPaste } from '../services/api';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

// Upload text or file paste with optional password, expiry, view limits, and one-time burn-after-read feature
// Prevent uploading dangerous executable file types
const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.com', '.msi', '.scr', '.pif',
  '.dll', '.sys', '.drv', '.cpl', '.inf', '.reg',
]);

export default function UploadPage() {
  const { user } = useAuth();
  const [mode, setMode] = useState('text');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [password, setPassword] = useState('');
  const [isOneTime, setIsOneTime] = useState(false);
  const [maxViews, setMaxViews] = useState('');
  const [maxViewsError, setMaxViewsError] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const fileInputRef = useRef(null);

  const validateFile = (f) => {
    if (!f) return '';
    const ext = '.' + f.name.split('.').pop().toLowerCase();
    if (BLOCKED_EXTENSIONS.has(ext)) {
      return `File type "${ext}" is not allowed. Executable files are blocked for security.`;
    }
    if (f.size > 50 * 1024 * 1024) {
      return `File is too large (${(f.size / 1024 / 1024).toFixed(1)} MB). Maximum size is 50 MB.`;
    }
    return '';
  };

  const handleFileChange = (f) => {
    if (!f) { setFile(null); setFileError(''); return; }
    const err = validateFile(f);
    if (err) {
      setFileError(err);
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } else {
      setFileError('');
      setFile(f);
    }
  };

  const handleMaxViewsChange = (val) => {
    setMaxViews(val);
    if (val === '') { setMaxViewsError(''); return; }
    const n = parseInt(val, 10);
    if (isNaN(n) || n < 1) {
      setMaxViewsError('Must be a positive whole number.');
    } else if (val.includes('.')) {
      setMaxViewsError('Decimals are not allowed.');
    } else {
      setMaxViewsError('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (mode === 'text' && !text.trim()) {
      toast.error('Please enter some text.');
      return;
    }
    if (mode === 'file' && !file) {
      toast.error('Please select a file.');
      return;
    }
    if (fileError) {
      toast.error(fileError);
      return;
    }
    if (maxViewsError) {
      toast.error(maxViewsError);
      return;
    }
    if (maxViews && parseInt(maxViews, 10) < 1) {
      toast.error('Max views must be at least 1.');
      return;
    }
    if (user && title.length > 100) {
      toast.error('Title must be 100 characters or less.');
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      if (mode === 'text') {
        formData.append('text', text);
      } else {
        formData.append('file', file);
      }
      if (expiresAt) formData.append('expiresAt', expiresAt);
      if (user && title.trim()) formData.append('title', title.trim());
      if (password) formData.append('password', password);
      if (isOneTime) formData.append('isOneTime', 'true');
      if (!isOneTime && maxViews) formData.append('maxViews', maxViews);

      const data = await uploadPaste(formData);
      setResult(data);
      toast.success('Upload successful!');
    } catch (err) {
      const msg = err.response?.data?.error || 'Upload failed. Please try again.';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const shareUrl = result ? `${window.location.origin}/share/${result.id}` : '';

  const copyToClipboard = (text, label) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied!`);
  };

  const resetForm = () => {
    setResult(null);
    setTitle('');
    setText('');
    setFile(null);
    setFileError('');
    setExpiresAt('');
    setPassword('');
    setIsOneTime(false);
    setMaxViews('');
    setMaxViewsError('');
    setShowAdvanced(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const getMinDateTime = () => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  };

  const getMaxDateTime = () => {
    const maxMs = user ? 90 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    const max = new Date(Date.now() + maxMs);
    max.setMinutes(max.getMinutes() - max.getTimezoneOffset());
    return max.toISOString().slice(0, 16);
  };

  const expiryLabel = user ? 'up to 3 months' : 'up to 24 hrs';

  if (result) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-8 sm:py-14 animate-fade-in-up">
        <div className="glass rounded-3xl p-6 sm:p-10">
          {/* Success Icon */}
          <div className="text-center mb-8">
            <div className="relative inline-flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 mb-5">
              <div className="absolute inset-0 rounded-full bg-teal-500/20 animate-ping" style={{ animationDuration: '2s' }} />
              <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8 sm:w-10 sm:h-10 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">You&apos;re all set!</h2>
            <p className="text-white/40 mt-2 text-sm sm:text-base">Share the link below to give access.</p>
          </div>

          {/* Share Link */}
          <div className="mb-5">
            <label className="block text-xs font-medium text-white/50 mb-2 uppercase tracking-wider">Share Link</label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                className="input-glass flex-1 px-4 py-3 text-sm font-mono truncate"
              />
              <button
                onClick={() => copyToClipboard(shareUrl, 'Link')}
                className="btn-primary px-5 py-3 text-sm whitespace-nowrap flex items-center justify-center gap-2"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                </svg>
                Copy Link
              </button>
            </div>
          </div>

          {/* Expiry Chip */}
          <div className="flex items-center gap-2 mb-8 px-4 py-3 rounded-xl bg-white/5 border border-white/5">
            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-amber-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-white/40 text-sm">
              Expires <span className="text-white/60">{new Date(result.expiresAt).toLocaleString()}</span>
            </p>
          </div>

          <button
            onClick={resetForm}
            className="btn-primary w-full py-3.5 text-sm"
          >
            Create Another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8">
      {/* Hero */}
      <div className="text-center mb-5 sm:mb-8 animate-fade-in-up">
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white mb-2 sm:mb-3 leading-tight">
          Share <span className="text-gradient">Securely</span>
        </h1>
        <p className="text-white/40 text-sm sm:text-base max-w-md mx-auto">
          Upload text or files. Get an expiring link. It&apos;s that simple.
        </p>
      </div>

      {/* 3-column layout: feature cards | form | why card */}
      <div className="flex flex-col lg:flex-row gap-5 lg:gap-14 items-start justify-center">

        {/* Left — 4 Feature Cards (2x2 grid) — desktop: left side, mobile: below form (order-3) */}
        <div className="w-full lg:w-72 order-3 lg:order-1 animate-fade-in-up">
          <div className="grid grid-cols-2 gap-4">
            {/* Encrypted */}
            <div className="glass rounded-2xl p-5 text-center border border-white/5 hover:border-teal-500/20 transition-all duration-300 group">
              <div className="w-10 h-10 mx-auto mb-2.5 rounded-xl bg-teal-500/10 flex items-center justify-center group-hover:bg-teal-500/15 transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <h3 className="text-white text-xs font-semibold mb-0.5">Encrypted</h3>
              <p className="text-white/30 text-[10px] leading-relaxed">Password-protect your content</p>
            </div>
            {/* Auto-Expire */}
            <div className="glass rounded-2xl p-5 text-center border border-white/5 hover:border-amber-500/20 transition-all duration-300 group">
              <div className="w-10 h-10 mx-auto mb-2.5 rounded-xl bg-amber-500/10 flex items-center justify-center group-hover:bg-amber-500/15 transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h3 className="text-white text-xs font-semibold mb-0.5">Auto-Expire</h3>
              <p className="text-white/30 text-[10px] leading-relaxed">Self-destruct after set time</p>
            </div>
            {/* View Limits */}
            <div className="glass rounded-2xl p-5 text-center border border-white/5 hover:border-purple-500/20 transition-all duration-300 group">
              <div className="w-10 h-10 mx-auto mb-2.5 rounded-xl bg-purple-500/10 flex items-center justify-center group-hover:bg-purple-500/15 transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
              </div>
              <h3 className="text-white text-xs font-semibold mb-0.5">View Limits</h3>
              <p className="text-white/30 text-[10px] leading-relaxed">Control who sees your link</p>
            </div>
            {/* Burn After Read */}
            <div className="glass rounded-2xl p-5 text-center border border-white/5 hover:border-red-500/20 transition-all duration-300 group">
              <div className="w-10 h-10 mx-auto mb-2.5 rounded-xl bg-red-500/10 flex items-center justify-center group-hover:bg-red-500/15 transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.879 16.121A3 3 0 1012.015 11L11 14H9c0 .768.293 1.536.879 2.121z" />
                </svg>
              </div>
              <h3 className="text-white text-xs font-semibold mb-0.5">Burn After Read</h3>
              <p className="text-white/30 text-[10px] leading-relaxed">One view, then gone forever</p>
            </div>
          </div>
        </div>

        {/* Center Form — always first on mobile */}
        <div className="w-full lg:flex-1 lg:max-w-xl order-1 lg:order-2">
        <form onSubmit={handleSubmit} className="glass rounded-3xl p-5 sm:p-8 animate-fade-in-up-delay">
        {/* Mode Toggle */}
        <div className="flex gap-2 mb-6">
          <button
            type="button"
            onClick={() => { setMode('text'); setFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}
            className={`flex-1 py-3 rounded-xl font-medium text-sm transition-all duration-300 ${
              mode === 'text' ? 'toggle-active' : 'toggle-inactive'
            }`}
          >
            <span className="flex items-center justify-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Text
            </span>
          </button>
          <button
            type="button"
            onClick={() => { setMode('file'); setText(''); }}
            className={`flex-1 py-3 rounded-xl font-medium text-sm transition-all duration-300 ${
              mode === 'file' ? 'toggle-active' : 'toggle-inactive'
            }`}
          >
            <span className="flex items-center justify-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
              File
            </span>
          </button>
        </div>

        {/* Title (logged-in users only) */}
        {user && (
          <div className="mb-6">
            <label className="block text-xs font-medium text-white/50 mb-2 uppercase tracking-wider">
              Title <span className="normal-case text-white/25">(optional)</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Give your paste a name..."
              maxLength={100}
              className="input-glass w-full px-4 py-3 text-sm"
            />
          </div>
        )}

        {/* Text Input */}
        {mode === 'text' && (
          <div className="mb-6">
            <label className="block text-xs font-medium text-white/50 mb-2 uppercase tracking-wider">Your Text</label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste your text, code, or notes here..."
              rows={7}
              maxLength={500000}
              className="input-glass w-full px-4 py-3 text-sm font-mono resize-y min-h-[120px]"
            />
            <p className="text-white/20 text-xs mt-1.5">{text.length.toLocaleString()} / 500,000</p>
          </div>
        )}

        {/* File Input */}
        {mode === 'file' && (
          <div className="mb-6">
            <label className="block text-xs font-medium text-white/50 mb-2 uppercase tracking-wider">Choose File</label>
            <div
              className={`drop-zone rounded-2xl p-6 sm:p-10 text-center cursor-pointer ${fileError ? 'border-red-500/40' : ''}`}
              onClick={() => fileInputRef.current?.click()}
            >
              {file ? (
                <div className="animate-fade-in">
                  <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-teal-500/10 flex items-center justify-center">
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6 text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                  <p className="text-white font-medium text-sm sm:text-base">{file.name}</p>
                  <p className="text-white/30 text-xs sm:text-sm mt-1">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                </div>
              ) : (
                <div>
                  <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-white/5 flex items-center justify-center">
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6 text-white/30" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                    </svg>
                  </div>
                  <p className="text-white/40 text-sm">Tap to select a file</p>
                  <p className="text-white/20 text-xs mt-1">Max 50 MB &middot; No executables (.exe, .bat, etc.)</p>
                </div>
              )}
            </div>
            {fileError && (
              <p className="text-red-400 text-xs mt-2 flex items-center gap-1.5">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" />
                </svg>
                {fileError}
              </p>
            )}
            <input
              ref={fileInputRef}
              type="file"
              onChange={(e) => handleFileChange(e.target.files[0] || null)}
              className="hidden"
            />
          </div>
        )}

        {/* Expiry */}
        <div className="mb-6">
          <label className="block text-xs font-medium text-white/50 mb-2 uppercase tracking-wider">
            Expiry <span className="normal-case text-white/25">(default: 10 min · {expiryLabel})</span>
          </label>
          <input
            type="datetime-local"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            min={getMinDateTime()}
            max={getMaxDateTime()}
            className="input-glass w-full px-4 py-3 text-sm"
          />
        </div>

        {/* Advanced Toggle */}
        <button
          type="button"
          onClick={() => setShowAdvanced(!showAdvanced)}
          className="flex items-center gap-2 text-teal-400/70 hover:text-teal-400 text-sm font-medium mb-4 transition-colors"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className={`w-4 h-4 transition-transform duration-300 ${showAdvanced ? 'rotate-90' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
          Advanced Options
        </button>

        {showAdvanced && (
          <div className="animate-slide-down space-y-4 mb-6 p-4 rounded-2xl bg-white/5 border border-white/5">
            {/* Password */}
            <div>
              <label className="block text-xs font-medium text-white/50 mb-2 uppercase tracking-wider">Password Protection</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Leave empty for no password"
                className="input-glass w-full px-4 py-3 text-sm"
              />
            </div>

            {/* One-time */}
            <label className="flex items-center gap-3 cursor-pointer group">
              <div className="relative">
                <input
                  type="checkbox"
                  checked={isOneTime}
                  onChange={(e) => {
                    setIsOneTime(e.target.checked);
                    if (e.target.checked) { setMaxViews(''); setMaxViewsError(''); }
                  }}
                  className="peer sr-only"
                />
                <div className="w-5 h-5 rounded-md border border-white/15 bg-white/5 peer-checked:bg-teal-500 peer-checked:border-teal-500 transition-all flex items-center justify-center">
                  {isOneTime && (
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </div>
              </div>
              <span className="text-sm text-white/50 group-hover:text-white/70 transition-colors">
                Burn after reading (one-time view)
              </span>
            </label>

            {/* Max views */}
            <div className={isOneTime ? 'opacity-40 pointer-events-none' : ''}>
              <label className="block text-xs font-medium text-white/50 mb-2 uppercase tracking-wider">Max Views {isOneTime && <span className="text-white/30 normal-case">(disabled — burn after read is on)</span>}</label>
              <input
                type="number"
                value={maxViews}
                onChange={(e) => handleMaxViewsChange(e.target.value)}
                placeholder={isOneTime ? '1 (burn after read)' : 'Unlimited'}
                min={1}
                step={1}
                disabled={isOneTime}
                className={`input-glass w-full px-4 py-3 text-sm ${maxViewsError ? 'border-red-500/40 focus:border-red-500/60 focus:ring-red-500/20' : ''} ${isOneTime ? 'cursor-not-allowed' : ''}`}
              />
              {maxViewsError && (
                <p className="text-red-400 text-xs mt-1.5 flex items-center gap-1">
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" />
                  </svg>
                  {maxViewsError}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Submit */}
        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full py-3.5 text-sm mt-2"
        >
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <svg className="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Uploading...
            </span>
          ) : (
            <span className="flex items-center justify-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
              </svg>
              Upload &amp; Get Link
            </span>
          )}
        </button>
      </form>
      </div>{/* end center */}

        {/* Right — Why LinkVault card — desktop: right side, mobile: after feature cards (order-4) — hidden when logged in */}
        {!user && <div className="w-full lg:w-80 order-4 lg:order-3 animate-fade-in-up">
          <div className="glass rounded-2xl p-6 border border-white/5">
            <h3 className="text-white text-base font-bold mb-5 flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              Why LinkVault?
            </h3>

            {/* Feature comparison table */}
            <div className="space-y-0">
              {/* Header row */}
              <div className="flex items-center gap-2 pb-2 mb-2 border-b border-white/5">
                <span className="flex-1 text-[11px] text-white/30 uppercase tracking-wider font-medium">Feature</span>
                <span className="w-16 text-center text-[11px] text-white/30 uppercase tracking-wider font-medium">Guest</span>
                <span className="w-16 text-center text-[11px] text-teal-400/70 uppercase tracking-wider font-medium">Signed In</span>
              </div>

              {/* Rows */}
              {[
                { feature: 'Expiry limit', guest: '24 hrs', auth: '3 months' },
                { feature: 'Dashboard', guest: false, auth: true },
                { feature: 'Title & search', guest: false, auth: true },
                { feature: 'Password lock', guest: true, auth: true },
                { feature: 'View limits', guest: true, auth: true },
                { feature: 'Burn after read', guest: true, auth: true },
                { feature: 'Delete anytime', guest: false, auth: true },
                { feature: 'Extend expiry', guest: false, auth: true },
                { feature: 'Rate limits', guest: '5/2min', auth: '20/3min' },
              ].map((row, i) => (
                <div key={i} className={`flex items-center gap-2 py-2 ${i % 2 === 0 ? 'bg-white/[0.02]' : ''} rounded px-1.5`}>
                  <span className="flex-1 text-xs text-white/50">{row.feature}</span>
                  <span className="w-16 flex justify-center">
                    {typeof row.guest === 'string' ? (
                      <span className="text-[11px] text-white/40">{row.guest}</span>
                    ) : row.guest ? (
                      <svg className="w-3.5 h-3.5 text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                    ) : (
                      <svg className="w-3.5 h-3.5 text-white/15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                    )}
                  </span>
                  <span className="w-16 flex justify-center">
                    {typeof row.auth === 'string' ? (
                      <span className="text-[11px] text-teal-400">{row.auth}</span>
                    ) : row.auth ? (
                      <svg className="w-3.5 h-3.5 text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                    ) : (
                      <svg className="w-3.5 h-3.5 text-white/15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                    )}
                  </span>
                </div>
              ))}
            </div>

            {/* CTA hint */}
            {!user && (
              <div className="mt-4 pt-3 border-t border-white/5">
                <p className="text-[10px] text-teal-400/60 text-center flex items-center justify-center gap-1">
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                  </svg>
                  Sign up free to unlock all features
                </p>
              </div>
            )}
          </div>
        </div>}

      </div>{/* end 3-column flex */}
    </div>
  );
}
