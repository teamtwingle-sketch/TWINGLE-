
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { getMediaUrl, DEFAULT_CARD_PLACEHOLDER } from '../api/client';
import { MessageCircle, Heart, Lock } from 'lucide-react';

const Matches = () => {
    const [activeTab, setActiveTab] = useState('matches'); // matches | received | sent
    const [matches, setMatches] = useState([]);
    const [sentLikes, setSentLikes] = useState([]);
    const [receivedLikes, setReceivedLikes] = useState([]);
    const [isPremium, setIsPremium] = useState(false);
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        fetchMatches();
        fetchSentLikes();
        fetchReceivedLikes();
    }, []);

    const fetchMatches = async () => {
        try {
            const res = await api.get('/matches/');
            const uniqueById = Array.from(new Map(res.data.map(item => [item.user_id, item])).values());
            setMatches(uniqueById);
            setLoading(false);
        } catch (err) {
            console.error(err);
            setLoading(false);
        }
    };

    const fetchSentLikes = async () => {
        try {
            const res = await api.get('/matches/sent/');
            setSentLikes(res.data);
        } catch (err) {
            console.error(err);
        }
    };

    const fetchReceivedLikes = async () => {
        try {
            const res = await api.get('/matches/received/');
            setReceivedLikes(res.data.likes || []);
            setIsPremium(res.data.is_premium || false);
        } catch (err) {
            console.error(err);
        }
    };

    return (
        <div className="flex flex-col h-full bg-paper">
            {/* Header */}
            <div className="px-5 md:px-8 pt-4 md:pt-6 pb-3 bg-white/90 backdrop-blur-2xl sticky top-0 z-10 border-b border-slate-100">
                <div className="max-w-6xl mx-auto w-full">
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-2">
                        <h1 className="app-title">Connections</h1>
                        <div className="flex p-1 bg-slate-100 rounded-2xl gap-1 w-full md:w-auto md:min-w-[420px]">
                            <button
                                aria-pressed={activeTab === 'matches'}
                                onClick={() => { if (navigator.vibrate) navigator.vibrate(40); setActiveTab('matches'); }}
                                className={`flex-1 whitespace-nowrap py-2.5 px-1 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 active:scale-95 ${activeTab === 'matches' ? 'bg-white text-slate-900 shadow-[0_2px_8px_rgba(0,0,0,0.06)]' : 'text-slate-500 hover:text-slate-700'}`}
                            >
                                Matches <span className={`ml-1 text-[10px] px-1 py-0.5 rounded-full ${activeTab === 'matches' ? 'bg-brand-primary/10 text-brand-primary' : 'bg-slate-200 text-slate-500'}`}>{matches.length}</span>
                            </button>
                            <button
                                aria-pressed={activeTab === 'received'}
                                onClick={() => { if (navigator.vibrate) navigator.vibrate(40); setActiveTab('received'); }}
                                className={`flex-1 whitespace-nowrap py-2.5 px-1 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 active:scale-95 ${activeTab === 'received' ? 'bg-white text-slate-900 shadow-[0_2px_8px_rgba(0,0,0,0.06)]' : 'text-slate-500 hover:text-slate-700'}`}
                            >
                                Likes You <span className={`ml-1 text-[10px] px-1 py-0.5 rounded-full ${activeTab === 'received' ? 'bg-brand-primary/10 text-brand-primary' : 'bg-slate-200 text-slate-500'}`}>{receivedLikes.length}</span>
                            </button>
                            <button
                                aria-pressed={activeTab === 'sent'}
                                onClick={() => { if (navigator.vibrate) navigator.vibrate(40); setActiveTab('sent'); }}
                                className={`flex-1 whitespace-nowrap py-2.5 px-1 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 active:scale-95 ${activeTab === 'sent' ? 'bg-white text-slate-900 shadow-[0_2px_8px_rgba(0,0,0,0.06)]' : 'text-slate-500 hover:text-slate-700'}`}
                            >
                                Sent <span className={`ml-1 text-[10px] px-1 py-0.5 rounded-full ${activeTab === 'sent' ? 'bg-brand-primary/10 text-brand-primary' : 'bg-slate-200 text-slate-500'}`}>{sentLikes.length}</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 md:p-8 pb-28 md:pb-12 overscroll-y-contain">
                <div className="max-w-6xl mx-auto w-full">
                    {loading ? (
                        <div className="flex items-center justify-center py-24 text-slate-400 font-bold">
                            Loading connections...
                        </div>
                    ) : activeTab === 'matches' ? (
                        matches.length > 0 ? (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 lg:gap-6">
                                {matches.map(match => (
                                    <button type="button" aria-label={`Message ${match.name}`} key={match.user_id} className="relative aspect-[3/4] rounded-[24px] overflow-hidden shadow-sm group cursor-pointer active:scale-95 hover:shadow-md transition-all" onClick={() => navigate(`/chat/${match.user_id}`)}>
                                        <img
                                            src={getMediaUrl(match.photo, DEFAULT_CARD_PLACEHOLDER)}
                                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                            alt={match.name}
                                            onError={(e) => {
                                                e.currentTarget.onerror = null;
                                                e.currentTarget.src = DEFAULT_CARD_PLACEHOLDER;
                                            }}
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
                                        <div className="absolute bottom-3 left-3 right-3 text-left flex justify-between items-end">
                                            <p className="truncate font-[800] text-white text-[17px] drop-shadow-md leading-tight">{match.name}</p>
                                            <span className="w-10 h-10 rounded-full bg-brand-primary flex items-center justify-center shadow-[0_4px_12px_rgba(236,72,153,0.4)] transform transition active:scale-90 shrink-0">
                                                <MessageCircle size={18} fill="white" className="text-white" />
                                            </span>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center h-full text-center py-20">
                                <div className="w-20 h-20 bg-rose-100 rounded-full flex items-center justify-center mb-4">
                                    <Heart className="text-brand-primary" size={34} />
                                </div>
                                <h3 className="font-bold text-slate-600">No matches yet</h3>
                                <p className="text-slate-500 text-sm mt-2">When you both like each other, you’ll see your match here.</p>
                                <button
                                    onClick={() => navigate('/')}
                                    className="mt-6 px-6 py-2 gradient-bg text-white rounded-full font-bold text-sm"
                                >
                                    Start Swiping
                                </button>
                            </div>
                        )
                    ) : activeTab === 'received' ? (
                        /* Liked Me (Received) Tab */
                        receivedLikes.length > 0 ? (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 lg:gap-6">
                                {!isPremium && (
                                    <div className="col-span-2 sm:col-span-3 md:col-span-3 lg:col-span-4 xl:col-span-5 bg-gradient-to-r from-orange-100 to-rose-100 p-4 md:p-6 rounded-2xl mb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-rose-200 shadow-sm">
                                        <div>
                                            <p className="font-black text-rose-600 tracking-tight text-base md:text-lg">See who likes you</p>
                                            <p className="text-[12px] text-rose-500 font-bold mt-0.5">Upgrade to Gold to reveal all {receivedLikes.length} secret admirers</p>
                                        </div>
                                        <button onClick={() => navigate('/subscription')} className="px-5 py-2.5 bg-gradient-to-r from-rose-500 to-orange-500 text-white text-[12px] font-black tracking-wide rounded-full shadow-md active:scale-95 transition-transform flex items-center gap-1.5 shrink-0 self-start sm:self-auto">
                                            <Lock size={13} strokeWidth={3} /> UNLOCK NOW
                                        </button>
                                    </div>
                                )}
                                {receivedLikes.map(user => (
                                    <button type="button" key={user.user_id} className={`relative aspect-[3/4] rounded-[24px] overflow-hidden shadow-sm transition-transform ${isPremium ? 'active:scale-95 cursor-pointer' : 'cursor-pointer'}`} onClick={() => isPremium ? navigate(`/profile/${user.user_id}`) : navigate('/subscription')}>
                                        <img
                                            src={getMediaUrl(user.photo, DEFAULT_CARD_PLACEHOLDER)}
                                            className={`w-full h-full object-cover transition-all ${!isPremium ? 'blur-xl scale-125 saturate-200 contrast-125 brightness-110' : ''}`}
                                            alt={isPremium ? user.name : "Someone"}
                                            onError={(e) => {
                                                e.currentTarget.onerror = null;
                                                e.currentTarget.src = DEFAULT_CARD_PLACEHOLDER;
                                            }}
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
                                        
                                        {!isPremium && (
                                            <div className="absolute inset-0 flex items-center justify-center">
                                                <div className="w-12 h-12 bg-white/20 backdrop-blur-md rounded-full flex items-center justify-center shadow-lg border border-white/30">
                                                    <Heart className="text-white fill-white/80" size={24} />
                                                </div>
                                            </div>
                                        )}

                                        <div className="absolute bottom-3 left-3 right-3 text-left">
                                            <p className="truncate font-[800] text-white text-[16px] drop-shadow-md">
                                                {isPremium ? `${user.name}${user.age ? `, ${user.age}` : ''}` : "Someone LIKED you!"}
                                            </p>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center h-full text-center py-20">
                                <h3 className="font-bold text-slate-600">No likes yet</h3>
                                <p className="text-slate-600 text-sm mt-1">Keep swiping to get noticed!</p>
                            </div>
                        )
                    ) : (
                        /* Sent Likes Tab */
                        sentLikes.length > 0 ? (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 lg:gap-6">
                                {sentLikes.map(user => (
                                    <button type="button" key={user.user_id} className="relative aspect-[3/4] rounded-[24px] overflow-hidden opacity-90 border-[3px] border-slate-200/50 cursor-pointer active:scale-95 transition-transform" onClick={() => navigate(`/profile/${user.user_id}`)}>
                                        <img
                                            src={getMediaUrl(user.photo, DEFAULT_CARD_PLACEHOLDER)}
                                            className="w-full h-full object-cover saturate-[50%]"
                                            alt={user.name}
                                            onError={(e) => {
                                                e.currentTarget.onerror = null;
                                                e.currentTarget.src = DEFAULT_CARD_PLACEHOLDER;
                                            }}
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-black/10 flex items-center justify-center">
                                            <span className="px-4 py-1.5 bg-white/20 backdrop-blur-md rounded-full text-white text-[11px] font-black tracking-wider border border-white/40 shadow-xl uppercase">Pending</span>
                                        </div>
                                        <div className="absolute bottom-3 left-3 right-3 text-left">
                                            <p className="truncate font-[800] text-white text-[16px] drop-shadow-md">
                                                {user.name}{user.age ? `, ${user.age}` : ''}
                                            </p>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center h-full text-center py-20">
                                <h3 className="font-bold text-slate-600">No pending likes</h3>
                                <p className="text-slate-600 text-sm mt-1">You haven't liked anyone yet.</p>
                            </div>
                        )
                    )}
                </div>
            </div>
        </div>
    );
};

export default Matches;
