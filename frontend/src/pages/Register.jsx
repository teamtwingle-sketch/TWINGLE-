
import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/client';
import { toast } from 'react-toastify';
import { GoogleLogin } from '@react-oauth/google';
import { Sparkles, Eye, EyeOff } from 'lucide-react';

const Register = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;
        if (password !== confirmPassword) {
            return toast.error("Passwords don't match");
        }
        setSubmitting(true);
        try {
            const cleanEmail = email.trim();
            // 1. Register
            await api.post('/auth/register/', { email: cleanEmail, password });

            // 2. Auto Login
            const loginRes = await api.post('/auth/login/', { email: cleanEmail, password });
            localStorage.setItem('token', loginRes.data.access);
            localStorage.setItem('refresh', loginRes.data.refresh);
            localStorage.setItem('user_id', loginRes.data.user_id);
            localStorage.setItem('is_staff', String(Boolean(loginRes.data.is_staff)));
            localStorage.setItem('profile_complete', 'false');

            toast.success('Welcome to Twingle! Complete your profile setup first.');
            window.location.href = '/profile-setup';
        } catch (err) {
            console.error(err);
            const data = err.response?.data;
            const msg = data
                ? Object.values(data).flat().join(', ')
                : 'Registration failed';
            toast.error(msg || 'Registration failed');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-[100dvh] flex flex-col justify-center items-center gradient-bg p-4 overflow-y-auto">
            <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-2xl w-full max-w-md">
                <div className="flex flex-col items-center mb-8">
                    <div className="w-16 h-16 bg-brand-secondary/10 flex items-center justify-center rounded-2xl mb-4">
                        <Sparkles className="text-brand-secondary w-10 h-10" />
                    </div>
                    <h1 className="text-3xl font-bold text-slate-900 leading-tight">Join Twingle</h1>
                    <p className="text-slate-500 mt-2 text-center">The journey to your special someone starts here</p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                        <label htmlFor="register-email" className="block text-sm font-medium text-slate-700 mb-1">Email</label>
                        <input
                            id="register-email"
                            type="email"
                            autoComplete="email"
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-primary focus:border-transparent transition-all outline-none"
                            placeholder="your@email.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>
                    <div>
                        <label htmlFor="register-password" className="block text-sm font-medium text-slate-700 mb-1">Create Password</label>
                        <div className="relative">
                            <input
                                id="register-password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="new-password"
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
                    <div>
                        <label htmlFor="register-confirm-password" className="block text-sm font-medium text-slate-700 mb-1">Confirm Password</label>
                        <div className="relative">
                            <input
                                id="register-confirm-password"
                                type={showConfirmPassword ? 'text' : 'password'}
                                autoComplete="new-password"
                                className="w-full px-4 py-3 pr-11 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-primary focus:border-transparent transition-all outline-none"
                                placeholder="••••••••"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                required
                            />
                            <button
                                type="button"
                                onClick={() => setShowConfirmPassword(v => !v)}
                                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 transition-colors"
                            >
                                {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </div>

                    <div className="flex items-start gap-2 py-2">
                        <input id="register-terms" type="checkbox" className="mt-1 accent-brand-primary cursor-pointer" required />
                        <label htmlFor="register-terms" className="text-[11px] leading-snug text-slate-500 cursor-pointer">
                            By creating an account, you agree to our <Link to="/terms" className="underline hover:text-brand-primary">Terms</Link>, <Link to="/privacy" className="underline hover:text-brand-primary">Privacy Policy</Link> and <Link to="/guidelines" className="underline hover:text-brand-primary">Community Guidelines</Link>. Must be 18+ to use.
                        </label>
                    </div>

                    <button
                        type="submit"
                        disabled={submitting}
                        className="w-full gradient-bg text-white font-bold py-4 rounded-xl shadow-lg hover:shadow-xl transition-all transform active:scale-[0.98] disabled:opacity-60"
                    >
                        {submitting ? 'Creating Account...' : 'Create Account'}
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
                                    toast.success(isComplete ? 'Welcome back!' : 'Welcome to Twingle! Complete your profile setup first.');
                                    window.location.href = isComplete ? '/' : '/profile-setup';
                                } catch (err) {
                                    console.error(err);
                                    toast.error(err.response?.data?.error || err.response?.data?.detail || 'Google Sign-Up Failed');
                                }
                            }}
                            onError={() => toast.error('Sign-Up Failed')}
                            useOneTap
                            theme="filled_blue"
                            shape="pill"
                            size="large"
                            width="280"
                            text="signup_with"
                        />
                    </div>
                </div>

                <p className="mt-8 text-center text-slate-600">
                    Already have an account?{' '}
                    <Link to="/login" className="text-brand-primary font-bold hover:underline">
                        Login
                    </Link>
                </p>
            </div>
        </div>
    );
};

export default Register;
