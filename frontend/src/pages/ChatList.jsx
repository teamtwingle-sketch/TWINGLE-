import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { getMediaUrl, DEFAULT_AVATAR_PLACEHOLDER } from '../api/client';
import { toast } from 'react-toastify';
import { Search, Heart, X, MessagesSquare } from 'lucide-react';

const ChatList = () => {
    const [status, setStatus] = useState('loading');
    const [chats, setChats] = useState([]);
    const navigate = useNavigate();
    const prevChatsRef = useRef([]);
    const hasLoadedRef = useRef(false);
    const [searchQuery, setSearchQuery] = useState('');

    const fetchChats = useCallback(async () => {
        try {
            const res = await api.get('/chats/');
            const newChats = Array.isArray(res.data) ? res.data : [];

            // Only toast new incoming messages after initial list load
            if (hasLoadedRef.current) {
                newChats.forEach(nc => {
                    const old = prevChatsRef.current.find(oc => oc.user_id === nc.user_id);
                    if (nc.unread_count > (old?.unread_count || 0)) {
                        toast.info(`New message from ${nc.name}`, { icon: '💬' });
                    }
                });
            }
            hasLoadedRef.current = true;
            setStatus('ready');

            // Compare before calling setChats to avoid constant re-rendering and list flashing
            const prev = prevChatsRef.current;
            const hasChanged = prev.length !== newChats.length || newChats.some((nc, i) => {
                const pc = prev[i];
                return !pc || pc.user_id !== nc.user_id || pc.unread_count !== nc.unread_count || pc.last_msg !== nc.last_msg || pc.time !== nc.time;
            });

            if (hasChanged) {
                setChats(newChats);
                prevChatsRef.current = newChats;
            }
        } catch {
            if (!hasLoadedRef.current) setStatus('error');
        }
    }, []);

    useEffect(() => {
        const initial = setTimeout(fetchChats, 0);
        const interval = setInterval(fetchChats, 4000);
        return () => {
            clearTimeout(initial);
            clearInterval(interval);
        };
    }, [fetchChats]);

    const filteredChats = chats.filter(chat =>
        (chat.name || '').toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <div className="flex-1 bg-paper min-h-full flex flex-col">
            <div className="max-w-3xl mx-auto w-full flex-1 flex flex-col bg-white md:border-x md:border-slate-200/60 md:shadow-xs min-h-full">
                {/* Header */}
                <div className="sticky top-0 bg-white/90 backdrop-blur-xl z-10 px-6 pt-6 pb-4 border-b border-slate-50">
                    <div className="flex justify-between items-center mb-4">
                        <h1 className="app-title">Messages</h1>
                        <button
                            type="button"
                            onClick={() => navigate('/matches')}
                            aria-label="View Matches"
                            title="View Matches"
                            className="p-2.5 bg-rose-50 rounded-full text-rose-500 hover:bg-rose-100 active:scale-95 transition-all"
                        >
                            <Heart size={20} />
                        </button>
                    </div>

                    {/* Search Bar */}
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                        <input
                            type="text"
                            placeholder="Search by name"
                            aria-label="Search matches"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full bg-slate-100 border-none rounded-2xl py-3 pl-10 pr-10 text-sm font-semibold text-slate-700 placeholder:text-slate-500 focus:ring-2 focus:ring-rose-500/20 focus:bg-white transition-all"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                aria-label="Clear search"
                                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 transition-colors"
                            >
                                <X size={15} />
                            </button>
                        )}
                    </div>
                </div>

                {/* List */}
                <div>
                    {filteredChats.map((chat) => (
                        <button
                            type="button"
                            key={chat.user_id}
                            onClick={() => navigate(`/chat/${chat.user_id}`)}
                            className="w-full text-left px-5 py-4 flex items-center gap-4 active:scale-[0.98] transition-all cursor-pointer hover:bg-slate-50 border-b border-slate-50 last:border-none group"
                        >
                            <div className="relative">
                                <img
                                    src={getMediaUrl(chat.photo, DEFAULT_AVATAR_PLACEHOLDER)}
                                    className="w-16 h-16 rounded-full object-cover bg-slate-100 ring-2 ring-white shadow-sm group-hover:ring-rose-100 transition-all"
                                    alt={chat.name}
                                    onError={(e) => {
                                        e.currentTarget.onerror = null;
                                        e.currentTarget.src = DEFAULT_AVATAR_PLACEHOLDER;
                                    }}
                                />
                                {chat.unread_count > 0 && (
                                    <span className="absolute top-0 right-0 w-4 h-4 bg-rose-500 rounded-full border-2 border-white"></span>
                                )}
                            </div>

                            <div className="flex-1 min-w-0">
                                <div className="flex justify-between items-baseline mb-1">
                                    <h3 className="font-bold text-lg text-slate-800 truncate">{chat.name}</h3>
                                    <span className={`shrink-0 text-xs font-bold uppercase tracking-wide ${chat.unread_count > 0 ? 'text-rose-500' : 'text-slate-400'}`}>
                                        {chat.time ? new Date(chat.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                                    </span>
                                </div>
                                <div className="flex justify-between items-center gap-2">
                                    <p className={`text-sm truncate leading-relaxed ${chat.unread_count > 0 ? 'font-bold text-slate-900' : 'text-slate-500'}`}>
                                        {chat.last_msg}
                                    </p>
                                    {chat.unread_count > 0 && (
                                        <span className="min-w-[20px] h-5 px-1.5 flex items-center justify-center bg-gradient-to-r from-rose-500 to-pink-600 text-white text-[10px] font-bold rounded-full shadow-sm shadow-rose-200">
                                            {chat.unread_count}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </button>
                    ))}
                </div>

                {filteredChats.length === 0 && (
                    <div role="status" className="flex flex-col items-center text-center px-6 pt-16">
                        <div className="w-16 h-16 bg-rose-50 text-brand-primary rounded-full grid place-items-center mb-5">
                            {searchQuery ? <Search /> : <MessagesSquare />}
                        </div>
                        {status === 'loading' ? <p>Loading messages…</p> : status === 'error' ? (
                            <p>Couldn’t load your chats. <button onClick={fetchChats} className="underline">Try again</button></p>
                        ) : searchQuery ? <p>No conversations found</p> : (
                            <>
                                <h2 className="font-bold text-xl">No messages yet</h2>
                                <p className="text-slate-500 mt-2">Start a conversation with one of your matches.</p>
                                <button onClick={() => navigate('/matches')} className="mt-6 bg-brand-primary text-white font-bold px-6 py-3 rounded-full">See matches</button>
                            </>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default ChatList;
