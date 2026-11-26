
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, useMotionValue, useTransform } from 'framer-motion';
import { Heart, X, Undo, Zap, Star, MapPin, Check, MessageCircle, Instagram } from 'lucide-react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import api, { getMediaUrl } from '../api/client';
import { toast } from 'react-toastify';
import MatchPopup from '../components/MatchPopup';

const SwipeCard = ({ user, onSwipe, onTap }) => {
    const x = useMotionValue(0);
    const rotate = useTransform(x, [-200, 200], [-25, 25]);
    const opacity = useTransform(x, [-200, -150, 0, 150, 200], [0, 1, 1, 1, 0]);
    const likeOpacity = useTransform(x, [50, 150], [0, 1]);
    const nopeOpacity = useTransform(x, [-50, -150], [0, 1]);

    const [leaveX, setLeaveX] = useState(null);
    const isDragging = React.useRef(false);

    const handleDragStart = () => {
        isDragging.current = true;
    };

    const handleDragEnd = (event, info) => {
        if (info.offset.x > 100) {
            setLeaveX(1000);
            onSwipe(user.user_id, 'like');
        } else if (info.offset.x < -100) {
            setLeaveX(-1000);
            onSwipe(user.user_id, 'dislike');
        }

        // Small delay to prevent tap from firing immediately after drag
        setTimeout(() => {
            isDragging.current = false;
        }, 200);
    };

    const handleTap = () => {
        if (!isDragging.current) {
            onTap();
        }
    };
    return (
        <motion.div
            style={{ x, rotate, opacity, position: 'absolute' }}
            animate={leaveX ? { x: leaveX, opacity: 0 } : undefined}
            transition={{ type: 'tween', duration: 0.2 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onTap={handleTap}
            className="absolute inset-0 m-auto w-full max-w-sm md:max-w-md h-full max-h-[70vh] md:max-h-[640px] cursor-grab active:cursor-grabbing pb-8 px-4"
        >
            <div className="relative w-full h-full bg-white rounded-[32px] overflow-hidden shadow-[0_20px_60px_-15px_rgba(0,0,0,0.15)] border border-white/50 ring-1 ring-slate-900/5">
                <img
                    src={getMediaUrl(user.photos?.[0], 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=600')}
                    className="w-full h-full object-cover pointer-events-none"
                    alt={user.first_name}
                    data-testid="swipe-card-img"
                    onError={(e) => { e.target.src = 'https://via.placeholder.com/400x600?text=No+Image'; }}
                />

                {/* Indicators */}
                <motion.div style={{ opacity: likeOpacity }} className="absolute top-10 left-10 border-4 border-green-500 rounded-lg px-4 py-2 -rotate-12">
                    <span className="text-green-500 font-black text-4xl uppercase">Like</span>
                </motion.div>
                <motion.div style={{ opacity: nopeOpacity }} className="absolute top-10 right-10 border-4 border-red-500 rounded-lg px-4 py-2 rotate-12">
                    <span className="text-red-500 font-black text-4xl uppercase">Nope</span>
                </motion.div>

                {/* Info */}
                <div className="absolute bottom-0 left-0 right-0 p-8 pt-20 bg-gradient-to-t from-black via-black/50 to-transparent text-white pointer-events-none">
                    <div className="flex items-center gap-2 mb-1">
                        <h2 className="text-[32px] font-[900] tracking-tight">{user.first_name || 'Someone'}{user.age ? `, ${user.age}` : ''}</h2>
                        {user.is_verified && <div className="bg-blue-500 text-white rounded-full p-1 border-2 border-white shadow-sm"><Check size={12} strokeWidth={4} /></div>}
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-200 mt-1">
                        <div className="bg-black/30 backdrop-blur-md p-1 rounded-full text-white/90">
                            <MapPin size={14} />
                        </div>
                        <span className="text-[15px] font-medium">{user.district || 'Kerala'} district</span>
                    </div>
                    <p className="mt-2 text-sm line-clamp-2 text-slate-300 italic">
                        "{user.bio || 'Seeking a meaningful connection...'}"
                    </p>
                </div>
            </div>
        </motion.div>
    );
};

const Discovery = ({ onMatch: propOnMatch }) => {
    const { onMatch: contextOnMatch } = useOutletContext() || {};
    const navigate = useNavigate();
    const onMatch = propOnMatch || contextOnMatch;
    const [users, setUsers] = useState([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [loading, setLoading] = useState(true);
    const [profileCompleted, setProfileCompleted] = useState(true);
    const [selectedUser, setSelectedUser] = useState(null);
    const [matchData, setMatchData] = useState(null); // { match_details }
    const [myProfile, setMyProfile] = useState(null); // To show my photo in popup
    const [limitReached, setLimitReached] = useState(false);
    const swipingLockRef = React.useRef(false);

    const redirectTimerRef = React.useRef(null);

    useEffect(() => {
        checkProfile();
        fetchDiscovery();
        return () => {
            if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
        };
    }, []);

    const checkProfile = async () => {
        try {
            const res = await api.get('/profile/');
            const p = res.data;
            setMyProfile({
                photo: getMediaUrl(p.photos?.[0]?.image, 'https://via.placeholder.com/150')
            });
            if (p.swipe_limit_reached) {
                setLimitReached(true);
            }

            if (!p.gender || !p.dob || !p.relationship_intents?.length || !p.photos?.length) {
                setProfileCompleted(false);
                toast.warning("Please complete your profile to start matching!");
                redirectTimerRef.current = setTimeout(() => {
                    window.location.href = '/profile-setup';
                }, 1500);
            }
        } catch (err) { }
    };

    const fetchDiscovery = async () => {
        try {
            const res = await api.get('/discovery/');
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
        if (limitReached || swipingLockRef.current) return;
        swipingLockRef.current = true;
        try {
            const res = await api.post('/swipe/', { target_id: targetId, action });
            
            if (res.data.limit_reached) {
                setLimitReached(true);
            }

            if (res.data.is_match) {
                toast.success("It's a Match! 💖");
                // Show Popup via global context function OR event dispatch
                if (onMatch) {
                    onMatch(res.data.match_details);
                } else {
                    // Fallback for when rendered as children (AppLayout prop)
                    window.dispatchEvent(new CustomEvent('trigger-new-match', { detail: res.data.match_details }));
                }
            }
            setCurrentIndex(prev => prev + 1);
        } catch (err) {
            if (err.response?.status === 403) {
                setLimitReached(true);
                setUsers([]); // Clear cards immediately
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
            await api.post('/swipe/undo/');
            toast.success("Undone!");
            setLimitReached(false);
            await fetchDiscovery();
            setCurrentIndex(0);
        } catch (err) {
            toast.error(err.response?.data?.error || "Cannot undo");
        }
    };

    const handleButtonSwipe = (action) => {
        if (limitReached) return;
        if (navigator.vibrate) navigator.vibrate([30, 50]);
        if (users.length <= currentIndex) return;
        const target = users[currentIndex];
        handleSwipe(target.user_id, action);
    };

    // Desktop keyboard swiping shortcuts
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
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
    }, [currentIndex, users, selectedUser, limitReached]);

    if (loading) return <div className="flex-1 flex items-center justify-center font-bold text-slate-400">Finding matches...</div>;
    if (!profileCompleted) return <div className="flex-1 flex items-center justify-center font-bold text-slate-400">Redirecting to profile setup...</div>;

    if (limitReached) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50 h-full w-full absolute inset-0 z-50">
                <div className="bg-gradient-to-br from-rose-500 to-pink-500 w-24 h-24 rounded-full flex items-center justify-center mb-6 shadow-xl shadow-rose-200 animate-pulse">
                    <Heart size={48} fill="white" className="text-transparent" />
                </div>
                <h2 className="text-3xl font-black text-slate-800 mb-3 tracking-tight">Out of Swipes!</h2>
                <p className="text-slate-500 mb-8 max-w-sm px-4">You've hit your daily limit of 6 free swipes. Discover more matches and keep the connections going by grabbing a Premium tier.</p>
                <button 
                    onClick={() => navigate('/subscription')} 
                    className="bg-slate-900 border border-slate-800 text-white font-black px-10 py-4 rounded-full shadow-[0_10px_30px_rgba(0,0,0,0.15)] active:scale-95 transition-all text-sm w-full max-w-[280px] flex items-center justify-center gap-2"
                >
                    <Zap size={18} className="text-yellow-400" fill="currentColor" /> UNLOCK PREMIUM
                </button>
            </div>
        );
    }

    const currentBatch = users.slice(currentIndex, currentIndex + 2).reverse();

    return (
        <div className="flex-1 flex flex-col p-4 w-full h-full relative overflow-hidden">
            {/* Match Popup */}
            {/* Match Popup is now handled globally in AppLayout */}

            {/* SEO Heading */}
            <h1 className="sr-only">Twingle - The No. 1 Mallu Dating App for Malayalis | Best Malayalam Dating Site</h1>

            <div className="flex-1 relative w-full flex items-center justify-center my-4">
                {users.length > currentIndex ? (
                    <AnimatePresence>
                        {currentBatch.map((user, idx) => (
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

            {/* Control Buttons */}
            <div className="h-[90px] shrink-0 flex items-center justify-center gap-5 pt-2 w-full max-w-[360px] mx-auto select-none">
                <button
                    onClick={handleUndo}
                    className="w-12 h-12 flex items-center justify-center rounded-full bg-white shadow-[0_8px_20px_rgba(0,0,0,0.06)] text-yellow-500 active:scale-90 active:bg-yellow-50 transition-all active:shadow-sm"
                    title="Undo (Z)"
                >
                    <Undo size={22} strokeWidth={2.5} />
                </button>
                <button
                    onClick={() => handleButtonSwipe('dislike')}
                    className="w-[70px] h-[70px] flex items-center justify-center rounded-full border border-red-100 text-red-500 bg-white shadow-[0_10px_25px_rgba(239,68,68,0.15)] transform active:scale-90 active:bg-red-50 transition-all touch-manipulation"
                    title="Nope (←)"
                >
                    <X size={36} strokeWidth={3} />
                </button>
                <button
                    onClick={() => handleButtonSwipe('like')}
                    className="w-[70px] h-[70px] flex items-center justify-center rounded-full border border-green-100 text-green-500 bg-white shadow-[0_10px_25px_rgba(34,197,94,0.15)] transform active:scale-90 active:bg-green-50 transition-all touch-manipulation"
                    title="Like (→)"
                >
                    <Heart size={36} fill="currentColor" />
                </button>
                <button
                    onClick={() => {
                        if (navigator.vibrate) navigator.vibrate(40);
                        toast.info("Priority Likes & Profile Boost are unlocked on Platinum!");
                    }}
                    className="w-12 h-12 flex items-center justify-center rounded-full bg-white shadow-[0_8px_20px_rgba(0,0,0,0.06)] text-purple-500 active:scale-90 active:bg-purple-50 transition-all active:shadow-sm"
                    title="Boost"
                >
                    <Zap size={22} strokeWidth={2.5} />
                </button>
            </div>

            {/* Desktop Keyboard Shortcuts Hint */}
            <div className="hidden md:flex items-center justify-center gap-6 text-[12px] text-slate-400 font-semibold mb-3 select-none">
                <span className="flex items-center gap-1.5"><kbd className="px-2 py-0.5 bg-white shadow-xs border border-slate-200 rounded text-[10px] text-slate-600 font-mono">←</kbd> Pass</span>
                <span className="flex items-center gap-1.5"><kbd className="px-2 py-0.5 bg-white shadow-xs border border-slate-200 rounded text-[10px] text-slate-600 font-mono">Z</kbd> Undo</span>
                <span className="flex items-center gap-1.5"><kbd className="px-2 py-0.5 bg-white shadow-xs border border-slate-200 rounded text-[10px] text-slate-600 font-mono">→</kbd> Like</span>
            </div>

            {/* Details Modal */}
            <AnimatePresence>
                {selectedUser && (
                    <motion.div
                        initial={{ opacity: 0, y: 100 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 100 }}
                        className="absolute inset-0 z-50 bg-white/95 backdrop-blur-xl p-6 overflow-y-auto"
                    >
                        <div className="max-w-xl mx-auto relative pt-2">
                        <button
                            onClick={() => setSelectedUser(null)}
                            className="absolute top-4 right-4 p-2 bg-slate-100 rounded-full text-slate-500"
                        >
                            <X />
                        </button>
                        <div className="mt-8">
                            <div className="w-full aspect-[3/4] rounded-2xl overflow-hidden shadow-lg mb-6">
                                <img
                                    src={getMediaUrl(selectedUser.photos?.[0], 'https://via.placeholder.com/400x600?text=No+Image')}
                                    className="w-full h-full object-cover"
                                    alt={selectedUser.first_name}
                                    onError={(e) => { e.target.src = 'https://via.placeholder.com/400x600?text=No+Image'; }}
                                />
                            </div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-3xl font-black text-slate-900">{selectedUser.first_name}, {selectedUser.age}</h2>
                                {selectedUser.is_verified && <div className="bg-blue-500 text-white rounded-full p-1"><Check size={16} strokeWidth={4} /></div>}
                            </div>
                            <div className="flex items-center gap-1 text-slate-500 font-medium mt-1">
                                <MapPin size={18} />
                                <span className="capitalize">{selectedUser.district}</span>
                            </div>

                            <div className="mt-6">
                                <h3 className="font-bold text-slate-900 mb-2">About</h3>
                                <p className="text-slate-600 leading-relaxed text-lg italic">
                                    "{selectedUser.bio}"
                                </p>
                            </div>

                            {/* Instagram Link */}
                            {selectedUser.instagram_handle && (
                                <div className="mt-6 p-4 rounded-2xl bg-gradient-to-r from-pink-50 via-rose-50 to-purple-50 border border-pink-100 flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] flex items-center justify-center text-white shadow-xs">
                                            <Instagram size={20} strokeWidth={2.3} />
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-black text-rose-600 uppercase tracking-wider block">Instagram</span>
                                            <span className="text-sm font-bold text-slate-800">@{selectedUser.instagram_handle.replace(/^@/, '')}</span>
                                        </div>
                                    </div>
                                    <a
                                        href={`https://instagram.com/${selectedUser.instagram_handle.replace(/^@/, '')}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={(e) => e.stopPropagation()}
                                        className="px-3.5 py-2 bg-gradient-to-r from-[#833ab4] via-[#fd1d1d] to-[#fcb045] text-white text-xs font-bold rounded-xl shadow-xs hover:opacity-90 transition-opacity flex items-center gap-1"
                                    >
                                        View ↗
                                    </a>
                                </div>
                            )}

                            {/* Basic Details only as per requirements for Discovery */}
                            <div className="mt-8 p-4 bg-brand-primary/5 rounded-2xl border border-brand-primary/10">
                                <p className="text-center text-sm font-semibold text-brand-primary">
                                    Match with {selectedUser.first_name} to see full profile!
                                </p>
                            </div>
                        </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default Discovery;
