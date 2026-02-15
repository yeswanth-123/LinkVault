import { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getPasteMeta, accessPaste, downloadFile, confirmDownload } from '../services/api';
import toast from 'react-hot-toast';

// View paste content with password authentication, expiry checking, view counting, and file download
export default function ViewPage() {
  const { id } = useParams();
  const [meta, setMeta] = useState(null);
  const [content, setContent] = useState(null);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [accessing, setAccessing] = useState(false);
  const [error, setError] = useState(null);

  const [accessedPassword, setAccessedPassword] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const hasFetched = useRef(false);

  useEffect(() => {
    if (hasFetched.current) return;
    hasFetched.current = true;
    fetchMeta();
  }, [id]);

  useEffect(() => {
    const expiresAt = content?.expiresAt || meta?.expiresAt;
    if (!expiresAt || error) return;

    const checkExpiry = () => {
      if (new Date(expiresAt) <= new Date()) {
        setError({ type: 'expired', message: 'This content has expired.' });
        setContent(null);
        setMeta(null);
        toast.error('This paste has expired.');
      }
    };

    checkExpiry();
    const interval = setInterval(checkExpiry, 1000);
    return () => clearInterval(interval);
  }, [content?.expiresAt, meta?.expiresAt, error]);

  const fetchMeta = async () => {
    try {
      setLoading(true);
      const data = await getPasteMeta(id);
      setMeta(data);
      if (!data.isPasswordProtected) {
        await handleAccess(null);
      }
    } catch (err) {
      const status = err.response?.status;
      const msg = err.response?.data?.error || 'Content not found.';
      if (status === 410) {
        setError({ type: 'expired', message: msg });
      } else if (status === 404) {
        setError({ type: 'notfound', message: msg });
      } else {
        setError({ type: 'error', message: msg });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAccess = async (pwd) => {
    try {
      setAccessing(true);
      const data = await accessPaste(id, pwd);
      setContent(data);
      setAccessedPassword(pwd);
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to access content.';
      if (err.response?.status === 403) {
        toast.error('Incorrect password.');
      } else if (err.response?.status === 410) {
        setError({ type: 'expired', message: msg });
      } else {
        toast.error(msg);
      }
    } finally {
      setAccessing(false);
    }
  };

  const handlePasswordSubmit = (e) => {
    e.preventDefault();
    if (!password.trim()) {
      toast.error('Please enter the password.');
      return;
    }
    handleAccess(password);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(content.content);
    toast.success('Copied to clipboard!');
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const needsCleanup = content.isOneTime ||
        (content.maxViews && content.currentViews >= content.maxViews);

      if (content?.fileUrl && !needsCleanup) {
        const a = document.createElement('a');
        a.href = content.fileUrl;
        a.download = content.fileName || 'download';
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        toast.success('Download started!');

        try { await confirmDownload(id); } catch {}
      } else {
        const { blob, filename } = await downloadFile(id, accessedPassword);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        toast.success('Download complete!');
      }
    } catch (err) {
      const msg = err.message || 'Download failed.';
      if (err.status === 404) {
        setError({ type: 'notfound', message: msg });
        setContent(null);
      } else if (err.status === 410) {
        setError({ type: 'expired', message: msg });
        setContent(null);
      } else {
        toast.error(msg);
      }
    } finally {
      setDownloading(false);
    }
  };



  const formatFileSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  };

  // ── Loading ──
  if (loading) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-20 sm:py-28 text-center animate-fade-in">
        <div className="inline-flex items-center justify-center w-12 h-12 mb-4">
          <svg className="animate-spin w-8 h-8 text-teal-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        </div>
        <p className="text-white/30 text-sm">Decrypting content...</p>
      </div>
    );
  }

  // ── Error States ──
  if (error) {
    const config = {
      expired: {
        icon: (
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-amber-500/10 flex items-center justify-center">
            <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8 sm:w-10 sm:h-10 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        ),
        title: 'Link Expired',
      },
      notfound: {
        icon: (
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-red-500/10 flex items-center justify-center">
            <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8 sm:w-10 sm:h-10 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
        ),
        title: 'Not Found',
      },
      deleted: {
        icon: (
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-emerald-500/10 flex items-center justify-center">
            <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8 sm:w-10 sm:h-10 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </div>
        ),
        title: 'Deleted',
      },
      error: {
        icon: (
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-red-500/10 flex items-center justify-center">
            <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8 sm:w-10 sm:h-10 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
        ),
        title: 'Error',
      },
    };

    const c = config[error.type] || config.error;

    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-20 sm:py-28 text-center animate-fade-in-up">
        <div className="glass rounded-3xl p-8 sm:p-12">
          <div className="flex justify-center mb-5">{c.icon}</div>
          <h2 className="text-xl sm:text-2xl font-bold text-white mb-2">{c.title}</h2>
          <p className="text-white/40 text-sm mb-8">{error.message}</p>
          <Link
            to="/"
            className="btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm"
          >
            Create New Upload
          </Link>
        </div>
      </div>
    );
  }

  // ── Password Prompt ──
  if (meta?.isPasswordProtected && !content) {
    return (
      <div className="max-w-sm mx-auto px-4 sm:px-6 py-20 sm:py-28 animate-fade-in-up">
        <div className="glass rounded-3xl p-8 sm:p-10 text-center">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-amber-500/10 flex items-center justify-center mx-auto mb-5">
            <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8 sm:w-10 sm:h-10 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white mb-2">Protected Content</h2>
          <p className="text-white/40 text-sm mb-6">Enter the password to unlock this link.</p>
          <form onSubmit={handlePasswordSubmit}>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="input-glass w-full px-4 py-3 text-sm mb-4 text-center"
              autoFocus
            />
            <button
              type="submit"
              disabled={accessing}
              className="btn-primary w-full py-3 text-sm"
            >
              {accessing ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Verifying...
                </span>
              ) : (
                <span className="flex items-center justify-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" />
                  </svg>
                  Unlock
                </span>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ── Content Display ──
  if (content) {
    const timeRemaining = () => {
      const diff = new Date(content.expiresAt) - new Date();
      if (diff <= 0) return 'Expired';
      const mins = Math.floor(diff / 60000);
      const hrs = Math.floor(mins / 60);
      const days = Math.floor(hrs / 24);
      if (days > 0) return `${days}d ${hrs % 24}h`;
      if (hrs > 0) return `${hrs}h ${mins % 60}m`;
      return `${mins}m`;
    };

    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-14 animate-fade-in-up">
        <div className="glass rounded-3xl p-5 sm:p-8">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-4 border-b border-white/5">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
                {content.type === 'text' ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                )}
                {content.type === 'text' ? 'Shared Text' : 'Shared File'}
              </h2>
              <span className="text-white/25 text-xs flex items-center gap-1 mt-1">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                {new Date(content.createdAt).toLocaleDateString()}
              </span>
            </div>
          </div>

          {/* Security & Status Badge Bar */}
          <div className="flex flex-wrap items-center gap-2 mb-5">
            {/* Expiry Badge */}
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/8 border border-amber-500/15 text-xs">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="text-amber-400/80">{timeRemaining()} left</span>
            </span>

            {/* Password Badge */}
            {meta?.isPasswordProtected && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-500/8 border border-purple-500/15 text-xs">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                <span className="text-purple-400/80">Password Protected</span>
              </span>
            )}

            {/* View Count Badge */}
            {(content.currentViews != null) && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/8 border border-cyan-500/15 text-xs">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
                <span className="text-cyan-400/80">
                  {content.currentViews}{content.maxViews ? `/${content.maxViews}` : ''} {content.currentViews === 1 ? 'view' : 'views'}
                </span>
              </span>
            )}

            {/* One-time Badge */}
            {content.isOneTime && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/8 border border-red-500/15 text-xs">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
                </svg>
                <span className="text-red-400/80">Burns after reading</span>
              </span>
            )}
          </div>

          {/* Text Content */}
          {content.type === 'text' && (
            <div className="mb-6">
              <div className="rounded-2xl bg-white/5 border border-white/5 p-4 sm:p-5 max-h-80 sm:max-h-96 overflow-y-auto">
                <pre className="text-white/80 text-sm whitespace-pre-wrap font-mono break-words leading-relaxed">{content.content}</pre>
              </div>
              <button
                onClick={handleCopy}
                className="btn-primary mt-4 px-5 py-3 text-sm flex items-center gap-2"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                </svg>
                Copy to Clipboard
              </button>
            </div>
          )}

          {/* File Content */}
          {content.type === 'file' && (
            <div className="mb-6">
              <div className="rounded-2xl bg-white/5 border border-white/5 p-6 sm:p-8 text-center">
                <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-violet-500/10 flex items-center justify-center">
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-7 h-7 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <p className="text-white font-medium text-base sm:text-lg">{content.fileName}</p>
                <p className="text-white/30 text-sm mt-1">
                  {formatFileSize(content.fileSize)} &bull; {content.fileType}
                </p>
              </div>
              <button
                onClick={handleDownload}
                disabled={downloading}
                className="btn-primary mt-4 w-full py-3.5 text-sm flex items-center justify-center gap-2"
              >
                {downloading ? (
                  <>
                    <svg className="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Downloading...
                  </>
                ) : (
                  <>
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    Download File
                  </>
                )}
              </button>
            </div>
          )}


        </div>
      </div>
    );
  }

  return null;
}
