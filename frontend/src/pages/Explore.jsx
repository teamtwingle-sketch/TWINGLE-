import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Lock, Shuffle, Users, Zap, X } from 'lucide-react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { toast } from 'react-toastify';
import {
    SwipeCard,
    ProfileDetailsModal,
    OutOfSwipesView,
    LimitReachedNotice,
    SwipeControls
} from '../components/SwipeDeck';

const FILTER_OPTIONS = [
    { key: 'all', label: 'All', requiresPremium: false },
    { key: 'female', label: 'Female', requiresPremium: true },
    { key: 'male', label: 'Male', requiresPremium: true },
];

const Explore = ({ onMatch: propOnMatch }) => {
    const { onMatch: contextOnMatch } = useOutletContext() || {};
    const navigate = useNavigate();
    const onMatch = propOnMatch || contextOnMatch;

    const [genderFilter, setGenderFilter] = useState('all');
    const [isPremium, setIsPremium] = useState(false);
    const [users, setUsers] = useState([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [loading, setLoading] = useState(true);
    const [selectedUser, setSelectedUser] = useState(null);
    const [limitReached, setLimitReached] = useState(false);
    const [limitModalDismissed, setLimitModalDismissed] = useState(false);
    const [dailySwipeLimit, setDailySwipeLimit] = useState(22);
    const [showUpgradeModal, setShowUpgradeModal] = useState(false);
    const [requestedFilterLabel, setRequestedFilterLabel] = useState('Gender');

    const swipingLockRef = useRef(false);

    const fetchExplore = useCallback(async (activeFilter = genderFilter) => {
        setLoading(true);
        try {
            const res = await api.get(`/explore/?gender=${activeFilter}`);
            const headerLimit = Number(res.headers?.['x-swipe-limit']);
            if (Number.isFinite(headerLimit) && headerLimit > 0) {
                setDailySwipeLimit(headerLimit);
            }
            if (res.headers?.['x-swipe-limit-reached'] === 'true') {
                setLimitReached(true);
                setUsers([]);
                setLoading(false);
                return;
            }
            setUsers(Array.isArray(res.data) ? res.data : []);
            setCurrentIndex(0);
        } catch (err) {
            if (err.response?.status === 403 && err.response?.data?.requires_subscription) {
                setRequestedFilterLabel(activeFilter === 'female' ? 'Female' : 'Male');
                setShowUpgradeModal(true);
                setGenderFilter('all');
            } else {
                toast.error(err.response?.data?.error || 'Could not load profiles');
            }
        } finally {
            setLoading(false);
        }
    }, [genderFilter]);

    useEffect(() => {
        const init = async () => {
            try {
                const res = await api.get('/profile/');
                const p = res.data;
                if (p?.is_profile_complete === false) {
                    localStorage.setItem('profile_complete', 'false');
                    setLoading(false);
                    toast.info('Please set up your profile first!', { toastId: 'setup-profile-notice' });
                    navigate('/profile-setup', { replace: true });
                    return;
                }
                setIsPremium(Boolean(p?.is_premium));
                if (p?.explore_daily_swipe_limit) {
                    setDailySwipeLimit(p.explore_daily_swipe_limit);
                }
                if (p?.explore_swipe_limit_reached) {
                    setLimitReached(true);
                    setLoading(false);
                    return;
                }
            } catch (err) { }
            await fetchExplore('all');
        };
        init();
    }, []);

    const handleFilterSelect = async (option) => {
        if (navigator.vibrate) navigator.vibrate(25);
        if (option.requiresPremium && !isPremium) {
            setRequestedFilterLabel(option.label);
            setShowUpgradeModal(true);
            toast.info(`Subscribe to Premium to filter by ${option.label} profiles.`);
            return;
        }
        setGenderFilter(option.key);
        await fetchExplore(option.key);
    };

    const handleSwipe = async (targetId, action) => {
        if (limitReached) {
            setLimitModalDismissed(false);
            return;
        }
        if (swipingLockRef.current) return;
        swipingLockRef.current = true;
        try {
            const res = await api.post('/swipe/', { target_id: targetId, action, source: 'explore' });

            if (res.data?.daily_limit) {
                setDailySwipeLimit(res.data.daily_limit);
            }
            if (res.data.limit_reached) {
                setLimitReached(true);
                setLimitModalDismissed(false);
            }

            if (res.data.is_match) {
                toast.success("It's a Match! 💖");
                if (onMatch) {
                    onMatch(res.data.match_details);
                } else {
                    window.dispatchEvent(new CustomEvent('trigger-new-match', { detail: res.data.match_details }));
                }
            }
            setCurrentIndex(prev => prev + 1);
        } catch (err) {
            if (err.response?.status === 403) {
                setLimitReached(true);
                setLimitModalDismissed(false);
                setUsers([]);
            } else {
                toast.error(err.response?.data?.error || "Swipe failed");
                setCurrentIndex(prev => prev + 1);
            }
        } finally {
            swipingLockRef.current = false;
        }
    };

    const handleUndo = async () => {
        if (navigator.vibrate) navigator.vibrate(40);
        try {
            await api.post('/swipe/undo/', { source: 'explore' });
            toast.success("Undone!");
            setLimitReached(false);
            setLimitModalDismissed(false);
            await fetchExplore(genderFilter);
        } catch (err) {
            toast.error(err.response?.data?.error || "Cannot undo");
        }
    };

    const handleButtonSwipe = (action) => {
        if (limitReached) {
            setLimitModalDismissed(false);
            return;
        }
        if (navigator.vibrate) navigator.vibrate([30, 50]);
        if (users.length <= currentIndex) return;
        const target = users[currentIndex];
        handleSwipe(target.user_id, action);
    };

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || e.repeat || e.ctrlKey || e.metaKey) return;
            if (limitReached && !limitModalDismissed) return;
            if (showUpgradeModal) {
                if (e.key === 'Escape') setShowUpgradeModal(false);
                return;
            }
            if (selectedUser) {
                if (e.key === 'Escape') setSelectedUser(null);
                return;
            }
            if (document.querySelector('[role="dialog"], .app-tools [aria-expanded="true"]')) return;
            if (e.key === 'ArrowLeft') {
                handleButtonSwipe('dislike');
            } else if (e.key === 'ArrowRight') {
                handleButtonSwipe('like');
            } else if (e.key.toLowerCase() === 'z' || e.key === 'Backspace') {
                handleUndo();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [currentIndex, users, selectedUser, limitReached, limitModalDismissed, showUpgradeModal, genderFilter]);

    const currentBatch = users.slice(currentIndex, currentIndex + 2).reverse();

    return (
        <div className="swipe-view explore-view flex-1 flex flex-col w-full h-full relative overflow-hidden">
            {/* Top Explore Bar */}
            <div className="explore-header px-4 md:px-8 py-2.5 bg-white/85 backdrop-blur-xl border-b border-slate-200/70 shrink-0 z-10">
                <div className="max-w-4xl mx-auto flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                        <Users size={20} className="text-brand-primary shrink-0" />
                        <div>
                            <h1 className="text-xl font-bold tracking-tight text-slate-900 leading-tight">Explore profiles</h1>
                            <p className="text-xs font-medium text-slate-500">Random profiles across Twingle</p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => fetchExplore(genderFilter)}
                        className="p-2 rounded-full sm:rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 active:scale-95 transition-all shrink-0"
                        title="Shuffle Profiles"
                        aria-label="Shuffle Profiles"
                    >
                        <Shuffle size={16} aria-hidden="true" />
                    </button>
                </div>
            </div>

            {/* Swipe Card Stack + Gender Filter Bar Under Card */}
            <div className="swipe-area flex-1 min-h-0 flex flex-col px-4 pt-2 pb-1 w-full relative overflow-hidden">
                <div className="card-stack flex-1 min-h-0 relative w-full flex items-center justify-center my-1">
                    {loading ? (
                        <div className="flex items-center justify-center font-bold text-slate-400">
                            Shuffling profiles...
                        </div>
                    ) : limitReached ? (
                        <LimitReachedNotice
                            onUpgrade={() => navigate('/subscription')}
                            onMatches={() => navigate('/matches')}
                            limit={dailySwipeLimit}
                            mode="explore"
                        />
                    ) : users.length > currentIndex ? (
                        <AnimatePresence>
                            {currentBatch.map((user) => (
                                <SwipeCard
                                    key={user.user_id}
                                    active={user === users[currentIndex]}
                                    user={user}
                                    onSwipe={handleSwipe}
                                    onTap={() => setSelectedUser(user)}
                                />
                            ))}
                        </AnimatePresence>
                    ) : (
                        <div className="text-center p-8 glass rounded-3xl max-w-sm">
                            <div className="text-brand-primary text-5xl mb-3"><Users size={40} className="mx-auto" /></div>
                            <h3 className="text-xl font-bold text-slate-900">No more profiles to explore</h3>
                            <p className="text-slate-500 mt-2 text-sm">
                                {genderFilter === 'all'
                                    ? 'You have browsed all active profiles right now.'
                                    : `No more ${genderFilter} profiles right now.`}
                            </p>
                            <div className="mt-5 flex items-center justify-center gap-3">
                                <button
                                    type="button"
                                    onClick={() => fetchExplore(genderFilter)}
                                    className="px-4 py-2 bg-brand-primary text-white text-xs font-bold rounded-full hover:opacity-95"
                                >
                                    Refresh
                                </button>
                                {genderFilter !== 'all' && (
                                    <button
                                        type="button"
                                        onClick={() => handleFilterSelect(FILTER_OPTIONS[0])}
                                        className="px-4 py-2 bg-slate-200 text-slate-700 text-xs font-bold rounded-full hover:bg-slate-300"
                                    >
                                        Show All
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Gender Filters Under Swiping Card */}
                <div className="gender-filters shrink-0 flex justify-center py-1.5 z-10">
                    <div
                        role="group"
                        aria-label="Filter Explore profiles by gender"
                        className="inline-flex items-center p-1.5 bg-slate-100 rounded-2xl shadow-inner gap-1.5 border border-slate-200/70"
                    >
                        {FILTER_OPTIONS.map((opt) => {
                            const isActive = genderFilter === opt.key;
                            const locked = opt.requiresPremium && !isPremium;
                            const sizeClass = opt.key === 'all' ? 'px-4' : 'px-3 sm:px-5';
                            return (
                                <button
                                    key={opt.key}
                                    type="button"
                                    aria-pressed={isActive}
                                    onClick={() => handleFilterSelect(opt)}
                                    className={`${sizeClass} min-h-[40px] py-2 rounded-xl text-[13px] font-bold transition-all flex items-center justify-center gap-2 active:scale-95 ${
                                        isActive
                                            ? 'bg-white text-slate-900 shadow-xs'
                                            : 'text-slate-500 hover:text-slate-800'
                                    }`}
                                >
                                    {locked && <Lock size={13} className="text-rose-500 shrink-0" aria-hidden="true" />}
                                    <span>{opt.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <SwipeControls
                    onUndo={handleUndo}
                    onDislike={() => handleButtonSwipe('dislike')}
                    onLike={() => handleButtonSwipe('like')}
                    onBoost={() => {
                        if (navigator.vibrate) navigator.vibrate(40);
                        toast.info("Priority Likes & Profile Boost are unlocked on Platinum!");
                    }}
                />
            </div>

            <OutOfSwipesView
                isOpen={limitReached && !limitModalDismissed}
                onClose={() => setLimitModalDismissed(true)}
                onUpgrade={() => navigate('/subscription')}
                limit={dailySwipeLimit}
                mode="explore"
            />

            {/* Profile Details Modal */}
            <AnimatePresence>
                {selectedUser && (
                    <ProfileDetailsModal key={selectedUser.user_id} user={selectedUser} onClose={() => setSelectedUser(null)} />
                )}
            </AnimatePresence>

            {/* Subscription Gate Modal for Female / Male Filter */}
            <AnimatePresence>
                {showUpgradeModal && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
                        onClick={() => setShowUpgradeModal(false)}
                    >
                        <motion.div
                            initial={{ scale: 0.92, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.92, opacity: 0 }}
                            role="dialog" aria-modal="true" aria-label="Premium filters"
                            className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl relative text-center"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <button
                                onClick={() => setShowUpgradeModal(false)}
                                aria-label="Close premium filters"
                                className="absolute top-4 right-4 p-1.5 bg-slate-100 rounded-full text-slate-500 hover:bg-slate-200"
                            >
                                <X size={16} />
                            </button>

                            <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-rose-500 to-pink-600 text-white flex items-center justify-center shadow-lg shadow-rose-200">
                                <Lock size={28} strokeWidth={2.5} />
                            </div>
                            <h3 className="text-xl font-black text-slate-900 mb-2">
                                {requestedFilterLabel} Filter Locked
                            </h3>
                            <p className="text-sm text-slate-500 leading-relaxed mb-6">
                                Free accounts browse random profiles across everyone. Upgrade to a Premium plan to filter by Female or Male profiles.
                            </p>

                            <div className="space-y-2.5">
                                <button
                                    onClick={() => {
                                        setShowUpgradeModal(false);
                                        navigate('/subscription');
                                    }}
                                    className="w-full py-3.5 bg-slate-900 text-white font-black text-xs uppercase tracking-wide rounded-2xl shadow-lg flex items-center justify-center gap-2 active:scale-95 transition-transform"
                                >
                                    <Zap size={16} className="text-yellow-400" fill="currentColor" /> Subscribe to Unlock
                                </button>
                                <button
                                    onClick={() => setShowUpgradeModal(false)}
                                    className="w-full py-3 bg-slate-100 text-slate-700 font-bold text-xs rounded-2xl hover:bg-slate-200"
                                >
                                    Continue Browsing All
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default Explore;
