
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api, { getMediaUrl, DEFAULT_CARD_PLACEHOLDER } from '../api/client';
import { ChevronLeft, MapPin, MessageCircle, ChevronRight, Check, Heart, X, Instagram, ExternalLink } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'react-toastify';

const PublicProfile = () => {
    const { userId } = useParams();
    const navigate = useNavigate();
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState('');
    const [currentPhotoIndex, setCurrentPhotoIndex] = useState(0);
    const [showInstagramModal, setShowInstagramModal] = useState(false);

    useEffect(() => {
        let cancelled = false;
        const fetchUser = async () => {
            setLoading(true);
            setUser(null);
            setErrorMessage('');
            setCurrentPhotoIndex(0);
            try {
                const res = await api.get(`/profile/${userId}/`);
                if (!cancelled) {
                    setUser(res.data);
                    setLoading(false);
                }
            } catch (err) {
                if (!cancelled) {
                    const msg = err.response?.data?.error || err.response?.data?.detail || 'User not found.';
                    setErrorMessage(msg);
                    setLoading(false);
                }
            }
        };
        fetchUser();
        return () => { cancelled = true; };
    }, [userId]);

    const handleSwipe = async (action) => {
        if (navigator.vibrate) navigator.vibrate(40);
        try {
            const res = await api.post('/swipe/', { target_id: userId, action });
            if (res.data.is_match) {
                toast.success("It's a Match! 💖");
                setUser(prev => ({ ...prev, is_matched: true, has_liked: true }));
            } else if (action === 'like') {
                setUser(prev => ({ ...prev, has_liked: true }));
                toast.success("Like sent! 💘");
            } else {
                toast.info("Passed");
                navigate(-1);
            }
        } catch (err) {
            toast.error(err.response?.data?.error || "Daily limit reached.");
        }
    };

    if (loading) return (
        <div className="flex items-center justify-center min-h-screen bg-slate-50">
            <div className="animate-pulse flex flex-col items-center">
                <div className="w-16 h-16 bg-slate-200 rounded-full mb-4"></div>
                <div className="h-4 bg-slate-200 rounded w-32"></div>
            </div>
        </div>
    );

    if (!user) return (
        <div className="p-8 text-center text-slate-500 flex flex-col items-center justify-center min-h-[60vh] gap-4">
            <p className="text-base font-semibold text-slate-700">{errorMessage || 'User not found.'}</p>
            <button
                type="button"
                onClick={() => navigate(-1)}
                className="px-5 py-2.5 rounded-full bg-slate-900 text-white text-xs font-bold hover:opacity-90 active:scale-95 transition-all"
            >
                Go Back
            </button>
        </div>
    );

    const photos = Array.isArray(user.photos) ? user.photos : [];
    const currentPhotoRaw = photos[currentPhotoIndex];
    const currentPhotoPath = typeof currentPhotoRaw === 'string' ? currentPhotoRaw : currentPhotoRaw?.image;
    const activePhoto = getMediaUrl(currentPhotoPath, DEFAULT_CARD_PLACEHOLDER);

    const nextPhoto = () => {
        if (currentPhotoIndex < photos.length - 1) {
            setCurrentPhotoIndex(prev => prev + 1);
        }
    };

    const prevPhoto = () => {
        if (currentPhotoIndex > 0) {
            setCurrentPhotoIndex(prev => prev - 1);
        }
    };

    return (
        <div className="min-h-screen bg-slate-50 pb-20 relative overflow-x-hidden flex justify-center">
            <div className="w-full max-w-xl min-h-screen bg-white md:shadow-xl relative md:border-x md:border-slate-200/60 flex flex-col">
                {/* Back Button */}
                <button
                    type="button"
                    onClick={() => navigate(-1)}
                    aria-label="Go back"
                    className="absolute top-6 left-4 z-50 w-10 h-10 bg-black/40 backdrop-blur-md rounded-full flex items-center justify-center text-white active:scale-95 transition-transform"
                >
                    <ChevronLeft size={24} strokeWidth={3} aria-hidden="true" />
                </button>

                {/* Photo Carousel */}
                <div className="relative h-[65vh] w-full bg-slate-900 overflow-hidden">
                <AnimatePresence mode='wait'>
                    <motion.img
                        key={currentPhotoIndex}
                        src={activePhoto}
                        initial={{ opacity: 0, scale: 1.05 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.4 }}
                        className="w-full h-full object-cover"
                        alt={user.first_name || 'User'}
                        onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = DEFAULT_CARD_PLACEHOLDER;
                        }}
                    />
                </AnimatePresence>

                {/* Photo Navigation Controls */}
                {photos.length > 1 && (
                    <div className="absolute inset-0 flex justify-between items-center pointer-events-none px-3 z-10">
                        <button
                            type="button"
                            onClick={prevPhoto}
                            disabled={currentPhotoIndex === 0}
                            aria-label="Previous photo"
                            className="pointer-events-auto w-9 h-9 rounded-full bg-black/35 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/55 disabled:opacity-30 transition-all"
                        >
                            <ChevronLeft size={20} aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            onClick={nextPhoto}
                            disabled={currentPhotoIndex >= photos.length - 1}
                            aria-label="Next photo"
                            className="pointer-events-auto w-9 h-9 rounded-full bg-black/35 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/55 disabled:opacity-30 transition-all"
                        >
                            <ChevronRight size={20} aria-hidden="true" />
                        </button>
                    </div>
                )}

                {/* Gradient Overlay */}
                <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/60 pointer-events-none" />

                {/* Pagination Dots */}
                {photos.length > 1 && (
                    <div className="absolute top-8 left-0 right-0 flex justify-center gap-1.5 pointer-events-none z-10">
                        {photos.map((_, idx) => (
                            <div
                                key={idx}
                                className={`h-1.5 rounded-full transition-all duration-300 shadow-sm ${idx === currentPhotoIndex ? 'w-6 bg-white' : 'w-1.5 bg-white/40'}`}
                            />
                        ))}
                    </div>
                )}
            </div>

            {/* Profile Content Sheet */}
            <div className="relative -mt-10 bg-white rounded-t-[2rem] px-6 pt-8 pb-24 shadow-[0_-10px_40px_rgba(0,0,0,0.1)] min-h-[40vh]">
                {/* Name & Age */}
                <div className="flex justify-between items-start mb-6">
                    <div>
                        <h1 className="text-3xl font-black text-slate-900 flex items-center gap-2 tracking-tight">
                            {user.first_name || 'Member'}{user.age ? <span className="text-2xl font-medium text-slate-500">{user.age}</span> : null}
                            {user.is_verified && <div className="bg-blue-500 text-white rounded-full p-1"><Check size={16} strokeWidth={4} aria-hidden="true" /></div>}
                        </h1>
                        <div className="flex items-center gap-1.5 text-slate-500 mt-1 font-medium">
                            <MapPin size={16} className="text-rose-500" aria-hidden="true" />
                            <span className="capitalize">{user.district || 'Kerala'}</span>
                        </div>
                    </div>
                </div>
                
                {/* Action Buttons Floating just above bio */}
                <div className="flex items-center gap-4 mb-8 justify-center mt-2">
                    {user.is_matched ? (
                        <button
                            type="button"
                            onClick={() => navigate(`/chat/${userId}`)}
                            className="flex-1 bg-gradient-to-r from-rose-500 to-pink-600 text-white py-3.5 rounded-2xl font-black shadow-lg shadow-rose-200 hover:shadow-rose-300 transition-all active:scale-95 flex items-center justify-center gap-2"
                        >
                            <MessageCircle size={20} aria-hidden="true" /> MESSAGE NOW
                        </button>
                    ) : user.has_liked ? (
                        <button
                            type="button"
                            disabled
                            className="flex-1 bg-slate-100 text-slate-400 py-3.5 rounded-2xl font-black shadow-inner cursor-not-allowed flex items-center justify-center gap-2"
                        >
                            LIKE SENT <Check size={18} strokeWidth={3} aria-hidden="true" />
                        </button>
                    ) : (
                        <div className="flex gap-4 w-full">
                            <button type="button" aria-label="Pass" onClick={() => handleSwipe('dislike')} className="flex-1 bg-slate-100 text-slate-500 py-3.5 rounded-2xl font-black hover:bg-slate-200 active:scale-95 transition-all flex justify-center items-center">
                                <X size={24} strokeWidth={3} aria-hidden="true" />
                            </button>
                            <button type="button" onClick={() => handleSwipe('like')} className="flex-[2] bg-gradient-to-r from-green-400 to-emerald-500 text-white py-3.5 rounded-2xl font-black shadow-lg shadow-emerald-200 hover:shadow-emerald-300 active:scale-95 transition-all flex justify-center items-center gap-2">
                                <Heart size={20} fill="white" aria-hidden="true" /> {user.they_liked_me ? 'LIKE BACK' : 'LIKE'}
                            </button>
                        </div>
                    )}
                </div>

                {/* Instagram Profile Section */}
                {user.instagram_handle && (
                    <div className="mb-8 p-4 rounded-3xl bg-gradient-to-r from-pink-50/90 via-rose-50/90 to-purple-50/90 border border-pink-100/90 shadow-xs">
                        <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-3">
                                <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] flex items-center justify-center text-white shadow-md shadow-rose-200">
                                    <Instagram size={22} strokeWidth={2.3} />
                                </div>
                                <div>
                                    <span className="text-[10px] font-black text-rose-600 uppercase tracking-widest block">Instagram Profile</span>
                                    <h4 className="text-base font-black text-slate-900 leading-tight">
                                        @{user.instagram_handle.replace(/^@/, '')}
                                    </h4>
                                </div>
                            </div>
                        </div>

                        <p className="text-xs text-slate-600 font-medium mb-3.5">
                            Connect and view their Instagram photos directly through Twingle!
                        </p>

                        <div className="flex gap-2.5">
                            <button
                                onClick={() => setShowInstagramModal(true)}
                                className="flex-1 py-3 px-3 bg-white text-slate-800 text-xs font-black rounded-xl border border-slate-200/80 shadow-xs hover:bg-slate-50 active:scale-95 transition-all flex items-center justify-center gap-1.5"
                            >
                                <Instagram size={14} className="text-rose-500" /> View on Platform
                            </button>
                            <a
                                href={`https://instagram.com/${user.instagram_handle.replace(/^@/, '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 py-3 px-3 bg-gradient-to-r from-[#833ab4] via-[#fd1d1d] to-[#fcb045] text-white text-xs font-black rounded-xl shadow-md shadow-rose-200 hover:opacity-95 active:scale-95 transition-all flex items-center justify-center gap-1.5"
                            >
                                Open Instagram <ExternalLink size={13} />
                            </a>
                        </div>
                    </div>
                )}

                {/* Bio */}
                <div className="mb-8">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">About Me</h3>
                    <p className="text-slate-700 leading-relaxed text-[15px]">{user.bio || 'No bio yet.'}</p>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-2 gap-4 mb-8">
                    <InfoCard label="Gender" value={user.gender} />
                    <InfoCard label="Height" value={user.height_cm ? `${user.height_cm} cm` : 'N/A'} />
                    <InfoCard label="Interested In" value={user.interested_in} />
                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                        <h3 className="text-[10px] font-bold text-slate-400 uppercase mb-2 tracking-wider">Looking For</h3>
                        <div className="flex flex-wrap gap-1.5">
                            {user.relationship_intents?.length > 0 ? user.relationship_intents.map(i => (
                                <span key={i} className="text-[10px] font-bold bg-white text-rose-500 border border-rose-100 px-2.5 py-1 rounded-full shadow-sm capitalize">
                                    {String(i).replace(/_/g, ' ')}
                                </span>
                            )) : (
                                <span className="text-xs font-semibold text-slate-500">N/A</span>
                            )}
                        </div>
                    </div>
                </div>

                {/* Interests */}
                {user.interests?.length > 0 && (
                    <div className="mb-8">
                        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Interests</h3>
                        <div className="flex flex-wrap gap-2">
                            {user.interests.map((interest) => (
                                <span
                                    key={interest.id || interest.name}
                                    className="px-3.5 py-1.5 rounded-full bg-rose-50 text-rose-600 border border-rose-100 text-xs font-bold"
                                >
                                    {interest.name}
                                </span>
                            ))}
                        </div>
                    </div>
                )}
            </div>
            </div>

            {/* In-Platform Instagram Viewer Modal */}
            <AnimatePresence>
                {showInstagramModal && user.instagram_handle && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
                        onClick={() => setShowInstagramModal(false)}
                    >
                        <motion.div
                            initial={{ y: 100, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            exit={{ y: 100, opacity: 0 }}
                            transition={{ type: "spring", damping: 25, stiffness: 300 }}
                            className="bg-white w-full max-w-md rounded-t-[2.5rem] sm:rounded-[2.5rem] overflow-hidden shadow-2xl max-h-[90vh] flex flex-col"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Modal Header */}
                            <div className="p-5 pb-4 bg-gradient-to-r from-[#833ab4] via-[#fd1d1d] to-[#fcb045] text-white flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                    <Instagram size={22} strokeWidth={2.5} />
                                    <h3 className="font-black text-lg">Instagram Profile</h3>
                                </div>
                                <button
                                    onClick={() => setShowInstagramModal(false)}
                                    className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center text-white transition-colors"
                                >
                                    <X size={18} strokeWidth={2.5} />
                                </button>
                            </div>

                            {/* Profile Header Inside Modal */}
                            <div className="p-6 pb-4 border-b border-slate-100 flex items-center gap-4 bg-slate-50/50">
                                <div className="relative">
                                    <div className="w-16 h-16 rounded-full p-0.5 bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888]">
                                        <img
                                            src={activePhoto}
                                            className="w-full h-full object-cover rounded-full border-2 border-white"
                                            alt=""
                                        />
                                    </div>
                                    <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#e1306c] text-white flex items-center justify-center border-2 border-white shadow-xs">
                                        <Instagram size={12} strokeWidth={2.5} />
                                    </div>
                                </div>
                                <div className="flex-1 min-w-0">
                                    <h4 className="font-black text-lg text-slate-900 truncate">{user.first_name}</h4>
                                    <p className="text-sm font-bold text-rose-500">@{user.instagram_handle.replace(/^@/, '')}</p>
                                    <p className="text-xs text-slate-500 font-medium">Twingle Linked Account</p>
                                </div>
                            </div>

                            {/* In-Platform Viewer Body */}
                            <div className="p-6 flex-1 overflow-y-auto space-y-5">
                                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 text-center">
                                    <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-gradient-to-tr from-amber-400 via-rose-500 to-purple-600 flex items-center justify-center text-white shadow-md shadow-rose-200">
                                        <Instagram size={28} />
                                    </div>
                                    <h5 className="font-black text-slate-900 text-lg mb-1">
                                        @{user.instagram_handle.replace(/^@/, '')}
                                    </h5>
                                    <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto mb-5 font-medium">
                                        View photos, stories, and connect with {user.first_name} directly on Instagram.
                                    </p>

                                    <div className="space-y-2.5">
                                        <a
                                            href={`https://instagram.com/${user.instagram_handle.replace(/^@/, '')}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="w-full py-3.5 bg-gradient-to-r from-[#833ab4] via-[#fd1d1d] to-[#fcb045] text-white font-bold rounded-xl shadow-lg shadow-pink-200 hover:opacity-95 active:scale-98 transition-all flex items-center justify-center gap-2 text-sm"
                                        >
                                            <Instagram size={18} /> Open in Instagram App
                                        </a>

                                        <button
                                            onClick={async () => {
                                                const link = `https://instagram.com/${user.instagram_handle.replace(/^@/, '')}`;
                                                try {
                                                    if (navigator.clipboard) {
                                                        await navigator.clipboard.writeText(link);
                                                        toast.success("Instagram link copied!");
                                                    } else {
                                                        toast.info(link);
                                                    }
                                                } catch (e) {
                                                    toast.info(link);
                                                }
                                            }}
                                            className="w-full py-3 bg-white border border-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-50 active:scale-98 transition-all text-xs"
                                        >
                                            Copy Profile Link
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

const InfoCard = ({ label, value }) => (
    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
        <h3 className="text-[10px] font-bold text-slate-400 uppercase mb-1 tracking-wider">{label}</h3>
        <p className="font-semibold text-slate-800 capitalize">{value || 'N/A'}</p>
    </div>
);

export default PublicProfile;
