
import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/client';
import { toast } from 'react-toastify';
import { GoogleLogin } from '@react-oauth/google';
import { Heart, Sparkles, Eye, EyeOff } from 'lucide-react';

const Login = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;
        setSubmitting(true);
        try {
            const res = await api.post('/auth/login/', { email: email.trim(), password });
            const isComplete = Boolean(res.data.is_profile_complete);
            localStorage.setItem('token', res.data.access);
            localStorage.setItem('refresh', res.data.refresh);
            localStorage.setItem('user_id', res.data.user_id);
            localStorage.setItem('is_staff', String(Boolean(res.data.is_staff)));
            localStorage.setItem('profile_complete', String(isComplete));
            toast.success(isComplete ? 'Welcome back!' : 'Please finish your profile setup first!');
            window.location.href = isComplete ? '/' : '/profile-setup';
        } catch (err) {
            const msg = err.response?.data?.detail || err.response?.data?.error || 'Invalid credentials';
            toast.error(Array.isArray(msg) ? msg.join(', ') : msg);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-[100dvh] flex flex-col justify-center items-center gradient-bg p-4 overflow-y-auto">
            <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-2xl w-full max-w-md">
                <div className="flex flex-col items-center mb-8">
                    <div className="w-16 h-16 bg-brand-primary/10 flex items-center justify-center rounded-2xl mb-4">
                        <Sparkles className="text-brand-primary w-10 h-10 fill-brand-primary" />
                    </div>
                    <h1 className="text-3xl font-bold text-slate-900">Twingle</h1>
                    <p className="text-slate-500 mt-2">Dating for the Malayali Heart</p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div>
                        <label htmlFor="login-email" className="block text-sm font-medium text-slate-700 mb-1">Email</label>
                        <input
                            id="login-email"
                            type="email"
                            autoComplete="email"
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-primary focus:border-transparent transition-all outline-none"
                            placeholder="kuttan@example.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>
                    <div>
                        <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 mb-1">Password</label>
                        <div className="relative">
                            <input
                                id="login-password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="current-password"
                                className="w-full px-4 py-3 pr-11 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-primary focus:border-transparent transition-all outline-none"
                                placeholder="••••••••"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(v => !v)}
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 transition-colors"
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={submitting}
                        className="w-full gradient-bg text-white font-bold py-4 rounded-xl shadow-lg hover:shadow-xl transition-all transform active:scale-[0.98] disabled:opacity-60"
                    >
                        {submitting ? 'Signing In...' : 'Sign In'}
                    </button>
                </form>

                <div className="mt-6">
                    <div className="relative">
                        <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-200"></div></div>
                        <div className="relative flex justify-center text-sm"><span className="px-2 bg-white text-slate-500">Or continue with</span></div>
                    </div>

                    <div className="mt-6 flex justify-center w-full overflow-hidden">
                        <GoogleLogin
                            onSuccess={async (credentialResponse) => {
                                try {
                                    const res = await api.post('/auth/google/', { token: credentialResponse.credential });
                                    const isComplete = Boolean(res.data.is_profile_complete);
                                    localStorage.setItem('token', res.data.access);
                                    localStorage.setItem('refresh', res.data.refresh);
                                    localStorage.setItem('user_id', res.data.user_id);
                                    localStorage.setItem('is_staff', String(Boolean(res.data.is_staff)));
                                    localStorage.setItem('profile_complete', String(isComplete));
                                    toast.success(isComplete ? 'Welcome!' : 'Welcome to Twingle! Complete your profile setup first.');
                                    window.location.href = isComplete ? '/' : '/profile-setup';
                                } catch (err) {
                                    console.error(err);
                                    toast.error(err.response?.data?.error || err.response?.data?.detail || 'Google Login Failed');
                                }
                            }}
                            onError={() => toast.error('Login Failed')}
                            useOneTap
                            theme="filled_blue"
                            shape="pill"
                            size="large"
                            width="280"
                        />
                    </div>
                </div>

                <p className="mt-8 text-center text-slate-600">
                    New here?{' '}
                    <Link to="/register" className="text-brand-primary font-bold hover:underline">
                        Create Account
                    </Link>
                </p>
            </div>
        </div>
    );
};

export default Login;
