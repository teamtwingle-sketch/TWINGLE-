import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Send, Users, Info, X, Reply } from 'lucide-react';
import api, { getWsUrl } from '../api/client';
import { toast } from 'react-toastify';
import { motion, AnimatePresence, useMotionValue, useTransform } from 'framer-motion';

const PublicChat = () => {
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [status, setStatus] = useState('connecting');
    const [replyTo, setReplyTo] = useState(null);
    const scrollRef = useRef(null);
    const scrollContainerRef = useRef(null);
    const isNearBottomRef = useRef(true);
    const hasInitialScrollRef = useRef(false);
    const userId = parseInt(localStorage.getItem('user_id'));
    const wsRef = useRef(null);

    const scrollToBottom = useCallback((smooth = true) => {
        scrollRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    }, []);

    const handleScroll = (e) => {
        const el = e.target;
        isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 180;
    };

    const fetchHistory = useCallback(async () => {
        try {
            const res = await api.get('/public-chat/');
            if (Array.isArray(res.data)) {
                setMessages(prev => {
                    if (prev.length === 0 && res.data.length === 0) return prev;
                    if (
                        prev.length === res.data.length &&
                        prev.length > 0 &&
                        prev[prev.length - 1].id === res.data[res.data.length - 1].id
                    ) {
                        return prev;
                    }
                    return res.data;
                });

                if (!hasInitialScrollRef.current) {
                    hasInitialScrollRef.current = true;
                    setTimeout(() => scrollToBottom(false), 50);
                } else if (isNearBottomRef.current) {
                    setTimeout(() => scrollToBottom(true), 50);
                }
            }
        } catch (err) {
            console.error(err);
        }
    }, [scrollToBottom]);

    useEffect(() => {
        let isUnmounting = false;
        let reconnectTimer = null;

        fetchHistory();

        const connectWS = () => {
            const token = localStorage.getItem('token');
            const wsUrl = getWsUrl(token);
            if (!wsUrl || isUnmounting) return;

            const ws = new WebSocket(wsUrl);
            wsRef.current = ws;

            ws.onopen = () => setStatus('connected');
            ws.onclose = () => {
                setStatus('disconnected');
                if (!isUnmounting) {
                    reconnectTimer = setTimeout(connectWS, 3000);
                }
            };
            ws.onmessage = (e) => {
                try {
                    const data = JSON.parse(e.data);
                    if (data.type === 'public_message') {
                        const msg = data.message;
                        setMessages(prev => {
                            if (prev.some(m => m.id === msg.id)) return prev;
                            return [...prev, msg];
                        });
                        if (isNearBottomRef.current) {
                            setTimeout(() => scrollToBottom(true), 40);
                        }
                    }
                } catch (err) { }
            };
        };

        connectWS();

        // Fallback polling for multi-worker setups without Redis
        const intervalId = setInterval(() => {
            fetchHistory();
        }, 4000);

        return () => {
            isUnmounting = true;
            if (reconnectTimer) clearTimeout(reconnectTimer);
            if (wsRef.current) wsRef.current.close();
            clearInterval(intervalId);
        };
    }, [fetchHistory, scrollToBottom]);

    const handleSend = async () => {
        const text = input.trim();
        if (!text) return;

        const currentReply = replyTo;
        const tempId = Date.now() + Math.floor(Math.random() * 1000);
        const tempMsg = {
            id: tempId,
            content: text,
            sender: userId,
            sender_name: 'Me',
            timestamp: new Date().toISOString(),
            reply_to: currentReply ? {
                id: currentReply.id,
                sender_name: currentReply.sender_name,
                content: currentReply.content
            } : null
        };

        const payload = {
            content: text,
            parent_message: currentReply && currentReply.id < 1000000000000 ? currentReply.id : null
        };

        try {
            setInput('');
            setReplyTo(null);
            setMessages(prev => [...prev, tempMsg]);
            setTimeout(() => scrollToBottom(true), 40);

            const res = await api.post('/public-chat/', payload);

            setMessages(prev => {
                if (prev.some(m => m.id === res.data.id)) {
                    return prev.filter(m => m.id !== tempId);
                }
                return prev.map(m => m.id === tempId ? res.data : m);
            });
        } catch (err) {
            setMessages(prev => prev.filter(m => m.id !== tempId));
            if (err.response?.data?.error) {
                toast.warning(err.response.data.error);
            } else {
                toast.error('Failed to send');
            }
            setInput(text);
        }
    };

    const handleSwipeReply = useCallback((msg) => {
        setReplyTo(msg);
        if (navigator.vibrate) navigator.vibrate(50);
    }, []);

    return (
        <div className="flex flex-col h-full bg-[#eaeff5] relative overflow-hidden">
            <div className="max-w-4xl mx-auto w-full h-full flex flex-col bg-white md:border-x md:border-slate-200/80 md:shadow-xs overflow-hidden">
                {/* Header */}
                <header className="shrink-0 px-6 py-4 bg-white/80 backdrop-blur-xl border-b border-slate-200 z-20 flex items-center justify-between shadow-sm">
                    <div>
                        <h1 className="text-xl font-black text-slate-800 flex items-center gap-2">
                            <Users className="text-brand-primary" size={24} />
                            Public Lounge
                        </h1>
                        <p className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                            <span className={`w-2 h-2 rounded-full ${status === 'connected' ? 'bg-green-500' : 'bg-orange-400'}`}></span>
                            {status === 'connected' ? 'Live Community Chat' : 'Connecting...'}
                        </p>
                    </div>
                    <button
                        onClick={() => toast.info("Welcome to the Public Lounge! No photos, links, or phone numbers allowed. Keep it safe & fun!", { icon: <Info size={18} /> })}
                        className="p-2 bg-slate-100 rounded-full text-slate-500 hover:bg-slate-200"
                    >
                        <Info size={20} />
                    </button>
                </header>

                {/* Chat Area */}
                <div
                    ref={scrollContainerRef}
                    onScroll={handleScroll}
                    className="flex-1 overflow-y-auto p-4 space-y-4 pb-6"
                >
                    <div className="text-center py-6">
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-widest bg-slate-100/50 inline-block px-3 py-1 rounded-full">
                            Welcome to the Public Lounge
                        </p>
                        <p className="text-xs text-slate-400 mt-2 max-w-xs mx-auto">
                            This is a global group. Messages are visible to everyone. No images or links allowed. Swipe right to reply.
                        </p>
                    </div>

                    {messages.map((msg, idx) => (
                        <SwipeableMessage
                            key={msg.id ? `pub_${msg.id}` : `temp_${idx}`}
                            msg={msg}
                            isMe={msg.sender === userId}
                            onReply={handleSwipeReply}
                        />
                    ))}
                    <div ref={scrollRef} />
                </div>

                {/* Input Area */}
                <div className="shrink-0 bg-white border-t border-slate-200 z-30">
                    {/* Reply Preview */}
                    <AnimatePresence>
                        {replyTo && (
                            <motion.div
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 20 }}
                                className="px-4 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between"
                            >
                                <div className="flex items-center gap-3 overflow-hidden">
                                    <Reply size={20} className="text-brand-primary shrink-0" />
                                    <div className="border-l-2 border-brand-primary pl-3">
                                        <p className="text-xs font-bold text-brand-primary">
                                            Replying to {replyTo.sender_name || 'User'}
                                        </p>
                                        <p className="text-xs text-slate-500 truncate max-w-[200px]">
                                            {replyTo.content}
                                        </p>
                                    </div>
                                </div>
                                <button onClick={() => setReplyTo(null)} className="p-1 hover:bg-slate-200 rounded-full">
                                    <X size={16} className="text-slate-500" />
                                </button>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    <div className="p-3 pb-safe">
                        <div className="flex items-center gap-2 bg-slate-100 rounded-[2rem] px-2 py-2 pr-2 border border-transparent focus-within:border-brand-primary/30 focus-within:bg-white focus-within:shadow-md transition-all">
                            <input
                                className="flex-1 bg-transparent border-none outline-none px-4 text-slate-800 placeholder:text-slate-400 font-medium h-[44px]"
                                placeholder="Type a message..."
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                            />
                            <button
                                onClick={handleSend}
                                disabled={!input.trim()}
                                className={`w-11 h-11 flex items-center justify-center rounded-full transition-all transform active:scale-95 ${input.trim()
                                    ? 'bg-gradient-to-r from-brand-primary to-brand-secondary text-white shadow-lg shadow-brand-primary/20'
                                    : 'bg-slate-200 text-slate-400'
                                    }`}
                            >
                                <Send size={20} className={input.trim() ? 'ml-0.5' : ''} />
                            </button>
                        </div>
                    </div>
                    <div className="text-center pb-2 bg-white">
                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wide">
                            Text only • Swipe to reply
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

const SwipeableMessage = React.memo(({ msg, isMe, onReply }) => {
    const x = useMotionValue(0);
    const opacity = useTransform(x, [0, 50], [0, 1]);

    return (
        <div className={`relative flex w-full ${isMe ? 'justify-end' : 'justify-start'}`}>
            {/* Reply Icon Background Layer */}
            <motion.div
                style={{ opacity, x: 20 }}
                className="absolute left-0 top-1/2 -translate-y-1/2 z-0 text-slate-400"
            >
                <Reply size={20} />
            </motion.div>

            <motion.div
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                onDragEnd={(e, info) => {
                    if (info.offset.x > 50) {
                        onReply(msg);
                    }
                }}
                style={{ x }}
                className={`flex flex-col max-w-[85%] z-10 relative cursor-grab active:cursor-grabbing ${isMe ? 'items-end' : 'items-start'}`}
            >
                {!isMe && (
                    <span className="text-[10px] font-bold text-slate-500 ml-1 mb-0.5">
                        {msg.sender_name || 'User'}
                    </span>
                )}

                <div
                    className={`px-4 py-2.5 rounded-2xl text-[15px] leading-relaxed shadow-sm break-words relative w-full
                    ${isMe
                            ? 'bg-gradient-to-tr from-rose-500 to-pink-600 text-white rounded-br-none'
                            : 'bg-white text-slate-800 border border-slate-100 rounded-bl-none'
                        }`}
                >
                    {msg.reply_to && (
                        <div className={`mb-2 text-xs border-l-2 pl-2 rounded py-1 ${isMe ? 'border-white/50 bg-white/10' : 'border-brand-primary/50 bg-slate-50'}`}>
                            <span className={`font-bold block ${isMe ? 'text-white/90' : 'text-brand-primary'}`}>
                                {msg.reply_to.sender_name}
                            </span>
                            <span className={`block truncate ${isMe ? 'text-white/70' : 'text-slate-500'}`}>
                                {msg.reply_to.content}
                            </span>
                        </div>
                    )}

                    {msg.content}
                </div>
                <span className="text-[9px] font-bold text-slate-400 mt-1 mx-1 opacity-70">
                    {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
            </motion.div>
        </div>
    );
});

export default PublicChat;
