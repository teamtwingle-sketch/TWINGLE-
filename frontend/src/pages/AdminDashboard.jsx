
import React, { useState, useEffect, useCallback } from 'react';
import api, { getMediaUrl } from '../api/client';
import { LayoutDashboard, Users, AlertTriangle, CreditCard, Check, X, Ban, ShieldAlert, Server, Database, HardDrive, Gauge, Cpu, RefreshCw, Activity } from 'lucide-react';
import { toast } from 'react-toastify';

const AdminDashboard = () => {
    const [activeTab, setActiveTab] = useState('overview');
    const [stats, setStats] = useState(null);
    const [users, setUsers] = useState([]);
    const [reports, setReports] = useState([]);
    const [payments, setPayments] = useState([]);
    const [serverHealth, setServerHealth] = useState(null);
    const [healthLoading, setHealthLoading] = useState(false);
    const [healthError, setHealthError] = useState('');
    const [autoRefreshHealth, setAutoRefreshHealth] = useState(true);
    const [loading, setLoading] = useState(true);
    const [accessDenied, setAccessDenied] = useState(false);

    const [verifications, setVerifications] = useState([]);

    const fetchServerHealth = useCallback(async ({ silent = false } = {}) => {
        if (!silent) setHealthLoading(true);
        const start = performance.now();
        try {
            const res = await api.get('/admin/server-health/');
            const rttMs = Math.round((performance.now() - start) * 10) / 10;
            setServerHealth({ ...res.data, client_rtt_ms: rttMs });
            setHealthError('');
        } catch (err) {
            setHealthError(err.response?.data?.detail || err.response?.data?.error || 'Could not fetch server health metrics.');
        } finally {
            if (!silent) setHealthLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchStats();
        if (activeTab === 'overview') fetchServerHealth({ silent: true });
        if (activeTab === 'users') fetchUsers();
        if (activeTab === 'reports') fetchReports();
        if (activeTab === 'payments') fetchPayments();
        if (activeTab === 'verifications') fetchVerifications();
        if (activeTab === 'server') fetchServerHealth();
    }, [activeTab, fetchServerHealth]);

    useEffect(() => {
        if (activeTab !== 'server' || !autoRefreshHealth) return;
        const timer = setInterval(() => {
            fetchServerHealth({ silent: true });
        }, 10000);
        return () => clearInterval(timer);
    }, [activeTab, autoRefreshHealth, fetchServerHealth]);

    const fetchVerifications = async () => {
        try {
            const res = await api.get('/admin/verification/');
            setVerifications(res.data);
        } catch (err) { }
    };

    const handleVerification = async (id, action) => {
        try {
            await api.post(`/admin/verification/${id}/verify/`, { action });
            toast.success(`Verification ${action}ed`);
            fetchVerifications();
            fetchStats();
        } catch (err) {
            toast.error(err.response?.data?.error || err.message || 'Action Failed');
            console.error(err);
        }
    };



    const fetchStats = async () => {
        try {
            const res = await api.get('/admin/stats/');
            setStats(res.data);
            setAccessDenied(false);
            setLoading(false);
        } catch (err) {
            if (err.response?.status === 403) {
                setAccessDenied(true);
            }
            setLoading(false);
        }
    };

    const fetchUsers = async () => {
        try {
            const res = await api.get('/admin/users/');
            setUsers(res.data);
        } catch (err) { }
    };

    const fetchReports = async () => {
        try {
            const res = await api.get('/admin/reports/');
            setReports(res.data);
        } catch (err) { }
    };

    const fetchPayments = async () => {
        try {
            const res = await api.get('/admin/payments/');
            setPayments(res.data);
        } catch (err) { }
    };

    const handleBan = async (id) => {
        if (!window.confirm('Ban this user permanently?')) return;
        try {
            await api.post(`/admin/users/${id}/ban/`);
            toast.success('User banned');
            fetchUsers();
            if (activeTab === 'reports') fetchReports();
            fetchStats();
        } catch (err) {
            toast.error(err.response?.data?.error || 'Failed to ban user');
        }
    };

    const handleUnban = async (id) => {
        if (!window.confirm('Restore this user account to active?')) return;
        try {
            await api.post(`/admin/users/${id}/unban/`);
            toast.success('User unbanned');
            fetchUsers();
            fetchStats();
        } catch (err) {
            toast.error(err.response?.data?.error || 'Failed to unban user');
        }
    };

    const handleResolve = async (id) => {
        try {
            await api.post(`/admin/reports/${id}/resolve/`);
            toast.success('Report resolved');
            fetchReports();
            fetchStats();
        } catch (err) {
            toast.error(err.response?.data?.error || 'Failed to resolve report');
        }
    };

    const handlePayment = async (id, action) => {
        try {
            await api.post(`/admin/payments/${id}/${action}/`);
            toast.success(`Payment ${action}ed`);
            fetchPayments();
            fetchStats();
        } catch (err) {
            toast.error(err.response?.data?.error || `Failed to ${action} payment`);
        }
    };

    const myUserId = localStorage.getItem('user_id');

    if (loading) return <div className="p-8">Loading Dashboard...</div>;
    if (accessDenied) return <div className="p-8 text-center font-bold text-red-500">Admin access required.</div>;

    return (
        <div className="w-full min-w-0 p-4 sm:p-6 max-w-6xl mx-auto pb-16">
            <h1 className="app-title mb-6 flex items-center gap-2">
                <ShieldAlert className="text-brand-primary" /> Admin Dashboard
            </h1>

            {/* Stats Overview */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-4 mb-6">
                <StatCard icon={<Users />} label="Total Users" value={stats?.total_users} color="bg-blue-500" />
                <StatCard icon={<Users />} label="New Today" value={stats?.new_users_today} color="bg-indigo-500" />
                <StatCard icon={<Check />} label="Active Premium" value={stats?.premium_users} color="bg-amber-500" />
                <StatCard icon={<CreditCard />} label="Revenue" value={`₹${stats?.total_revenue || 0}`} color="bg-green-600" />
                <StatCard icon={<Check />} label="Verified" value={stats?.verified_users} color="bg-teal-500" />
                <StatCard icon={<AlertTriangle />} label="Pending Verif." value={stats?.pending_verifications} color="bg-orange-500" />
                <StatCard icon={<AlertTriangle />} label="Pending Reports" value={stats?.pending_reports} color="bg-red-500" />
                <StatCard icon={<CreditCard />} label="Pending Pay." value={stats?.pending_payments} color="bg-purple-500" />
                <StatCard icon={<Users />} label="Males" value={stats?.gender_split?.male} color="bg-blue-400" />
                <StatCard icon={<Users />} label="Females" value={stats?.gender_split?.female} color="bg-pink-400" />
            </div>

            {/* Tabs */}
            <div className="flex gap-2 border-b border-slate-200 mb-6 overflow-x-auto pb-3">
                <TabButton label="Overview" active={activeTab === 'overview'} onClick={() => setActiveTab('overview')} icon={<LayoutDashboard size={18} />} />
                <TabButton label="Server & DB" active={activeTab === 'server'} onClick={() => setActiveTab('server')} icon={<Server size={18} />} />
                <TabButton label={`Verifications (${stats?.pending_verifications || 0})`} active={activeTab === 'verifications'} onClick={() => setActiveTab('verifications')} icon={<Check size={18} />} />
                <TabButton label="Manage Users" active={activeTab === 'users'} onClick={() => setActiveTab('users')} icon={<Users size={18} />} />
                <TabButton label={`Reports (${stats?.pending_reports || 0})`} active={activeTab === 'reports'} onClick={() => setActiveTab('reports')} icon={<AlertTriangle size={18} />} />
                <TabButton label={`Payments (${stats?.pending_payments || 0})`} active={activeTab === 'payments'} onClick={() => setActiveTab('payments')} icon={<CreditCard size={18} />} />
            </div>

            {/* Content */}
            {activeTab === 'overview' && (
                <div className="space-y-4">
                    <div className="bg-white p-8 rounded-2xl shadow text-center text-slate-500">
                        Welcome to the Admin Control Center. Select a tab to manage resources.
                    </div>
                    {serverHealth && (
                        <div className="bg-white p-5 rounded-2xl shadow flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="flex flex-wrap items-center gap-4 text-sm">
                                <div className="flex items-center gap-2 font-bold text-slate-800">
                                    <Server size={18} className="text-brand-primary" />
                                    <span>{serverHealth.railway?.service_name || 'Backend'}</span>
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-green-100 text-green-700 uppercase">
                                        {serverHealth.railway?.environment_name}
                                    </span>
                                </div>
                                <span className="text-slate-500">
                                    API Ping: <strong className="text-slate-800">{serverHealth.client_rtt_ms} ms</strong>
                                </span>
                                <span className="text-slate-500">
                                    DB Ping: <strong className="text-slate-800">{serverHealth.database?.ping_ms ?? '—'} ms</strong>
                                </span>
                                <span className="text-slate-500">
                                    DB Size: <strong className="text-slate-800">{serverHealth.database?.size_mb ?? '—'} MB</strong>
                                </span>
                                <span className="text-slate-500">
                                    RAM: <strong className="text-slate-800">
                                        {serverHealth.resources?.memory_used_mb ?? '—'} MB
                                        {serverHealth.resources?.memory_limit_mb ? ` / ${serverHealth.resources.memory_limit_mb} MB` : ''}
                                    </strong>
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setActiveTab('server')}
                                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 shrink-0"
                            >
                                View Server &amp; DB Details
                            </button>
                        </div>
                    )}
                </div>
            )}

            {activeTab === 'server' && (
                <ServerHealthPanel
                    health={serverHealth}
                    loading={healthLoading}
                    error={healthError}
                    autoRefresh={autoRefreshHealth}
                    onToggleAutoRefresh={() => setAutoRefreshHealth(v => !v)}
                    onRefresh={() => fetchServerHealth()}
                />
            )}

            {activeTab === 'verifications' && (
                <div className="bg-white rounded-2xl shadow overflow-hidden">
                    {verifications.length === 0 ? (
                        <div className="p-8 text-center text-slate-500">No pending verifications.</div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4">
                            {verifications.map(v => (
                                <div key={v.id} className="border rounded-xl p-4 flex gap-4">
                                    <div className="w-24 h-24 bg-slate-100 rounded-lg overflow-hidden shrink-0 border border-slate-200">
                                        {v.verification_image ? (
                                            <a href={getMediaUrl(v.verification_image)} target="_blank" rel="noreferrer">
                                                <img
                                                    src={getMediaUrl(v.verification_image)}
                                                    className="w-full h-full object-cover"
                                                    alt="Proof"
                                                />
                                            </a>
                                        ) : <div className="w-full h-full flex items-center justify-center text-xs text-slate-400 font-medium">No Image</div>}
                                    </div>
                                    <div className="flex-1">
                                        <h3 className="font-bold text-lg">{v.first_name || 'User'}{v.age ? `, ${v.age}` : ''}</h3>
                                        <p className="text-sm text-slate-500 mb-2">
                                            {v.user_email || `User ID: ${v.user_id || v.id}`}
                                        </p>
                                        <div className="flex gap-2 mt-2">
                                            <button onClick={() => handleVerification(v.id, 'approve')} className="bg-green-500 text-white px-3 py-1 rounded text-sm font-bold">Approve</button>
                                            <button onClick={() => handleVerification(v.id, 'reject')} className="bg-red-100 text-red-500 px-3 py-1 rounded text-sm font-bold border border-red-200">Reject</button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {activeTab === 'users' && (
                <div className="bg-white rounded-2xl shadow overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[640px] text-left">
                        <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                            <tr>
                                <th className="p-4">User</th>
                                <th className="p-4">Status</th>
                                <th className="p-4">Premium</th>
                                <th className="p-4">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {users.map(u => (
                                <tr key={u.id}>
                                    <td className="p-4">
                                        <div className="font-bold">{u.email}</div>
                                        <div className="text-xs text-slate-400">
                                            ID: {u.id}{u.is_staff || u.is_superuser ? ' • Staff' : ''}
                                        </div>
                                    </td>
                                    <td className="p-4"><Badge status={u.status} /></td>
                                    <td className="p-4">{u.is_premium ? (u.tier || 'Yes') : 'No'}</td>
                                    <td className="p-4">
                                        {(u.status === 'perm_banned' || u.status === 'temp_banned') ? (
                                            <button
                                                onClick={() => handleUnban(u.id)}
                                                className="text-green-600 hover:bg-green-50 px-2.5 py-1 rounded-lg text-xs font-bold border border-green-200"
                                            >
                                                Unban
                                            </button>
                                        ) : (!u.is_superuser && !u.is_staff && String(u.id) !== myUserId) ? (
                                            <button onClick={() => handleBan(u.id)} className="text-red-500 hover:bg-red-50 p-2 rounded" title="Ban User">
                                                <Ban size={18} />
                                            </button>
                                        ) : (
                                            <span className="text-xs text-slate-300 font-semibold">—</span>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    </div>
                </div>
            )}

            {activeTab === 'reports' && (
                <div className="space-y-4">
                    {reports.length === 0 && <div className="text-slate-500">No reports.</div>}
                    {reports.map(r => (
                        <div key={r.id} className="bg-white p-4 rounded-2xl shadow flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <div className="font-bold text-red-500 flex items-center gap-2">
                                    <AlertTriangle size={16} /> {r.reason}
                                    {r.reported_user_status && r.reported_user_status !== 'active' && (
                                        <Badge status={r.reported_user_status} />
                                    )}
                                </div>
                                <div className="text-sm text-slate-600 mt-1">
                                    Reported: <span className="font-semibold">{r.reported_user_email || `ID ${r.reported_user}`}</span> by <span className="font-semibold">{r.reporter_email || `ID ${r.reporter}`}</span>
                                </div>
                                {r.explanation && <div className="text-sm italic text-slate-500 mt-0.5">"{r.explanation}"</div>}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                {r.reported_user_status !== 'perm_banned' && (
                                    <button onClick={() => handleBan(r.reported_user)} className="bg-red-50 text-red-600 border border-red-200 px-3 py-2 rounded-lg text-xs font-bold hover:bg-red-100">
                                        Ban User
                                    </button>
                                )}
                                {!r.resolved ? (
                                    <button onClick={() => handleResolve(r.id)} className="bg-slate-800 text-white px-4 py-2 rounded-lg text-sm font-semibold">
                                        Resolve
                                    </button>
                                ) : <span className="text-green-500 font-bold text-sm">Resolved</span>}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {activeTab === 'payments' && (
                <div className="bg-white rounded-2xl shadow overflow-hidden">
                    {payments.length === 0 ? (
                        <div className="p-8 text-center text-slate-500">No pending payments found.</div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[680px] text-left">
                            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                                <tr>
                                    <th className="p-4">User Details</th>
                                    <th className="p-4">Plan / Date</th>
                                    <th className="p-4">Proof</th>
                                    <th className="p-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {payments.map(p => (
                                    <tr key={p.id} className="hover:bg-slate-50/50 transition-colors">
                                        <td className="p-4">
                                            <div className="font-bold text-slate-800">{p.user_email || `User ID: ${p.user ?? 'N/A'}`}</div>
                                            <div className="text-xs text-slate-400">Txn: #{p.id}{p.transaction_id ? ` • ${p.transaction_id}` : ''}</div>
                                        </td>
                                        <td className="p-4">
                                            <div className="font-bold text-brand-primary">{p.plan_name || `Plan ${p.plan}`}</div>
                                            <div className="text-xs text-slate-400">{new Date(p.created_at).toLocaleString()}</div>
                                        </td>
                                        <td className="p-4">
                                            {p.screenshot ? (
                                                <a
                                                    href={getMediaUrl(p.screenshot)}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-600 rounded-lg text-xs font-bold hover:bg-blue-100 transition-colors"
                                                >
                                                    <CreditCard size={14} /> View Proof
                                                </a>
                                            ) : <span className="text-slate-400 text-xs">No screenshot</span>}
                                        </td>
                                        <td className="p-4 text-right">
                                            {p.status === 'pending' ? (
                                                <div className="flex gap-2 justify-end">
                                                    <button
                                                        onClick={() => handlePayment(p.id, 'approve')}
                                                        className="flex items-center gap-1 bg-green-500 text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-green-600 shadow-sm active:scale-95 transition-all"
                                                    >
                                                        <Check size={14} /> Approve
                                                    </button>
                                                    <button
                                                        onClick={() => handlePayment(p.id, 'reject')}
                                                        className="flex items-center gap-1 bg-red-50 text-red-500 border border-red-100 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-red-100 transition-all"
                                                    >
                                                        <X size={14} /> Reject
                                                    </button>
                                                </div>
                                            ) : (
                                                <span className={`px-2 py-1 rounded-md text-xs font-bold uppercase ${p.status === 'approved' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                                                    }`}>
                                                    {p.status}
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

const StatCard = ({ icon, label, value, color }) => (
    <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200 flex items-center gap-2 sm:gap-3">
        <div className={`w-8 h-8 sm:w-10 sm:h-10 [&>svg]:w-5 shrink-0 rounded-xl flex items-center justify-center text-white ${color}`}>
            {icon}
        </div>
        <div>
            <div className="text-lg break-all font-bold">{value || 0}</div>
            <div className="text-xs text-slate-600 font-medium">{label}</div>
        </div>
    </div>
);

const TabButton = ({ label, active, onClick, icon }) => (
    <button
        onClick={onClick}
        aria-pressed={active}
        className={`px-4 py-3 text-sm rounded-full font-bold flex items-center gap-2 whitespace-nowrap transition-colors ${active ? 'bg-slate-800 text-white' : 'bg-white text-slate-500 hover:bg-slate-100'
            }`}
    >
        {icon} {label}
    </button>
);

const Badge = ({ status }) => {
    const colors = {
        active: 'bg-green-100 text-green-700',
        perm_banned: 'bg-red-100 text-red-700',
        temp_banned: 'bg-rose-100 text-rose-700',
        under_review: 'bg-orange-100 text-orange-700'
    };
    return (
        <span className={`px-2 py-1 rounded-md text-xs font-bold uppercase ${colors[status] || 'bg-slate-100'}`}>
            {status}
        </span>
    );
};

const formatUptime = (seconds) => {
    if (typeof seconds !== 'number' || seconds < 0) return '—';
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (d > 0) return `${d}d ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m ${s}s`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
};

const getBarColor = (pct) => {
    if (pct === null || pct === undefined) return 'bg-slate-400';
    if (pct >= 85) return 'bg-red-500';
    if (pct >= 70) return 'bg-amber-500';
    return 'bg-emerald-500';
};

const LatencyBadge = ({ ms, fastLimit = 200, slowLimit = 600 }) => {
    if (ms === null || ms === undefined) return null;
    const isFast = ms <= fastLimit;
    const isModerate = ms > fastLimit && ms <= slowLimit;
    return (
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
            isFast ? 'bg-emerald-100 text-emerald-700' : isModerate ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'
        }`}>
            {isFast ? 'Fast' : isModerate ? 'Moderate' : 'Slow'}
        </span>
    );
};

const UsageBar = ({ pct }) => {
    if (pct === null || pct === undefined) return null;
    const width = Math.min(100, Math.max(2, pct));
    return (
        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-2">
            <div className={`h-full rounded-full transition-all ${getBarColor(pct)}`} style={{ width: `${width}%` }} />
        </div>
    );
};

const ServerHealthPanel = ({ health, loading, error, autoRefresh, onToggleAutoRefresh, onRefresh }) => {
    if (loading && !health) {
        return <div className="bg-white p-8 rounded-2xl shadow text-center text-slate-500">Measuring Railway &amp; PostgreSQL metrics...</div>;
    }
    if (error && !health) {
        return (
            <div className="bg-white p-8 rounded-2xl shadow text-center space-y-3">
                <p className="text-red-500 font-semibold">{error}</p>
                <button
                    type="button"
                    onClick={onRefresh}
                    className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                >
                    Retry
                </button>
            </div>
        );
    }
    if (!health) return null;

    const { speed, railway, runtime, resources, database, storage, traffic, record_counts } = health;
    const disk = resources?.disk || {};
    const topTables = Array.isArray(database?.top_tables) ? database.top_tables : [];

    return (
        <div className="space-y-6">
            {/* Control Strip */}
            <div className="bg-white p-4 rounded-2xl shadow flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className={`px-2.5 py-1 rounded-full font-black uppercase ${
                        railway?.is_railway ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-600'
                    }`}>
                        {railway?.is_railway ? 'Railway Hosted' : 'Local / Container'}
                    </span>
                    <span className="font-semibold text-slate-700">{railway?.service_name}</span>
                    <span>•</span>
                    <span className="capitalize">{railway?.environment_name}</span>
                    {railway?.commit_sha && (
                        <>
                            <span>•</span>
                            <code className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">{railway.commit_sha}</code>
                        </>
                    )}
                    {health.checked_at && (
                        <>
                            <span>•</span>
                            <span>Updated {new Date(health.checked_at).toLocaleTimeString()}</span>
                        </>
                    )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={onToggleAutoRefresh}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                            autoRefresh ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}
                    >
                        Auto-refresh: {autoRefresh ? 'ON (10s)' : 'OFF'}
                    </button>
                    <button
                        type="button"
                        onClick={onRefresh}
                        disabled={loading}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 active:scale-95 transition-all flex items-center gap-1.5 disabled:opacity-60"
                    >
                        <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                        Speed Test
                    </button>
                </div>
            </div>

            {/* Top Capacity & Speed KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* API Speed */}
                <div className="bg-white p-5 rounded-2xl shadow">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-slate-400 uppercase flex items-center gap-1.5">
                            <Gauge size={14} className="text-blue-500" /> API Speed (RTT)
                        </span>
                        <LatencyBadge ms={health.client_rtt_ms} fastLimit={250} slowLimit={700} />
                    </div>
                    <div className="text-2xl font-black text-slate-900">{health.client_rtt_ms ?? '—'} ms</div>
                    <div className="text-xs text-slate-500 mt-1">
                        Server compute: <span className="font-semibold text-slate-700">{speed?.api_compute_ms ?? '—'} ms</span>
                    </div>
                </div>

                {/* DB Latency & Connections */}
                <div className="bg-white p-5 rounded-2xl shadow">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-slate-400 uppercase flex items-center gap-1.5">
                            <Database size={14} className="text-indigo-500" /> DB Query Ping
                        </span>
                        <LatencyBadge ms={database?.ping_ms} fastLimit={25} slowLimit={100} />
                    </div>
                    <div className="text-2xl font-black text-slate-900">{database?.ping_ms ?? '—'} ms</div>
                    <div className="text-xs text-slate-500 mt-1">
                        {database?.max_connections ? (
                            <>Connections: <span className="font-semibold text-slate-700">{database.total_connections ?? 0} / {database.max_connections}</span></>
                        ) : (
                            <span>{database?.version || database?.vendor}</span>
                        )}
                    </div>
                </div>

                {/* Container RAM */}
                <div className="bg-white p-5 rounded-2xl shadow">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-slate-400 uppercase flex items-center gap-1.5">
                            <Cpu size={14} className="text-amber-500" /> Container RAM
                        </span>
                        {resources?.memory_used_pct !== null && resources?.memory_used_pct !== undefined && (
                            <span className="text-xs font-black text-slate-700">{resources.memory_used_pct}%</span>
                        )}
                    </div>
                    <div className="text-2xl font-black text-slate-900">
                        {resources?.memory_used_mb ?? '—'} MB
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                        {resources?.memory_limit_mb
                            ? `Limit: ${resources.memory_limit_mb} MB`
                            : `Process RSS: ${resources?.process_rss_mb ?? '—'} MB`}
                    </div>
                    <UsageBar pct={resources?.memory_used_pct} />
                </div>

                {/* Database Storage */}
                <div className="bg-white p-5 rounded-2xl shadow">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-slate-400 uppercase flex items-center gap-1.5">
                            <HardDrive size={14} className="text-rose-500" /> DB Storage
                        </span>
                        {database?.used_pct !== null && database?.used_pct !== undefined && (
                            <span className="text-xs font-black text-slate-700">{database.used_pct}%</span>
                        )}
                    </div>
                    <div className="text-2xl font-black text-slate-900">
                        {database?.size_mb !== null && database?.size_mb !== undefined ? `${database.size_mb} MB` : '—'}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                        {database?.limit_mb
                            ? `Limit: ${database.limit_mb} MB`
                            : `Media DB backups: ${storage?.stored_media_db?.size_mb ?? 0} MB`}
                    </div>
                    <UsageBar pct={database?.used_pct} />
                </div>
            </div>

            {/* Detailed Server Capacity + Database Storage Panels */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Left: Railway Server & Runtime Capacity */}
                <div className="bg-white p-6 rounded-2xl shadow space-y-5">
                    <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
                        <Activity size={18} className="text-brand-primary" /> Server Capacity &amp; Runtime
                    </h2>

                    <div className="grid grid-cols-2 gap-3 text-sm">
                        <MetricTile label="CPU Cores" value={resources?.cpu_cores ?? '—'} />
                        <MetricTile label="Container vCPU Limit" value={resources?.cpu_quota_vcpus ? `${resources.cpu_quota_vcpus} vCPU` : 'Unbounded / Host'} />
                        <MetricTile label="Load Average (1m/5m/15m)" value={resources?.load_avg ? resources.load_avg.join(' / ') : '—'} />
                        <MetricTile label="Process Uptime" value={formatUptime(runtime?.uptime_seconds)} />
                        <MetricTile
                            label="Container Disk Used"
                            value={disk.used_gb !== null && disk.total_gb !== null ? `${disk.used_gb} / ${disk.total_gb} GB (${disk.used_pct}%)` : '—'}
                        />
                        <MetricTile label="Container Disk Free" value={disk.free_gb !== null ? `${disk.free_gb} GB` : '—'} />
                        <MetricTile label="Python / Django" value={`${runtime?.python_version} / ${runtime?.django_version}`} />
                        <MetricTile
                            label="WebSocket Layer"
                            value={runtime?.redis_configured ? `Redis (${runtime.channel_layer})` : `${runtime?.channel_layer} (Single worker)`}
                        />
                    </div>

                    <div className="border-t pt-4">
                        <h3 className="text-xs font-bold uppercase text-slate-400 mb-3">Live User Load &amp; Throughput</h3>
                        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-center">
                            <MiniCounter label="Active 5m" value={traffic?.active_5m} highlight />
                            <MiniCounter label="Active 1h" value={traffic?.active_1h} />
                            <MiniCounter label="Active 24h" value={traffic?.active_24h} />
                            <MiniCounter label="Swipes 24h" value={traffic?.swipes_24h} />
                            <MiniCounter label="Msgs 24h" value={traffic?.messages_24h} />
                        </div>
                    </div>
                </div>

                {/* Right: PostgreSQL & Media Storage Breakdown */}
                <div className="bg-white p-6 rounded-2xl shadow space-y-5">
                    <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
                        <Database size={18} className="text-indigo-500" /> PostgreSQL &amp; Media Storage
                    </h2>

                    <div className="grid grid-cols-2 gap-3 text-sm">
                        <MetricTile label="Database Engine" value={database?.version || database?.vendor || '—'} />
                        <MetricTile
                            label="Active / Max Conn."
                            value={database?.max_connections
                                ? `${database.active_connections ?? 0} active (${database.total_connections ?? 0}/${database.max_connections})`
                                : 'Single local file'}
                        />
                        <MetricTile
                            label="Photos in DB (StoredMedia)"
                            value={`${storage?.stored_media_db?.size_mb ?? 0} MB (${storage?.stored_media_db?.files ?? 0} files)`}
                        />
                        <MetricTile
                            label="Media Folder on Disk"
                            value={`${storage?.media_disk?.size_mb ?? 0} MB (${storage?.media_disk?.files ?? 0} files)`}
                        />
                    </div>

                    {topTables.length > 0 ? (
                        <div className="border-t pt-4">
                            <h3 className="text-xs font-bold uppercase text-slate-400 mb-2">Largest PostgreSQL Tables</h3>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                    <thead className="text-slate-400 uppercase border-b">
                                        <tr>
                                            <th className="py-2 pr-3">Table</th>
                                            <th className="py-2 pr-3 text-right">Rows</th>
                                            <th className="py-2 text-right">Size</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {topTables.map((t) => (
                                            <tr key={t.table}>
                                                <td className="py-2 pr-3 font-mono text-slate-700">{t.table}</td>
                                                <td className="py-2 pr-3 text-right text-slate-600">{t.rows.toLocaleString()}</td>
                                                <td className="py-2 text-right font-bold text-slate-800">
                                                    {t.size_mb >= 1 ? `${t.size_mb} MB` : `${t.size_kb} KB`}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ) : (
                        <div className="border-t pt-4">
                            <h3 className="text-xs font-bold uppercase text-slate-400 mb-3">Database Record Counts</h3>
                            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 text-center">
                                {Object.entries(record_counts || {}).map(([key, val]) => (
                                    <MiniCounter key={key} label={key.replace('_', ' ')} value={val} />
                                ))}
                            </div>
                        </div>
                    )}

                    {!database?.limit_mb && (
                        <p className="text-[11px] text-slate-400 bg-slate-50 p-3 rounded-xl border border-slate-100">
                            Tip: Set <code className="text-slate-600 font-semibold">DB_STORAGE_LIMIT_MB</code> (and optionally{' '}
                            <code className="text-slate-600 font-semibold">SERVER_RAM_LIMIT_MB</code>) in Railway Variables to track exact % against your billing plan limit.
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
};

const MetricTile = ({ label, value }) => (
    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
        <div className="text-[11px] font-bold text-slate-400 uppercase">{label}</div>
        <div className="font-bold text-slate-800 mt-0.5 break-words">{value}</div>
    </div>
);

const MiniCounter = ({ label, value, highlight = false }) => (
    <div className={`p-2.5 rounded-xl border ${highlight ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-100'}`}>
        <div className={`text-lg font-black ${highlight ? 'text-emerald-700' : 'text-slate-800'}`}>{value ?? 0}</div>
        <div className="text-[10px] font-bold text-slate-500 uppercase truncate">{label}</div>
    </div>
);

export default AdminDashboard;
