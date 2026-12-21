import React, { useState, useRef, useEffect, useId } from 'react';
import { motion, useMotionValue, useTransform } from 'framer-motion';
import { Heart, X, Undo, Zap, MapPin, Info, Check, Instagram, ChevronLeft, ChevronRight } from 'lucide-react';
import { getMediaUrl, DEFAULT_CARD_PLACEHOLDER } from '../api/client';

export const SwipeCard = ({ user, onSwipe, onTap, active }) => {
    const x = useMotionValue(0);
    const rotate = useTransform(x, [-200, 200], [-25, 25]);
    const opacity = useTransform(x, [-200, -150, 0, 150, 200], [0, 1, 1, 1, 0]);
    const likeOpacity = useTransform(x, [50, 150], [0, 1]);
    const nopeOpacity = useTransform(x, [-50, -150], [0, 1]);

    const [leaveX, setLeaveX] = useState(null);
    const isDragging = useRef(false);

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

        // Small delay prevents tap from firing immediately after drag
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
            inert={!active}
            role="button"
            tabIndex={0}
            aria-label={`View ${user.first_name || 'profile'} details`}
            onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    handleTap();
                }
            }}
            className="absolute inset-0 m-auto w-full max-w-[430px] h-full max-h-[640px] cursor-grab active:cursor-grabbing rounded-3xl"
        >
            <div className="relative w-full h-full bg-white rounded-3xl overflow-hidden shadow-[0_10px_26px_-10px_rgba(45,20,25,0.28)]">
                <img
                    src={getMediaUrl(user.photos?.[0], DEFAULT_CARD_PLACEHOLDER)}
                    className="w-full h-full object-cover pointer-events-none"
                    alt={user.first_name}
                    data-testid="swipe-card-img"
                    onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = DEFAULT_CARD_PLACEHOLDER;
                    }}
                />

                {/* Indicators */}
                <motion.div style={{ opacity: likeOpacity }} className="absolute top-10 left-10 border-4 border-green-500 rounded-lg px-4 py-2 -rotate-12">
                    <span className="text-green-500 font-black text-4xl uppercase">Like</span>
                </motion.div>
                <motion.div style={{ opacity: nopeOpacity }} className="absolute top-10 right-10 border-4 border-red-500 rounded-lg px-4 py-2 rotate-12">
                    <span className="text-red-500 font-black text-4xl uppercase">Nope</span>
                </motion.div>

                {/* Info */}
                <div className="profile-summary absolute bottom-0 left-0 right-0 p-5 sm:p-7 pt-20 sm:pt-24 bg-gradient-to-t from-black/90 via-black/55 to-transparent text-white pointer-events-none">
                    <div className="flex items-center gap-2 mb-1">
                        <h2 className="text-[32px] font-bold leading-tight tracking-tight truncate">{user.first_name || 'Someone'}{user.age ? `, ${user.age}` : ''}</h2>
                        {user.is_verified && <div className="bg-blue-500 text-white rounded-full p-1 border-2 border-white shadow-sm"><Check size={12} strokeWidth={4} /></div>}
                        <Info className="ml-auto shrink-0" size={24} aria-hidden="true" />
                    </div>
                    <div className="flex items-center gap-1.5 text-white mt-2">
                        <div className="bg-black/30 backdrop-blur-md p-1 rounded-full text-white/90">
                            <MapPin size={14} />
                        </div>
                        <span className="text-[15px] font-medium capitalize">{user.district || 'Kerala'} district</span>
                    </div>
                    <p className="mt-3 text-[15px] line-clamp-2 text-white/95 break-words">
                        {user.bio || 'Seeking a meaningful connection...'}
                    </p>
                </div>
            </div>
        </motion.div>
    );
};

export const ProfileDetailsModal = ({ user, onClose }) => {
    const photos = Array.isArray(user?.photos) ? user.photos : [];
    const [photoIdx, setPhotoIdx] = useState(0);

    useEffect(() => {
        const handleEsc = (e) => {
            if (e.key === 'Escape') onClose?.();
        };
        window.addEventListener('keydown', handleEsc);
        return () => window.removeEventListener('keydown', handleEsc);
    }, [onClose]);

    const activePhoto = getMediaUrl(photos[photoIdx], DEFAULT_CARD_PLACEHOLDER);

    return (
        <motion.div
            initial={{ opacity: 0, y: 100 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 100 }}
            role="dialog"
            aria-modal="true"
            aria-label={`${user.first_name || 'User'} profile details`}
            className="absolute inset-0 z-50 bg-paper p-4 overflow-y-auto"
        >
            <div className="max-w-xl mx-auto relative pt-2">
                <button
                    type="button"
                    onClick={onClose}
                    autoFocus
                    aria-label="Close profile details"
                    className="sticky top-2 ml-auto z-20 flex items-center justify-center p-2.5 bg-white/90 hover:bg-slate-100 rounded-full text-slate-600 shadow-md border border-slate-200/70 transition-colors"
                >
                    <X size={20} />
                </button>
                <div className="mt-2">
                    <div className="relative w-full aspect-[3/4] max-h-[58dvh] rounded-2xl overflow-hidden shadow-lg mb-6 bg-slate-100">
                        {photos.length > 1 && (
                            <div className="absolute top-3 left-3 right-3 z-10 flex gap-1.5">
                                {photos.map((_, idx) => (
                                    <div
                                        key={idx}
                                        className={`h-1 flex-1 rounded-full transition-colors ${idx === photoIdx ? 'bg-white' : 'bg-white/40'}`}
                                    />
                                ))}
                            </div>
                        )}
                        <img
                            src={activePhoto}
                            className="w-full h-full object-cover"
                            alt={user.first_name || 'User'}
                            onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = DEFAULT_CARD_PLACEHOLDER;
                            }}
                        />
                        {photos.length > 1 && (
                            <>
                                <button
                                    type="button"
                                    aria-label="Previous photo"
                                    onClick={() => setPhotoIdx(i => Math.max(0, i - 1))}
                                    disabled={photoIdx === 0}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/45 text-white disabled:opacity-30 hover:bg-black/65 transition-all"
                                >
                                    <ChevronLeft size={20} />
                                </button>
                                <button
                                    type="button"
                                    aria-label="Next photo"
                                    onClick={() => setPhotoIdx(i => Math.min(photos.length - 1, i + 1))}
                                    disabled={photoIdx >= photos.length - 1}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/45 text-white disabled:opacity-30 hover:bg-black/65 transition-all"
                                >
                                    <ChevronRight size={20} />
                                </button>
                            </>
                        )}
                    </div>
                    <div className="flex items-center gap-2">
                        <h2 className="text-3xl font-black text-slate-900">{user.first_name}{user.age ? `, ${user.age}` : ''}</h2>
                        {user.is_verified && <div className="bg-blue-500 text-white rounded-full p-1"><Check size={16} strokeWidth={4} /></div>}
                    </div>
                    <div className="flex items-center gap-1 text-slate-500 font-medium mt-1">
                        <MapPin size={18} />
                        <span className="capitalize">{user.district || 'Kerala'}</span>
                    </div>

                    <div className="mt-6">
                        <h3 className="font-bold text-slate-900 mb-2">About</h3>
                        <p className="text-slate-600 leading-relaxed text-lg italic">
                            {user.bio || 'Seeking a meaningful connection...'}
                        </p>
                    </div>

                    {user.instagram_handle && (
                        <div className="mt-6 p-4 rounded-2xl bg-gradient-to-r from-pink-50 via-rose-50 to-purple-50 border border-pink-100 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] flex items-center justify-center text-white shadow-xs">
                                    <Instagram size={20} strokeWidth={2.3} />
                                </div>
                                <div>
                                    <span className="text-[10px] font-black text-rose-600 uppercase tracking-wider block">Instagram</span>
                                    <span className="text-sm font-bold text-slate-800">@{user.instagram_handle.replace(/^@/, '')}</span>
                                </div>
                            </div>
                            <a
                                href={`https://instagram.com/${user.instagram_handle.replace(/^@/, '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="px-3.5 py-2 bg-gradient-to-r from-[#833ab4] via-[#fd1d1d] to-[#fcb045] text-white text-xs font-bold rounded-xl shadow-xs hover:opacity-90 transition-opacity flex items-center gap-1"
                            >
                                View ↗
                            </a>
                        </div>
                    )}

                    <div className="mt-8 p-4 bg-brand-primary/5 rounded-2xl border border-brand-primary/10">
                        <p className="text-center text-sm font-semibold text-brand-primary">
                            Match with {user.first_name} to see full profile!
                        </p>
                    </div>
                </div>
            </div>
        </motion.div>
    );
};

export const OutOfSwipesView = ({ isOpen = true, onUpgrade, onClose, limit = 6, mode = 'discovery' }) => {
    const dialogRef = useRef(null);
    const titleId = useId();

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        if (isOpen) {
            if (!dialog.open) {
                dialog.showModal();
            }
        } else if (dialog.open) {
            dialog.close();
        }
    }, [isOpen]);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

        const isOutside = (e) => {
            const rect = dialog.getBoundingClientRect();
            return (
                e.clientX < rect.left ||
                e.clientX > rect.right ||
                e.clientY < rect.top ||
                e.clientY > rect.bottom
            );
        };

        let pressedOutside = false;
        const onPointerDown = (e) => {
            pressedOutside = isOutside(e);
        };
        const onPointerUp = (e) => {
            if (pressedOutside && isOutside(e) && dialog.open) {
                dialog.close();
            }
            pressedOutside = false;
        };

        dialog.addEventListener('pointerdown', onPointerDown);
        dialog.addEventListener('pointerup', onPointerUp);
        return () => {
            dialog.removeEventListener('pointerdown', onPointerDown);
            dialog.removeEventListener('pointerup', onPointerUp);
        };
    }, []);

    const handleClose = () => {
        if (dialogRef.current?.open) {
            dialogRef.current.close();
        } else {
            onClose?.();
        }
    };

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={titleId}
            closedby="any"
            onClose={() => onClose?.()}
            className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl bg-white p-0 text-slate-900 shadow-2xl border border-slate-100 backdrop:bg-slate-900/55 backdrop:backdrop-blur-xs"
        >
            <div className="relative flex flex-col items-center p-7 pt-10 text-center">
                <button
                    type="button"
                    onClick={handleClose}
                    aria-label="Close Out of Swipes dialog"
                    title="Close"
                    className="absolute top-3.5 right-3.5 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800 active:scale-95 transition-all"
                >
                    <X size={18} aria-hidden="true" />
                </button>

                <div className="bg-gradient-to-br from-rose-500 to-pink-500 w-20 h-20 rounded-full flex items-center justify-center mb-5 shadow-xl shadow-rose-200">
                    <Heart size={40} fill="white" className="text-transparent" aria-hidden="true" />
                </div>
                <h1 id={titleId} className="text-2xl font-black text-slate-800 mb-2.5 tracking-tight">
                    Out of Swipes!
                </h1>
                <p className="text-sm text-slate-500 mb-6 leading-relaxed">
                    {limit >= 60
                        ? `You've hit your daily limit of ${limit} swipes.`
                        : mode === 'explore'
                            ? `You've hit your daily Explore limit of ${limit} free swipes.`
                            : `You've hit your daily limit of ${limit} free swipes.`}{' '}
                    Discover more matches and keep the connections going by grabbing a Premium tier.
                </p>

                <div className="w-full space-y-2.5">
                    <button
                        type="button"
                        onClick={onUpgrade}
                        className="bg-slate-900 border border-slate-800 text-white font-black px-8 py-3.5 rounded-full shadow-[0_10px_30px_rgba(0,0,0,0.15)] active:scale-95 transition-all text-sm w-full flex items-center justify-center gap-2"
                    >
                        <Zap size={18} className="text-yellow-400" fill="currentColor" aria-hidden="true" /> UNLOCK PREMIUM
                    </button>
                    <button
                        type="button"
                        autoFocus
                        onClick={handleClose}
                        className="w-full py-3 rounded-full bg-slate-100 text-slate-700 font-bold text-xs hover:bg-slate-200 active:scale-95 transition-all"
                    >
                        Close
                    </button>
                </div>
            </div>
        </dialog>
    );
};

export const LimitReachedNotice = ({ onUpgrade, onMatches, limit = 6, mode = 'discovery' }) => (
    <div className="text-center p-8 glass rounded-3xl max-w-sm">
        <Heart className="mx-auto text-brand-primary mb-3" size={34} />
        <h2 className="text-xl font-black text-slate-900">
            {mode === 'explore' ? 'Explore Swipe Limit Reached' : 'Daily Swipe Limit Reached'}
        </h2>
        <p className="text-slate-500 mt-2 text-sm">
            {limit >= 60
                ? `You have used all ${limit} swipes today.`
                : mode === 'explore'
                    ? `You have used all ${limit} free Explore swipes today.`
                    : `You have used all ${limit} free swipes today.`}{' '}
            Check your matches or upgrade for more swipes.
        </p>
        <div className="mt-5 flex flex-col gap-2.5">
            <button
                type="button"
                onClick={onUpgrade}
                className="px-5 py-2.5 bg-slate-900 text-white text-xs font-black rounded-full hover:opacity-95"
            >
                Unlock Premium
            </button>
            <button
                type="button"
                onClick={onMatches}
                className="px-5 py-2.5 bg-white text-slate-700 text-xs font-bold rounded-full border border-slate-200 hover:bg-slate-50"
            >
                View Matches
            </button>
        </div>
    </div>
);

export const SwipeControls = ({ onUndo, onDislike, onLike, onBoost }) => (
    <>
        <div className="swipe-actions shrink-0 flex items-center justify-center gap-5 py-3 w-full max-w-[360px] mx-auto select-none">
            <button
                type="button"
                onClick={onUndo}
                aria-label="Undo swipe"
                className="w-12 h-12 flex items-center justify-center rounded-full bg-white shadow-[0_8px_20px_rgba(0,0,0,0.06)] text-amber-600 active:scale-90 active:bg-yellow-50 transition-all active:shadow-sm"
                title="Undo (Z)"
            >
                <Undo size={22} strokeWidth={2.5} />
            </button>
            <button
                type="button"
                onClick={onDislike}
                aria-label="Nope"
                className="w-16 h-16 flex items-center justify-center rounded-full border border-slate-200 text-slate-800 bg-white shadow-sm transform active:scale-90 active:bg-red-50 transition-all touch-manipulation"
                title="Nope (←)"
            >
                <X size={30} strokeWidth={3} />
            </button>
            <button
                type="button"
                onClick={onLike}
                aria-label="Like"
                className="w-16 h-16 flex items-center justify-center rounded-full border border-brand-primary text-white bg-brand-primary shadow-lg shadow-rose-200 transform active:scale-90 active:bg-green-50 transition-all touch-manipulation"
                title="Like (→)"
            >
                <Heart size={30} fill="currentColor" />
            </button>
            <button
                type="button"
                onClick={onBoost}
                aria-label="Boost profile"
                className="w-12 h-12 flex items-center justify-center rounded-full bg-white shadow-[0_8px_20px_rgba(0,0,0,0.06)] text-purple-500 active:scale-90 active:bg-purple-50 transition-all active:shadow-sm"
                title="Boost"
            >
                <Zap size={22} strokeWidth={2.5} />
            </button>
        </div>

        <div className="hidden md:flex items-center justify-center gap-6 text-[13px] text-slate-500 font-semibold mb-1 select-none">
            <span className="flex items-center gap-1.5"><kbd className="px-2 py-0.5 bg-white shadow-xs border border-slate-200 rounded text-[10px] text-slate-600 font-mono">←</kbd> Pass</span>
            <span className="flex items-center gap-1.5"><kbd className="px-2 py-0.5 bg-white shadow-xs border border-slate-200 rounded text-[10px] text-slate-600 font-mono">Z</kbd> Undo</span>
            <span className="flex items-center gap-1.5"><kbd className="px-2 py-0.5 bg-white shadow-xs border border-slate-200 rounded text-[10px] text-slate-600 font-mono">→</kbd> Like</span>
        </div>
    </>
);
