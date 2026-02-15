import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getMyPastes, deletePaste, updatePasteExpiry } from '../services/api';
import toast from 'react-hot-toast';

// Dashboard for authenticated users to manage their pastes with search, filter, delete, and expiry features
export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [pastes, setPastes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [customExpiry, setCustomExpiry] = useState({});
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!user) {
      navigate('/auth');
      return;
    }
    fetchPastes();
  }, [user]);

  const fetchPastes = async () => {
    try {
      setLoading(true);
      const data = await getMyPastes();
      setPastes(data.pastes);
    } catch (err) {
      toast.error('Failed to load your pastes.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (pasteId) => {
    if (!confirm('Are you sure you want to delete this paste?')) return;
    try {
      await deletePaste(pasteId);
      setPastes((prev) => prev.filter((p) => p.id !== pasteId));
      toast.success('Paste deleted.');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete.');
    }
  };

  const handleExtendExpiry = async (pasteId, minutes) => {
    try {
      const paste = pastes.find((p) => p.id === pasteId);
      const currentExpiry = paste ? new Date(paste.expiresAt).getTime() : Date.now();
      const base = currentExpiry > Date.now() ? currentExpiry : Date.now();
      const newExpiry = new Date(base + minutes * 60 * 1000).toISOString();
      const data = await updatePasteExpiry(pasteId, newExpiry);
      setPastes((prev) =>
        prev.map((p) =>
          p.id === pasteId
            ? { ...p, expiresAt: data.expiresAt, isExpired: new Date(data.expiresAt) <= new Date() }
            : p
        )
      );
      toast.success('Expiry updated!');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update expiry.');
    }
  };

  const handleCustomExpiry = async (pasteId) => {
    const val = customExpiry[pasteId];
    if (!val) {
      toast.error('Please select a date and time.');
      return;
    }
    const newExpiry = new Date(val);
    if (isNaN(newExpiry.getTime()) || newExpiry <= new Date()) {
      toast.error('Please select a future date and time.');
      return;
    }
    try {
      const data = await updatePasteExpiry(pasteId, newExpiry.toISOString());
      setPastes((prev) =>
        prev.map((p) =>
          p.id === pasteId
            ? { ...p, expiresAt: data.expiresAt, isExpired: new Date(data.expiresAt) <= new Date() }
            : p
        )
      );
      setCustomExpiry((prev) => ({ ...prev, [pasteId]: '' }));
      toast.success('Expiry updated!');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update expiry.');
    }
  };

  const formatSize = (bytes) => {
    if (!bytes) return '—';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const timeLeft = (expiresAt) => {
    const diff = new Date(expiresAt) - new Date();
    if (diff <= 0) return 'Expired';
    const mins = Math.floor(diff / 60000);
    const hrs = Math.floor(mins / 60);
    const days = Math.floor(hrs / 24);
    if (days > 0) return `${days}d ${hrs % 24}h left`;
    if (hrs > 0) return `${hrs}h ${mins % 60}m left`;
    return `${mins}m left`;
  };

  const copyToClipboard = (text, label) => {
    navigator.clipboard.writeText(text).then(() => {
      toast.success(`${label} copied!`);
    }).catch(() => {
      toast.error('Failed to copy.');
    });
  };

  const getShareLink = (pasteId) => {
    return `${window.location.origin}/share/${pasteId}`;
  };

  const filteredPastes = useMemo(() => {
    let result = pastes;
    if (typeFilter !== 'all') {
      result = result.filter((p) => p.type === typeFilter);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter((p) => p.title && p.title.toLowerCase().includes(q));
    }
    return result;
  }, [pastes, search, typeFilter]);

  const { textCount, fileCount, activeCount, expiringSoonCount, protectedCount } = useMemo(() => {
    const now = new Date();
    return {
      textCount: pastes.filter((p) => p.type === 'text').length,
      fileCount: pastes.filter((p) => p.type === 'file').length,
      activeCount: pastes.filter((p) => {
        if (p.isExpired) return false;
        return new Date(p.expiresAt) > now;
      }).length,
      expiringSoonCount: pastes.filter((p) => {
        if (p.isExpired) return false;
        const diff = new Date(p.expiresAt) - now;
        return diff > 0 && diff <= 60 * 60 * 1000;
      }).length,
      protectedCount: pastes.filter((p) => p.hasPassword).length,
    };
  }, [pastes, tick]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <svg className="animate-spin h-8 w-8 mx-auto mb-3 text-teal-400" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <p className="text-slate-400 text-sm">Loading your pastes...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">
            <span className="text-gradient">Dashboard</span>
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            {pastes.length} paste{pastes.length !== 1 ? 's' : ''} total
          </p>
        </div>
        <Link to="/" className="btn-primary px-5 py-2.5 text-sm flex items-center gap-2 w-fit">
          <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          New Upload
        </Link>
      </div>

      {/* Stats Cards */}
      {pastes.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          <div className="glass rounded-xl p-4 border border-white/5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-teal-500/10 flex items-center justify-center shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4.5 h-4.5 text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <div>
                <p className="text-lg font-bold text-white">{pastes.length}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Total</p>
              </div>
            </div>
          </div>
          <div className="glass rounded-xl p-4 border border-white/5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-green-500/10 flex items-center justify-center shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4.5 h-4.5 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <div>
                <p className="text-lg font-bold text-white">{activeCount}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Active</p>
              </div>
            </div>
          </div>
          <div className="glass rounded-xl p-4 border border-white/5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-500/10 flex items-center justify-center shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4.5 h-4.5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <p className="text-lg font-bold text-white">{expiringSoonCount}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Expiring&nbsp;&lt;1h</p>
              </div>
            </div>
          </div>
          <div className="glass rounded-xl p-4 border border-white/5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-purple-500/10 flex items-center justify-center shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4.5 h-4.5 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <div>
                <p className="text-lg font-bold text-white">{protectedCount}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Protected</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Search & Filter Bar */}
      {pastes.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          {/* Search */}
          <div className="relative flex-1">
            <svg xmlns="http://www.w3.org/2000/svg" className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title..."
              className="input-glass w-full pl-10 pr-4 py-2.5 text-sm"
            />
          </div>
          {/* Type Filter */}
          <div className="flex gap-1.5">
            {[
              { key: 'all', label: 'All', count: pastes.length },
              { key: 'text', label: 'Text', count: textCount },
              { key: 'file', label: 'Files', count: fileCount },
            ].map((f) => (
              <button
                key={f.key}
                onClick={() => setTypeFilter(f.key)}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all duration-200 border ${
                  typeFilter === f.key
                    ? 'bg-teal-500/15 text-teal-400 border-teal-500/25'
                    : 'bg-white/5 text-slate-400 border-white/5 hover:bg-white/10 hover:text-slate-300'
                }`}
              >
                {f.label} <span className="opacity-60">({f.count})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {pastes.length === 0 && (
        <div className="space-y-6">
          <div className="glass rounded-2xl p-12 text-center border border-white/10">
            <svg xmlns="http://www.w3.org/2000/svg" className="w-16 h-16 mx-auto mb-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
            <h3 className="text-lg font-semibold text-slate-300 mb-2">No pastes yet</h3>
            <p className="text-slate-500 text-sm mb-6">Upload your first text or file to get started.</p>
            <Link to="/" className="btn-primary px-6 py-3 text-sm inline-flex items-center gap-2">
              Create Your First Paste
            </Link>
          </div>

          {/* Feature Showcase */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="glass rounded-xl p-5 border border-white/5 text-center">
              <div className="w-10 h-10 mx-auto mb-3 rounded-lg bg-teal-500/10 flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <h4 className="text-white text-sm font-semibold mb-1">Password Protection</h4>
              <p className="text-slate-500 text-xs">Add a password to lock your shared links</p>
            </div>
            <div className="glass rounded-xl p-5 border border-white/5 text-center">
              <div className="w-10 h-10 mx-auto mb-3 rounded-lg bg-amber-500/10 flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h4 className="text-white text-sm font-semibold mb-1">Expiry up to 3 Months</h4>
              <p className="text-slate-500 text-xs">Set custom expiry and extend anytime</p>
            </div>
            <div className="glass rounded-xl p-5 border border-white/5 text-center">
              <div className="w-10 h-10 mx-auto mb-3 rounded-lg bg-purple-500/10 flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
                </svg>
              </div>
              <h4 className="text-white text-sm font-semibold mb-1">Burn After Reading</h4>
              <p className="text-slate-500 text-xs">One-time view or limit view count</p>
            </div>
          </div>
        </div>
      )}

      {/* No Search Results */}
      {pastes.length > 0 && filteredPastes.length === 0 && (
        <div className="glass rounded-2xl p-8 text-center border border-white/10">
          <svg xmlns="http://www.w3.org/2000/svg" className="w-12 h-12 mx-auto mb-3 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <p className="text-slate-400 text-sm">No pastes match your search.</p>
          <button onClick={() => { setSearch(''); setTypeFilter('all'); }} className="text-teal-400 text-sm mt-2 hover:underline">
            Clear filters
          </button>
        </div>
      )}

      {/* Pastes List */}
      <div className="space-y-3">
        {filteredPastes.map((paste) => (
          <div
            key={paste.id}
            className={`glass rounded-xl p-4 sm:p-5 border transition-all duration-300 hover:border-white/20 ${
              paste.isExpired ? 'border-red-500/20 opacity-60' : 'border-white/10'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
              {/* Type Icon */}
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                paste.type === 'text'
                  ? 'bg-cyan-500/10 text-cyan-400'
                  : 'bg-purple-500/10 text-purple-400'
              }`}>
                {paste.type === 'text' ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                  </svg>
                )}
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-sm text-white truncate">
                    {paste.title || (paste.type === 'file' ? paste.fileName : 'Untitled paste')}
                  </span>
                  {paste.title && paste.type === 'file' && (
                    <span className="text-[11px] text-slate-500 truncate max-w-[140px]">{paste.fileName}</span>
                  )}
                  {paste.isExpired && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-red-500/10 text-red-400 border border-red-500/20">
                      Expired
                    </span>
                  )}
                  {paste.isOneTime && !paste.isExpired && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                      One-time
                    </span>
                  )}
                  {paste.hasPassword && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20 flex items-center gap-1">
                      <svg xmlns="http://www.w3.org/2000/svg" className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                      Locked
                    </span>
                  )}
                  {paste.maxViews && !paste.isExpired && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 flex items-center gap-1">
                      <svg xmlns="http://www.w3.org/2000/svg" className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                      {paste.currentViews}/{paste.maxViews}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 mt-1 text-xs text-slate-500">
                  <span title={`Created: ${formatDate(paste.createdAt)}`}>Expires: {formatDate(paste.expiresAt)}</span>
                  {paste.type === 'file' && <span>{formatSize(paste.fileSize)}</span>}
                  {paste.maxViews && (
                    <span>{paste.currentViews}/{paste.maxViews} views</span>
                  )}
                  <span className={paste.isExpired ? 'text-red-400' : 'text-teal-400'}>
                    {timeLeft(paste.expiresAt)}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setExpandedId(expandedId === paste.id ? null : paste.id)}
                  className="px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-slate-300 hover:text-white transition-all border border-white/5 hover:border-white/10"
                  title="Show share link"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </button>
                {!paste.isExpired && (
                  <Link
                    to={paste.url}
                    className="px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-slate-300 hover:text-white transition-all border border-white/5 hover:border-white/10"
                  >
                    View
                  </Link>
                )}
                <button
                  onClick={() => handleDelete(paste.id)}
                  className="px-3 py-2 rounded-lg bg-red-500/5 hover:bg-red-500/15 text-sm text-red-400 hover:text-red-300 transition-all border border-red-500/10 hover:border-red-500/20"
                >
                  Delete
                </button>
              </div>
            </div>

            {/* Expandable Details: Share Link */}
            {expandedId === paste.id && (
              <div className="mt-3 pt-3 border-t border-white/5 space-y-2">
                {/* Share Link */}
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 w-20 shrink-0">Share Link</span>
                  <div className="flex-1 flex items-center gap-2 min-w-0">
                    <code className="text-xs text-teal-400 bg-white/5 px-2 py-1 rounded-md truncate flex-1 font-mono">
                      {getShareLink(paste.id)}
                    </code>
                    <button
                      onClick={() => copyToClipboard(getShareLink(paste.id), 'Share link')}
                      className="shrink-0 p-1.5 rounded-md bg-teal-500/10 hover:bg-teal-500/20 text-teal-400 transition-all"
                      title="Copy share link"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                      </svg>
                    </button>
                  </div>
                </div>
                {/* Extend Expiry */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-slate-500 w-20 shrink-0">Extend By</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[
                      { label: '10m', mins: 10 },
                      { label: '1h', mins: 60 },
                      { label: '6h', mins: 360 },
                      { label: '1d', mins: 1440 },
                      { label: '7d', mins: 10080 },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        onClick={() => handleExtendExpiry(paste.id, opt.mins)}
                        className="px-2.5 py-1 rounded-md bg-purple-500/10 hover:bg-purple-500/20 text-[11px] font-medium text-purple-400 hover:text-purple-300 transition-all border border-purple-500/10 hover:border-purple-500/20"
                      >
                        +{opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                {/* Custom Date/Time Picker */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-slate-500 w-20 shrink-0">Set Expiry</span>
                  <div className="flex items-center gap-1.5 flex-wrap flex-1">
                    <input
                      type="datetime-local"
                      value={customExpiry[paste.id] || ''}
                      onChange={(e) => setCustomExpiry((prev) => ({ ...prev, [paste.id]: e.target.value }))}
                      min={new Date().toISOString().slice(0, 16)}
                      max={new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16)}
                      className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-md bg-white/5 border border-white/10 text-xs text-slate-300 focus:outline-none focus:border-purple-500/40 focus:ring-1 focus:ring-purple-500/20 transition-all [color-scheme:dark]"
                    />
                    <button
                      onClick={() => handleCustomExpiry(paste.id)}
                      disabled={!customExpiry[paste.id]}
                      className="px-3 py-1.5 rounded-md bg-purple-500/15 hover:bg-purple-500/25 text-[11px] font-medium text-purple-400 hover:text-purple-300 transition-all border border-purple-500/15 hover:border-purple-500/25 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
