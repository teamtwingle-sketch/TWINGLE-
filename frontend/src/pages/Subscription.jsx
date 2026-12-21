import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { toast } from 'react-toastify';
import { Check, Upload, QrCode as QrIcon, Gift, Sparkles, Download } from 'lucide-react';
import QRCode from 'react-qr-code';

const Subscription = () => {
    const [plans, setPlans] = useState([]);
    const [loadingPlans, setLoadingPlans] = useState(true);
    const [selectedPlan, setSelectedPlan] = useState(null);
    const [screenshot, setScreenshot] = useState(null);
    const [status, setStatus] = useState(null);
    const [submitting, setSubmitting] = useState(false);

    // Coupon / Redeem Code State
    const [couponCode, setCouponCode] = useState('');
    const [applyingCoupon, setApplyingCoupon] = useState(false);
    const [couponSuccess, setCouponSuccess] = useState(null);

    useEffect(() => {
        fetchPlans();
        fetchStatus();
    }, []);

    const fetchStatus = async () => {
        try {
            const res = await api.get('/payments/status/');
            setStatus(res.data);
        } catch (e) { }
    };

    const fetchPlans = async () => {
        setLoadingPlans(true);
        try {
            const res = await api.get('/plans/');
            const list = Array.isArray(res.data) ? res.data : [];
            setPlans(list);
            if (list.length > 0) setSelectedPlan(list[0].id);
        } catch (err) {
            toast.error('Failed to load plans');
        } finally {
            setLoadingPlans(false);
        }
    };

    const handleApplyCoupon = async () => {
        const cleanCode = couponCode.trim();
        if (!cleanCode) {
            return toast.error('Please enter a coupon / redeem code');
        }

        setApplyingCoupon(true);
        try {
            const res = await api.post('/payments/redeem-coupon/', { code: cleanCode });
            toast.success(res.data.message || '🎉 90-Day Platinum Premium unlocked!');
            setCouponSuccess(res.data);
            setCouponCode('');
            await fetchStatus();
        } catch (err) {
            const errorMsg = err.response?.data?.error || err.response?.data?.detail || 'Failed to redeem coupon code';
            toast.error(errorMsg);
        } finally {
            setApplyingCoupon(false);
        }
    };

    const handleSubmit = async () => {
        if (submitting) return;
        if (!selectedPlan) return toast.error('Please select a plan');
        if (!screenshot) return toast.error('Please upload payment screenshot');

        const formData = new FormData();
        formData.append('screenshot', screenshot);
        formData.append('plan', selectedPlan);

        setSubmitting(true);
        try {
            await api.post('/payments/submit/', formData);
            toast.success('Payment submitted for verification!');
            setScreenshot(null);
            fetchStatus();
        } catch (err) {
            const data = err.response?.data;
            const errMsg = Array.isArray(data)
                ? data.join(', ')
                : (data?.detail || data?.error || (data ? Object.values(data).flat().join(', ') : null));
            toast.error(errMsg || 'Failed to submit payment');
        } finally {
            setSubmitting(false);
        }
    };

    const downloadQR = (planOverrideId = null) => {
        const svg = document.getElementById('qr-code-svg');
        if (!svg) return;

        try {
            const scale = 2;
            const svgData = new XMLSerializer().serializeToString(svg);
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            const img = new Image();

            const targetId = planOverrideId ?? selectedPlan;
            const plan = plans.find(p => p.id === targetId);

            img.onload = () => {
                const padding = 20 * scale;
                const headerHeight = 40 * scale;

                canvas.width = (img.width * scale) + (padding * 2);
                canvas.height = (img.height * scale) + (padding * 2) + headerHeight;

                ctx.fillStyle = 'white';
                ctx.fillRect(0, 0, canvas.width, canvas.height);

                if (plan) {
                    ctx.font = `bold ${16 * scale}px sans-serif`;
                    ctx.fillStyle = 'black';
                    ctx.textAlign = 'center';
                    ctx.fillText(`Twingle ${plan.name} Plan`, canvas.width / 2, 30 * scale);
                }

                ctx.drawImage(img, padding, headerHeight + padding, img.width * scale, img.height * scale);

                const jpgUrl = canvas.toDataURL('image/jpeg', 1.0);

                const link = document.createElement('a');
                link.href = jpgUrl;
                link.download = `twingle-${(plan?.name || 'plan').toLowerCase()}-qr.jpg`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                toast.info('QR Code downloaded!');
            };

            img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgData);
        } catch (e) {
            console.error('Download failed', e);
        }
    };

    const renderRedeemSection = () => (
        <div className="bg-white p-4 sm:p-5 rounded-3xl border-2 border-rose-100 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
                <div className="w-10 h-10 shrink-0 rounded-2xl bg-gradient-to-tr from-brand-primary to-rose-500 text-white flex items-center justify-center shadow-md shadow-rose-200">
                    <Gift size={20} />
                </div>
                <div>
                    <h3 className="font-black text-slate-900 text-base font-outfit">Have a Redeem Code?</h3>
                    <p className="text-xs text-slate-500 font-medium">Apply a 12-digit code to unlock the 90-Day Platinum Plan instantly.</p>
                </div>
            </div>

            {couponSuccess ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3 text-emerald-800 text-sm font-bold animate-fade-in-up">
                    <Sparkles className="w-5 h-5 text-emerald-600 shrink-0" />
                    <div>
                        <p>{couponSuccess.message || 'Coupon Applied Successfully!'}</p>
                        <p className="text-xs font-normal text-emerald-700 mt-0.5">
                            Platinum Plan unlocked for 90 days.
                        </p>
                    </div>
                </div>
            ) : (
                <div className="flex flex-col gap-2.5 pt-1">
                    <input
                        type="text"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value.replace(/\s+/g, ''))}
                        aria-label="Redeem code"
                        placeholder="12-digit redeem code"
                        maxLength={24}
                        className="w-full min-w-0 px-4 py-3.5 bg-white border border-slate-200 rounded-2xl text-sm font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-brand-primary/40 focus:border-brand-primary text-slate-900 shadow-xs"
                    />
                    <button
                        onClick={handleApplyCoupon}
                        disabled={applyingCoupon || !couponCode.trim()}
                        className="px-6 py-3.5 bg-brand-primary text-white font-black text-sm rounded-2xl hover:opacity-95 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-rose-200 shrink-0"
                    >
                        {applyingCoupon ? 'Applying...' : 'Apply Coupon'}
                    </button>
                </div>
            )}
        </div>
    );

    const getOfferMeta = (plan) => {
        if (!plan) return { currentPrice: 0, originalPrice: 0, hasOffer: false, offerLabel: 'Limited Offer', discountPercent: 0 };
        const currentPrice = Math.round(Number(plan.price) || 0);
        const originalPrice = plan.original_price != null ? Math.round(Number(plan.original_price) || 0) : 0;
        const hasOffer = originalPrice > currentPrice && currentPrice > 0;
        const offerLabel = (plan.offer_label || '').trim() || 'Limited Offer';
        const discountPercent = hasOffer ? Math.round(((originalPrice - currentPrice) / originalPrice) * 100) : 0;
        return { currentPrice, originalPrice, hasOffer, offerLabel, discountPercent };
    };

    const hasPlatinumPlan = plans.some(p => p.duration_days === 90 || (p.name || '').toLowerCase().includes('platinum'));
    const selectedPlanObj = plans.find(p => p.id === selectedPlan);
    const selectedMeta = getOfferMeta(selectedPlanObj);
    const upiAmount = selectedMeta.currentPrice;
    const upiQrValue = selectedPlanObj
        ? `upi://pay?pa=BHARATPE.8000846077@fbpe&pn=${encodeURIComponent(`TWINGLE ${selectedPlanObj.name.toUpperCase()} PLAN`)}&am=${upiAmount}&cu=INR`
        : '';

    return (
        <div className="p-4 sm:p-7 pb-12 space-y-6 max-w-5xl mx-auto w-full">
            <div>
                <h1 className="app-title mb-2">Get Premium</h1>
                {status?.is_premium ? (
                    <div className="bg-green-100 p-4 rounded-xl text-green-800 mt-2 border border-green-200">
                        <h3 className="font-bold flex items-center gap-2">
                            <Sparkles size={18} className="text-green-700" aria-hidden="true" /> Active Subscription
                        </h3>
                        <p className="text-sm mt-1">
                            {status.expiry
                                ? `Expires in ${status.days_left} days (${new Date(status.expiry).toLocaleDateString()})`
                                : 'Active Premium Access'}
                        </p>
                    </div>
                ) : status?.payment_status === 'pending' ? (
                    <div className="bg-yellow-50 p-6 rounded-2xl text-yellow-800 mt-4 border-2 border-yellow-200 shadow-sm animate-pulse">
                        <h3 className="font-bold flex items-center gap-2 text-lg">Verification Pending...</h3>
                        <p className="text-sm mt-1">We are reviewing your payment for <span className="font-bold">{status.plan_name || 'Premium'}</span>.</p>
                        <p className="text-xs mt-2 opacity-75">This usually takes 10-30 minutes.</p>
                    </div>
                ) : (
                    <p className="text-slate-500">Choose a plan, pay via UPI, and upload your receipt for verification.</p>
                )}
            </div>

            <div className="grid md:grid-cols-2 gap-6">
                <fieldset className="space-y-4 border-0 min-w-0 p-0 m-0">
                    <legend className="sr-only">Choose a subscription plan</legend>
                    {!loadingPlans && plans.length === 0 && (
                        <p role="status">Plans are unavailable. <button type="button" className="underline" onClick={fetchPlans}>Try again</button></p>
                    )}
                    {plans.map(plan => {
                        const isPlatinum = plan.duration_days === 90 || (plan.name || '').toLowerCase().includes('platinum');
                        const { currentPrice, originalPrice, hasOffer, offerLabel, discountPercent } = getOfferMeta(plan);
                        const isSelected = selectedPlan === plan.id;
                        return (
                            <div key={plan.id} className="space-y-4">
                                <label
                                    htmlFor={`plan-radio-${plan.id}`}
                                    className={`block p-5 rounded-3xl border-2 transition-colors cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-primary has-[:focus-visible]:ring-offset-2 ${isSelected ? 'border-brand-primary bg-rose-50 shadow-sm' : 'border-slate-100 bg-white hover:border-slate-200'
                                        }`}
                                >
                                    <input
                                        id={`plan-radio-${plan.id}`}
                                        type="radio"
                                        name="subscription_plan"
                                        value={plan.id}
                                        checked={isSelected}
                                        onChange={() => setSelectedPlan(plan.id)}
                                        className="sr-only"
                                    />
                                    {hasOffer && (
                                        <div className="mb-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white text-[11px] font-black uppercase tracking-wider shadow-sm">
                                            <span
                                                className="relative inline-flex items-center justify-center w-4 h-4 shrink-0 fire-burn-active"
                                                aria-hidden="true"
                                            >
                                                <span className="fire-aura absolute inset-0 rounded-full bg-yellow-300/60 blur-[3px]" />
                                                <span className="fire-spark absolute -top-0.5 right-0 w-1 h-1 rounded-full bg-yellow-100" />
                                                <svg viewBox="0 0 24 24" className="relative w-4 h-4 overflow-visible" aria-hidden="true">
                                                    <path
                                                        className="fire-outer"
                                                        fill="#ffedd5"
                                                        d="M12.3 2.2c.4 3.1-1.9 4.7-2.6 6.7-.5 1.4.1 2.7 1.1 3.3-.4-1.3.4-2.8 1.9-3.9 2.4 2.1 4.8 4.8 4.8 8.2a5.5 5.5 0 1 1-11 0c0-3.8 2.6-6.9 5.8-14.3z"
                                                    />
                                                    <path
                                                        className="fire-core"
                                                        fill="#fde047"
                                                        d="M12.2 10.6c1.5 1.4 2.5 3.1 2.5 5a2.7 2.7 0 1 1-5.4 0c0-1.6 1-3.1 2.9-5z"
                                                    />
                                                </svg>
                                            </span>
                                            <span>{offerLabel}</span>
                                            {discountPercent > 0 && (
                                                <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-white/25 text-[10px]">
                                                    {discountPercent}% OFF
                                                </span>
                                            )}
                                        </div>
                                    )}
                                    <div className="flex justify-between items-start gap-3 mb-4">
                                        <div className="flex items-start gap-3">
                                            <span
                                                aria-hidden="true"
                                                className={`mt-1 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${isSelected ? 'border-brand-primary bg-brand-primary text-white' : 'border-slate-300 bg-white'}`}
                                            >
                                                {isSelected && <Check size={12} strokeWidth={3} />}
                                            </span>
                                            <div>
                                                <h3 className="font-bold text-lg text-slate-900">{plan.name}</h3>
                                                <p className="text-sm text-slate-500">{plan.duration_days} Days</p>
                                            </div>
                                        </div>
                                        {hasOffer ? (
                                            <div className="relative text-right shrink-0">
                                                <span
                                                    aria-hidden="true"
                                                    className="offer-price-glow pointer-events-none absolute -inset-1 rounded-2xl bg-gradient-to-tr from-rose-300/50 via-amber-200/40 to-transparent blur-sm"
                                                />
                                                <div className="relative flex items-center justify-end gap-1.5">
                                                    <span className="sr-only">Regular price ₹{originalPrice}, limited offer now </span>
                                                    <del className="text-sm font-bold text-slate-400">₹{originalPrice}</del>
                                                    <span className="offer-now-animate inline-block text-[10px] font-black uppercase tracking-wide text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full shadow-2xs">
                                                        Now
                                                    </span>
                                                </div>
                                                <div className="relative offer-price-animate inline-block text-3xl font-black text-brand-primary leading-tight">
                                                    ₹{currentPrice}
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="text-2xl font-black text-brand-primary shrink-0">₹{currentPrice}</div>
                                        )}
                                    </div>
                                    <ul className="space-y-2">
                                        {(plan.description || '').split(',').map(f => (
                                            <li key={f} className="text-sm text-slate-700 flex items-center gap-2">
                                                <div className="w-4 h-4 rounded-full bg-green-100 flex items-center justify-center shrink-0">
                                                    <Check size={10} className="text-green-600" aria-hidden="true" />
                                                </div>
                                                {f.trim()}
                                            </li>
                                        ))}
                                    </ul>
                                </label>

                                {isPlatinum && renderRedeemSection()}
                            </div>
                        );
                    })}

                    {!hasPlatinumPlan && renderRedeemSection()}
                </fieldset>

                {loadingPlans ? <p role="status">Loading plans…</p> : selectedPlanObj && (
                    <div className="space-y-5 min-w-0">
                        {/* UPI Payment Section */}
                        <div className="p-6 bg-slate-900 rounded-3xl text-white space-y-4">
                            <h4 className="font-bold flex items-center gap-2">
                                <QrIcon size={20} aria-hidden="true" />
                                Pay for {selectedPlanObj.name} via UPI
                            </h4>
                            <div className="bg-white p-4 rounded-2xl w-40 mx-auto aspect-square flex items-center justify-center">
                                <QRCode
                                    id="qr-code-svg"
                                    value={upiQrValue}
                                    size={128}
                                    style={{ height: 'auto', maxWidth: '100%', width: '100%' }}
                                    viewBox="0 0 256 256"
                                />
                            </div>
                            <div className="text-center space-y-1">
                                <p className="text-xs text-slate-300 font-semibold">
                                    Scan QR and pay ₹{upiAmount}
                                </p>
                                {selectedMeta.hasOffer && (
                                    <p className="text-[11px] font-bold text-amber-300">
                                        {selectedMeta.offerLabel}: Now ₹{upiAmount} <del className="text-slate-400 font-normal ml-1">₹{selectedMeta.originalPrice}</del>
                                    </p>
                                )}
                            </div>
                            <div className="flex justify-center">
                                <button
                                    type="button"
                                    onClick={() => downloadQR(selectedPlan)}
                                    disabled={!selectedPlanObj}
                                    className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors disabled:opacity-40"
                                >
                                    <Download size={14} aria-hidden="true" /> Save QR Code
                                </button>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <label htmlFor="receipt" className="block text-sm font-bold text-slate-700 mb-2">Upload payment screenshot</label>
                                <div className="relative h-32 w-full border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center text-slate-400 bg-white">
                                    <input
                                        id="receipt"
                                        type="file"
                                        accept="image/*"
                                        className="absolute inset-0 opacity-0 cursor-pointer"
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            e.target.value = '';
                                            if (file) setScreenshot(file);
                                        }}
                                    />
                                    {screenshot ? (
                                        <span className="text-sm px-3 max-w-full truncate font-bold text-brand-primary">{screenshot.name}</span>
                                    ) : (
                                        <>
                                            <Upload size={24} />
                                            <span className="text-xs mt-2 font-bold uppercase">Choose Proof</span>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>

                        <button
                            onClick={handleSubmit}
                            disabled={submitting}
                            className="w-full bg-brand-primary text-white font-bold py-4 rounded-full shadow-sm active:scale-95 transition-all disabled:opacity-60"
                        >
                            {submitting ? 'Submitting...' : 'Submit Proof'}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Subscription;
