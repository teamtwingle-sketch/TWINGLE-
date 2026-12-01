import React, { useState, useEffect, useRef, useId, useCallback } from 'react';
import { Outlet, NavLink, Navigate, Link, useLocation, useNavigate, matchPath } from 'react-router-dom';
import { Flame, Star, MessageCircle, User, ShieldAlert, Sparkles, Bell, PhoneIncoming, PhoneOff, Users, X, CheckCheck, Trash2, Lock } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'react-toastify';
import api, { getMediaUrl, getWsUrl, DEFAULT_AVATAR_PLACEHOLDER } from '../api/client';

import MatchPopup from './MatchPopup';

const AppLayout = ({ children }) => {
    const isStaff = localStorage.getItem('is_staff') === 'true';
    const location = useLocation();
    const navigate = useNavigate();
    const [unreadCount, setUnreadCount] = useState(0);
    const [matchPopupData, setMatchPopupData] = useState(null);
    const [newMatchCount, setNewMatchCount] = useState(0);
    const [myPhoto, setMyPhoto] = useState(null);
    const [incomingCall, setIncomingCall] = useState(null);
    const [profileComplete, setProfileComplete] = useState(() => {
        if (localStorage.getItem('is_staff') === 'true') return true;
        const cached = localStorage.getItem('profile_complete');
        if (cached === 'true') return true;
        if (cached === 'false') return false;
        return null;
    });
    const onboardingToastShownRef = useRef(false);

    const pathnameRef = useRef(location.pathname);
    pathnameRef.current = location.pathname;

    // Hide global header/nav only for the specific chat room
    const isChatWindow = matchPath('/chat/:userId', location.pathname);
    const isFullScreenPage = Boolean(isChatWindow);
    const isFullScreenRef = useRef(isFullScreenPage);
    isFullScreenRef.current = isFullScreenPage;

    const isProfileSetupRoute = location.pathname === '/profile-setup';
    const isAllowedStaffRoute = isStaff && location.pathname === '/admin-dashboard';
    const isOnboardingLocked = !isStaff && profileComplete === false;

    const handleMatchPopup = (matchDetails) => {
        setMatchPopupData({
            partner_id: matchDetails.user_id,
            partner_name: matchDetails.name,
            partner_photo: matchDetails.photo,
            is_initiator: true
        });
        if (pathnameRef.current !== '/matches') {
            setNewMatchCount(prev => prev + 1);
        }
        window.dispatchEvent(new Event('new-notification'));
        if (navigator.vibrate) navigator.vibrate([100, 50, 100, 50, 200]);
    };

    // Fetch Profile Completion + My Photo on Mount / Route Change / Profile Updates
    useEffect(() => {
        const fetchMyProfile = async () => {
            try {
                const res = await api.get('/profile/');
                const isComplete = isStaff ? true : Boolean(res.data?.is_profile_complete);
                localStorage.setItem('profile_complete', String(isComplete));
                setProfileComplete(isComplete);
                if (res.data.photos && res.data.photos.length > 0) {
                    setMyPhoto(getMediaUrl(res.data.photos[0].image));
                } else {
                    setMyPhoto(null);
                }
            } catch (e) { }
        };
        fetchMyProfile();

        const handleProfileUpdated = (e) => {
            if (typeof e?.detail?.is_profile_complete === 'boolean') {
                const nextComplete = isStaff ? true : e.detail.is_profile_complete;
                localStorage.setItem('profile_complete', String(nextComplete));
                setProfileComplete(nextComplete);
            } else {
                const cached = localStorage.getItem('profile_complete');
                if (cached === 'true' || cached === 'false') {
                    setProfileComplete(isStaff ? true : cached === 'true');
                }
            }
            fetchMyProfile();
        };
        window.addEventListener('profile-updated', handleProfileUpdated);

        if (location.pathname === '/matches') {
            setNewMatchCount(0);
        }
        if (isFullScreenPage) {
            setIncomingCall(null);
        }
        return () => window.removeEventListener('profile-updated', handleProfileUpdated);
    }, [location.pathname, isFullScreenPage, isStaff]);

    useEffect(() => {
        if (isOnboardingLocked && !isProfileSetupRoute && !onboardingToastShownRef.current) {
            onboardingToastShownRef.current = true;
            toast.info('Please complete your profile setup first to unlock Twingle.', {
                toastId: 'onboarding-lock-notice'
            });
        } else if (!isOnboardingLocked) {
            onboardingToastShownRef.current = false;
        }
    }, [isOnboardingLocked, isProfileSetupRoute]);

    // Poll for unread messages & incoming calls (when outside ChatWindow & profile setup complete)
    useEffect(() => {
        const token = localStorage.getItem('token');
        if (!token || profileComplete !== true) return;

        const checkUnread = async () => {
            try {
                const res = await api.get('/chats/');
                const totalUnread = Array.isArray(res.data)
                    ? res.data.reduce((acc, chat) => acc + (chat.unread_count || 0), 0)
                    : 0;
                setUnreadCount(totalUnread);
            } catch (err) {
                // silent fail
            }
        };

        const checkIncomingCalls = async () => {
            if (isFullScreenRef.current) return;
            try {
                const res = await api.get('/calls/poll/');
                if (res.data?.incoming) {
                    setIncomingCall(res.data.incoming);
                } else {
                    setIncomingCall(null);
                }
            } catch (err) { }
        };

        checkUnread();
        checkIncomingCalls();

        const unreadInterval = setInterval(checkUnread, 15000);
        const callInterval = setInterval(checkIncomingCalls, 4000);
        return () => {
            clearInterval(unreadInterval);
            clearInterval(callInterval);
        };
    }, [profileComplete]);

    // Listen for custom match event (from Discovery page)
    useEffect(() => {
        const handleNewMatch = (e) => {
            if (e.detail) {
                setMatchPopupData({
                    partner_id: e.detail.user_id,
                    partner_name: e.detail.name,
                    partner_photo: e.detail.photo,
                    is_initiator: true
                });
            }

            if (pathnameRef.current !== '/matches') {
                setNewMatchCount(prev => prev + 1);
            }
            window.dispatchEvent(new Event('new-notification'));
        };
        window.addEventListener('trigger-new-match', handleNewMatch);
        return () => window.removeEventListener('trigger-new-match', handleNewMatch);
    }, []);

    // Global WebSocket for Notifications (Matches) with auto-reconnect
    useEffect(() => {
        const token = localStorage.getItem('token');
        if (!token || profileComplete !== true) return;

        let ws = null;
        let reconnectTimer = null;
        let isUnmounting = false;

        const connect = () => {
            const wsUrl = getWsUrl(localStorage.getItem('token') || token);
            if (!wsUrl || isUnmounting) return;

            ws = new WebSocket(wsUrl);
            ws.onerror = () => { };

            ws.onmessage = (e) => {
                try {
                    const data = JSON.parse(e.data);

                    if (data.type === 'match_notification') {
                        if (!data.is_initiator) {
                            setMatchPopupData(data);

                            if (pathnameRef.current !== '/matches') {
                                setNewMatchCount(prev => prev + 1);
                            }

                            import('react-toastify').then(({ toast }) => {
                                toast.success(`It's a Match! You matched with ${data.partner_name} 💖`, {
                                    icon: '💘',
                                    autoClose: 5000
                                });
                            });

                            window.dispatchEvent(new Event('new-notification'));
                            if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
                        }
                    } else if (data.type === 'system_notification') {
                        window.dispatchEvent(new Event('new-notification'));
                        if (data.title) {
                            import('react-toastify').then(({ toast }) => {
                                toast.info(data.body ? `${data.title} — ${data.body}` : data.title, {
                                    autoClose: 5000
                                });
                            });
                        }
                    } else if (data.message && data.message.is_me === false && !isFullScreenRef.current) {
                        setUnreadCount(prev => prev + 1);
                    }
                } catch (err) { }
            };

            ws.onclose = () => {
                if (!isUnmounting) {
                    reconnectTimer = setTimeout(connect, 5000);
                }
            };
        };

        connect();

        return () => {
            isUnmounting = true;
            if (reconnectTimer) clearTimeout(reconnectTimer);
            if (ws) ws.close();
        };
    }, [profileComplete]);

    const handleAcceptGlobalCall = () => {
        if (!incomingCall) return;
        const call = incomingCall;
        setIncomingCall(null);
        navigate(`/chat/${call.caller}?acceptCall=${call.id}`);
    };

    const handleDeclineGlobalCall = async () => {
        if (!incomingCall) return;
        const callId = incomingCall.id;
        setIncomingCall(null);
        try {
            await api.post(`/calls/${callId}/end/`);
        } catch (e) { }
    };

    return (
        <div className="flex flex-col h-[100dvh] w-full bg-slate-50 overflow-hidden font-sans">
            {/* Global Incoming Call Banner (when browsing outside ChatWindow) */}
            <AnimatePresence>
                {incomingCall && !isFullScreenPage && !isOnboardingLocked && (
                    <motion.div
                        initial={{ y: -100, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: -100, opacity: 0 }}
                        className="fixed top-4 left-4 right-4 z-[80] max-w-md mx-auto bg-slate-900/95 backdrop-blur-xl text-white p-4 rounded-3xl shadow-2xl border border-white/15 flex items-center justify-between gap-3"
                    >
                        <div className="flex items-center gap-3 min-w-0">
                            <img
                                src={getMediaUrl(incomingCall.caller_photo, DEFAULT_AVATAR_PLACEHOLDER)}
                                className="w-12 h-12 rounded-full object-cover border-2 border-green-400 shrink-0"
                                alt={incomingCall.caller_name || 'Caller'}
                                onError={(e) => {
                                    e.currentTarget.onerror = null;
                                    e.currentTarget.src = DEFAULT_AVATAR_PLACEHOLDER;
                                }}
                            />
                            <div className="min-w-0">
                                <p className="text-[10px] font-black uppercase tracking-widest text-green-400 animate-pulse">Incoming Voice Call</p>
                                <h4 className="font-bold text-base truncate">{incomingCall.caller_name || 'Match'}</h4>
                            </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                onClick={handleDeclineGlobalCall}
                                className="w-11 h-11 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center text-white shadow-lg active:scale-95 transition-all"
                                title="Decline"
                            >
                                <PhoneOff size={18} />
                            </button>
                            <button
                                onClick={handleAcceptGlobalCall}
                                className="w-11 h-11 rounded-full bg-green-500 hover:bg-green-600 flex items-center justify-center text-white shadow-lg active:scale-95 transition-all animate-bounce"
                                title="Accept"
                            >
                                <PhoneIncoming size={18} />
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Global Match Popup */}
            <AnimatePresence>
                {matchPopupData && (
                    <MatchPopup
                        key="match-popup"
                        user={{ photo: myPhoto }}
                        match={{
                            name: matchPopupData.partner_name,
                            photo: matchPopupData.partner_photo,
                            user_id: matchPopupData.partner_id
                        }}
                        onClose={() => setMatchPopupData(null)}
                        onChat={(id) => {
                            setMatchPopupData(null);
                            navigate(`/chat/${id}`);
                        }}
                    />
                )}
            </AnimatePresence>

            {/* Top Header */}
            {!isFullScreenPage && (
                <header className="h-[68px] px-5 md:px-8 border-b border-slate-200/60 bg-white/80 backdrop-blur-2xl sticky top-0 z-10 flex items-center justify-between shadow-[0_2px_10px_rgba(0,0,0,0.02)] pt-[env(safe-area-inset-top,0px)] shrink-0">
                    <div className="max-w-6xl mx-auto w-full flex items-center justify-between">
                        <Link to={isOnboardingLocked ? '/profile-setup' : '/'} className="flex items-center gap-2">
                            <div className="w-8 h-8 bg-gradient-to-br from-pink-600 to-rose-600 rounded-[10px] shadow-sm flex items-center justify-center transform hover:scale-105 active:scale-95 transition-all">
                                <Sparkles className="text-white w-4 h-4 fill-white/90" />
                            </div>
                            <span className="font-[800] text-[22px] tracking-tight text-slate-800 drop-shadow-sm">TWINGLE</span>
                        </Link>
                        <div className="flex gap-2 items-center">
                            {isOnboardingLocked ? (
                                <Link
                                    to="/profile-setup"
                                    className="px-3.5 py-1.5 bg-amber-50 text-amber-700 text-[11px] font-black tracking-wide rounded-full border border-amber-200 flex items-center gap-1.5"
                                >
                                    <Lock size={12} aria-hidden="true" /> Setup Required
                                </Link>
                            ) : (
                                <>
                                    <NotificationBell />

                                    {isStaff && (
                                        <NavLink to="/admin-dashboard" className="px-3 py-1.5 bg-slate-900 text-white text-[11px] font-black tracking-wide rounded-full shadow-md active:scale-95 transition-transform flex items-center gap-1">
                                            <ShieldAlert size={12} /> Admin
                                        </NavLink>
                                    )}

                                    <NavLink to="/subscription" className="px-3.5 py-1.5 bg-gradient-to-r from-rose-50 to-pink-50 text-rose-700 text-[11px] font-black tracking-wide rounded-full border border-rose-200/50 shadow-sm hover:shadow-md active:scale-95 transition-all">
                                        PREMIUM
                                    </NavLink>
                                </>
                            )}
                        </div>
                    </div>
                </header>
            )}

            {/* Main Content Area */}
            <main className={`relative flex-1 overflow-y-auto flex flex-col bg-[#eaeff5] ${!isFullScreenPage ? 'pb-0' : ''}`}>
                {!isProfileSetupRoute && !isAllowedStaffRoute && profileComplete === false ? (
                    <Navigate to="/profile-setup" replace />
                ) : !isProfileSetupRoute && !isAllowedStaffRoute && profileComplete === null ? (
                    <div className="flex-1 flex items-center justify-center">
                        <div className="w-10 h-10 border-4 border-brand-primary border-t-transparent rounded-full animate-spin" />
                    </div>
                ) : children
                    ? React.Children.map(children, child =>
                        React.isValidElement(child)
                            ? React.cloneElement(child, { onMatch: handleMatchPopup })
                            : child
                    )
                    : <Outlet context={{ onMatch: handleMatchPopup }} />}
            </main>

            {/* Bottom Nav - Centered & Responsive for both Smartphone and Desktop */}
            {!isFullScreenPage && (
                <nav className="h-[84px] md:h-[72px] bg-white/90 backdrop-blur-3xl border-t border-slate-200/40 flex items-center justify-center px-2 pb-[env(safe-area-inset-bottom,20px)] md:pb-1 pt-1 shadow-[0_-10px_40px_rgba(0,0,0,0.06)] z-20 shrink-0 select-none">
                    <div className="w-full max-w-md md:max-w-lg mx-auto flex items-center justify-around">
                        <NavItem to="/" icon={<Flame />} label="Discover" locked={isOnboardingLocked} />
                        <NavItem to="/matches" icon={<Star />} label="Matches" badgeCount={isOnboardingLocked ? 0 : newMatchCount} locked={isOnboardingLocked} />
                        <NavItem to="/explore" icon={<Users />} label="Explore" locked={isOnboardingLocked} />
                        <NavItem to="/chats" icon={<MessageCircle />} label="Chats" badgeCount={isOnboardingLocked ? 0 : unreadCount} locked={isOnboardingLocked} />
                        <NavItem to="/profile-setup" icon={<User />} label="Profile" />
                    </div>
                </nav>
            )}
        </div>
    );
};

const NavItem = ({ to, icon, label, badgeCount, locked = false }) => {
    if (locked) {
        return (
            <button
                type="button"
                aria-disabled="true"
                onClick={() =>
                    toast.info(`Complete your profile setup first to unlock ${label}!`, {
                        toastId: 'onboarding-lock-tab'
                    })
                }
                className="flex flex-col items-center justify-center gap-[3px] w-16 transition-all duration-300 relative text-slate-300 cursor-not-allowed"
            >
                <div className="relative">
                    {React.cloneElement(icon, {
                        size: 26,
                        strokeWidth: 2,
                        className: 'opacity-50'
                    })}
                    <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-100 text-amber-700 ring-2 ring-white">
                        <Lock size={9} strokeWidth={2.5} aria-hidden="true" />
                    </span>
                </div>
                <span className="text-[10px] tracking-wide font-semibold">
                    {label}
                </span>
            </button>
        );
    }

    return (
        <NavLink
            to={to}
            className={({ isActive }) => `
      flex flex-col items-center justify-center gap-[3px] w-16 transition-all duration-300 relative active:scale-90
      ${isActive ? 'text-brand-primary' : 'text-slate-400 hover:text-slate-600'}
    `}
        >
            {({ isActive }) => (
                <>
                    <div className="relative">
                        {React.cloneElement(icon, {
                            size: 26,
                            strokeWidth: isActive ? 3 : 2,
                            className: `transition-all duration-300 ${isActive ? 'scale-110 drop-shadow-md' : 'scale-100'}`
                        })}
                        {badgeCount > 0 && (
                            <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[9px] font-black text-white ring-2 ring-white">
                                {badgeCount > 9 ? '9+' : badgeCount}
                            </span>
                        )}
                    </div>
                    <span className={`text-[10px] tracking-wide transition-all ${isActive ? 'font-black scale-105' : 'font-semibold'}`}>
                        {label}
                    </span>
                </>
            )}
        </NavLink>
    );
};

const formatNotificationTime = (isoDate) => {
    if (!isoDate) return '';
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return '';
    const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

const NotificationBell = () => {
    const navigate = useNavigate();
    const popoverId = useId();
    const popoverRef = useRef(null);
    const hasLoadedRef = useRef(false);
    const supportsPopover = typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');

    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);

    const fetchNotifs = useCallback(async (showSpinner = false) => {
        if (showSpinner) setLoading(true);
        try {
            const res = await api.get('/notifications/');
            const list = Array.isArray(res.data) ? res.data : [];
            setNotifications(list);
            hasLoadedRef.current = true;
            const headerCount = res.headers?.['x-unread-notifications'];
            const unread = headerCount !== undefined
                ? Math.max(0, parseInt(headerCount, 10) || 0)
                : list.filter(n => !n.is_read).length;
            setUnreadCount(unread);
        } catch (e) { }
        finally {
            if (showSpinner) setLoading(false);
        }
    }, []);

    const markRead = useCallback(async (id = null) => {
        try {
            const payload = id !== null ? { id } : {};
            const res = await api.post('/notifications/mark-read/', payload);
            if (typeof res.data?.unread_count === 'number') {
                setUnreadCount(res.data.unread_count);
            } else if (id === null) {
                setUnreadCount(0);
            } else {
                setUnreadCount(prev => Math.max(0, prev - 1));
            }
            setNotifications(prev =>
                prev.map(n => (id === null || n.id === id ? { ...n, is_read: true } : n))
            );
        } catch (e) { }
    }, []);

    const handleClearAll = async () => {
        try {
            await api.post('/notifications/clear/');
            setNotifications([]);
            setUnreadCount(0);
        } catch (e) { }
    };

    const handleDeleteOne = async (e, id) => {
        e.stopPropagation();
        try {
            const res = await api.delete(`/notifications/${id}/`);
            setNotifications(prev => prev.filter(n => n.id !== id));
            if (typeof res.data?.unread_count === 'number') {
                setUnreadCount(res.data.unread_count);
            } else {
                setUnreadCount(prev => {
                    const target = notifications.find(n => n.id === id);
                    return target && !target.is_read ? Math.max(0, prev - 1) : prev;
                });
            }
        } catch (err) { }
    };

    const closePanel = useCallback(() => {
        if (supportsPopover && popoverRef.current?.matches(':popover-open')) {
            popoverRef.current.hidePopover();
        } else {
            setOpen(false);
        }
    }, [supportsPopover]);

    const handleItemClick = async (n) => {
        if (!n.is_read) {
            markRead(n.id);
        }
        closePanel();
        const type = (n.type || '').toLowerCase();
        const titleLower = (n.title || '').toLowerCase();
        if (type === 'match') {
            navigate(n.related_id ? `/chat/${n.related_id}` : '/matches');
        } else if (type === 'verification') {
            navigate('/profile-setup');
        } else if (type === 'payment' || titleLower.includes('plan') || titleLower.includes('payment') || titleLower.includes('platinum') || titleLower.includes('gold')) {
            navigate('/subscription');
        } else if (type === 'message') {
            navigate(n.related_id ? `/chat/${n.related_id}` : '/chats');
        }
    };

    useEffect(() => {
        fetchNotifs(false);
        const handleNewNotif = () => fetchNotifs(false);
        const handleVisibility = () => {
            if (document.visibilityState === 'visible') fetchNotifs(false);
        };
        const pollTimer = setInterval(() => fetchNotifs(false), 60000);
        window.addEventListener('new-notification', handleNewNotif);
        document.addEventListener('visibilitychange', handleVisibility);
        return () => {
            clearInterval(pollTimer);
            window.removeEventListener('new-notification', handleNewNotif);
            document.removeEventListener('visibilitychange', handleVisibility);
        };
    }, [fetchNotifs]);

    useEffect(() => {
        if (!supportsPopover) return;
        const el = popoverRef.current;
        if (!el) return;

        const onToggle = (e) => {
            const isNowOpen = e.newState === 'open';
            setOpen(isNowOpen);
            if (isNowOpen) {
                fetchNotifs(!hasLoadedRef.current);
            }
        };
        el.addEventListener('toggle', onToggle);
        return () => el.removeEventListener('toggle', onToggle);
    }, [supportsPopover, fetchNotifs]);

    useEffect(() => {
        if (supportsPopover || !open) return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [supportsPopover, open]);

    const handleFallbackToggle = () => {
        const next = !open;
        setOpen(next);
        if (next) {
            fetchNotifs(!hasLoadedRef.current);
        }
    };

    const panelContent = (
        <div className="flex flex-col bg-white">
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-800 text-sm">Notifications</span>
                    {unreadCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-600 text-[10px] font-black">
                            {unreadCount} new
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    {unreadCount > 0 && (
                        <button
                            type="button"
                            onClick={() => markRead(null)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-primary hover:underline px-1.5 py-1 rounded-lg"
                            title="Mark all as read"
                        >
                            <CheckCheck size={13} aria-hidden="true" /> Mark all
                        </button>
                    )}
                    {notifications.length > 0 && (
                        <button
                            type="button"
                            onClick={handleClearAll}
                            className="text-[11px] font-semibold text-slate-400 hover:text-slate-600 px-1.5 py-1 rounded-lg"
                            title="Clear all notifications"
                        >
                            Clear
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={closePanel}
                        aria-label="Close notifications"
                        className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200/60"
                    >
                        <X size={15} aria-hidden="true" />
                    </button>
                </div>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {loading && notifications.length === 0 ? (
                    <div className="p-8 text-center text-slate-400 text-xs font-semibold">Loading notifications...</div>
                ) : notifications.length === 0 ? (
                    <div className="p-8 text-center text-slate-400 text-sm">No notifications yet</div>
                ) : (
                    notifications.map(n => (
                        <div
                            key={n.id}
                            className={`flex items-start gap-2 p-3.5 transition-colors hover:bg-slate-50 ${!n.is_read ? 'bg-rose-50/45' : ''}`}
                        >
                            <button
                                type="button"
                                onClick={() => handleItemClick(n)}
                                className="flex-1 min-w-0 text-left"
                            >
                                <div className="flex items-center gap-2">
                                    {!n.is_read && (
                                        <span className="w-2 h-2 rounded-full bg-brand-primary shrink-0" aria-hidden="true" />
                                    )}
                                    <span className="font-bold text-sm text-slate-800 truncate">{n.title}</span>
                                </div>
                                <p className="text-xs text-slate-500 mt-1 leading-relaxed">{n.body}</p>
                                <div className="text-[10px] text-slate-400 mt-1.5 font-medium">
                                    {formatNotificationTime(n.created_at)}
                                </div>
                            </button>
                            <button
                                type="button"
                                onClick={(e) => handleDeleteOne(e, n.id)}
                                aria-label="Delete notification"
                                title="Delete notification"
                                className="p-1.5 text-slate-300 hover:text-rose-500 rounded-lg transition-colors shrink-0"
                            >
                                <Trash2 size={13} aria-hidden="true" />
                            </button>
                        </div>
                    ))
                )}
            </div>
        </div>
    );

    return (
        <div className="relative">
            <button
                type="button"
                popoverTarget={supportsPopover ? popoverId : undefined}
                onClick={supportsPopover ? undefined : handleFallbackToggle}
                aria-expanded={open}
                aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
                className="p-2 text-slate-500 hover:bg-slate-100 rounded-full relative transition-colors active:scale-95"
            >
                <Bell size={20} aria-hidden="true" />
                {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-red-500 text-white text-[9px] font-black ring-2 ring-white">
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            {supportsPopover ? (
                <div
                    id={popoverId}
                    ref={popoverRef}
                    popover="auto"
                    className="notification-popover w-[min(21rem,calc(100vw-1.5rem))] bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden p-0"
                >
                    {panelContent}
                </div>
            ) : (
                open && (
                    <>
                        <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
                        <div className="fixed top-[4.5rem] right-3 z-50 w-[min(21rem,calc(100vw-1.5rem))] bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden">
                            {panelContent}
                        </div>
                    </>
                )
            )}
        </div>
    );
};

export default AppLayout;
