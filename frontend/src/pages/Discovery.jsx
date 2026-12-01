import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence } from 'framer-motion';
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

const Discovery = ({ onMatch: propOnMatch }) => {
    const { onMatch: contextOnMatch } = useOutletContext() || {};
    const navigate = useNavigate();
    const onMatch = propOnMatch || contextOnMatch;
    const [users, setUsers] = useState([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [loading, setLoading] = useState(true);
    const [profileCompleted, setProfileCompleted] = useState(true);
    const [selectedUser, setSelectedUser] = useState(null);
    const [limitReached, setLimitReached] = useState(false);
    const [limitModalDismissed, setLimitModalDismissed] = useState(false);
    const [dailySwipeLimit, setDailySwipeLimit] = useState(6);
    const swipingLockRef = useRef(false);
    const redirectTimerRef = useRef(null);

    useEffect(() => {
        const init = async () => {
            const complete = await checkProfile();
            if (complete) {
                await fetchDiscovery();
            }
        };
        init();
        return () => {
            if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
        };
    }, []);

    const checkProfile = async () => {
        try {
            const res = await api.get('/profile/');
            const p = res.data;
            if (p.daily_swipe_limit) {
                setDailySwipeLimit(p.daily_swipe_limit);
            }
            if (p.swipe_limit_reached) {
                setLimitReached(true);
            }

            if (p.is_profile_complete === false || !p.first_name?.trim() || !p.gender || !p.interested_in || !p.dob || !p.relationship_intents?.length || !p.photos?.length) {
                localStorage.setItem('profile_complete', 'false');
                setProfileCompleted(false);
                setLoading(false);
                toast.warning("Please complete your profile setup first!", { toastId: 'onboarding-lock-notice' });
                navigate('/profile-setup', { replace: true });
                return false;
            }
            return true;
        } catch (err) {
            return true;
        }
    };

    const fetchDiscovery = async () => {
        try {
            const res = await api.get('/discovery/');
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
            setUsers(res.data);
            setLoading(false);
        } catch (err) {
            console.error(err);
            setLoading(false);
        }
    };

    const handleSwipe = async (targetId, action) => {
        if (limitReached) {
            setLimitModalDismissed(false);
            return;
        }
        if (swipingLockRef.current) return;
        swipingLockRef.current = true;
        try {
            const res = await api.post('/swipe/', { target_id: targetId, action, source: 'discovery' });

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
            await api.post('/swipe/undo/', { source: 'discovery' });
            toast.success("Undone!");
            setLimitReached(false);
            setLimitModalDismissed(false);
            await fetchDiscovery();
            setCurrentIndex(0);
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
            if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
            if (limitReached && !limitModalDismissed) return;
            if (selectedUser) {
                if (e.key === 'Escape') setSelectedUser(null);
                return;
            }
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
    }, [currentIndex, users, selectedUser, limitReached, limitModalDismissed]);

    if (loading) return <div className="flex-1 flex items-center justify-center font-bold text-slate-400">Finding matches...</div>;
    if (!profileCompleted) return <div className="flex-1 flex items-center justify-center font-bold text-slate-400">Redirecting to profile setup...</div>;

    const currentBatch = users.slice(currentIndex, currentIndex + 2).reverse();

    return (
        <div className="flex-1 min-h-0 flex flex-col p-3 sm:p-4 w-full h-full relative overflow-hidden">
            <h1 className="sr-only">Twingle - The No. 1 Mallu Dating App for Malayalis | Best Malayalam Dating Site</h1>

            <div className="flex-1 min-h-0 relative w-full flex items-center justify-center my-2 sm:my-4">
                {limitReached ? (
                    <LimitReachedNotice
                        onUpgrade={() => navigate('/subscription')}
                        onMatches={() => navigate('/matches')}
                        limit={dailySwipeLimit}
                        mode="discovery"
                    />
                ) : users.length > currentIndex ? (
                    <AnimatePresence>
                        {currentBatch.map((user) => (
                            <SwipeCard
                                key={user.user_id}
                                user={user}
                                onSwipe={handleSwipe}
                                onTap={() => setSelectedUser(user)}
                            />
                        ))}
                    </AnimatePresence>
                ) : (
                    <div className="text-center p-8 glass rounded-3xl">
                        <div className="text-brand-primary text-6xl mb-4">📍</div>
                        <h3 className="text-xl font-bold">No more profiles nearby</h3>
                        <p className="text-slate-500 mt-2">Try expanding your radius or wait for new users.</p>
                        <button
                            onClick={() => { setCurrentIndex(0); fetchDiscovery(); }}
                            className="mt-6 text-brand-primary font-bold hover:underline"
                        >
                            Refresh
                        </button>
                    </div>
                )}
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

            <OutOfSwipesView
                isOpen={limitReached && !limitModalDismissed}
                onClose={() => setLimitModalDismissed(true)}
                onUpgrade={() => navigate('/subscription')}
                limit={dailySwipeLimit}
                mode="discovery"
            />

            <AnimatePresence>
                {selectedUser && (
                    <ProfileDetailsModal user={selectedUser} onClose={() => setSelectedUser(null)} />
                )}
            </AnimatePresence>
        </div>
    );
};

export default Discovery;
