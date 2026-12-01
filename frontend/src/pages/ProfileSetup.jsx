import React, { useState, useEffect, useRef } from 'react';
import api, { getMediaUrl } from '../api/client';
import { toast } from 'react-toastify';
import { Camera, Save, LogOut, ChevronDown, X, Check, Clock, UploadCloud, Instagram, ExternalLink, Lock, Sparkles, Trash2, AlertTriangle } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

const compressImage = (file, maxWidth = 1000, maxHeight = 1000, quality = 0.85) => {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (event) => {
            const img = new Image();
            img.src = event.target.result;
            img.onload = () => {
                let width = img.width;
                let height = img.height;

                if (width > height) {
                    if (width > maxWidth) {
                        height = Math.round((height * maxWidth) / width);
                        width = maxWidth;
                    }
                } else {
                    if (height > maxHeight) {
                        width = Math.round((width * maxHeight) / height);
                        height = maxHeight;
                    }
                }

                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);

                canvas.toBlob(
                    (blob) => {
                        if (blob && blob.size > 0) {
                            const baseName = (file.name || 'photo').replace(/\.[^/.]+$/, '') || 'photo';
                            resolve(new File([blob], `${baseName}.jpg`, {
                                type: 'image/jpeg',
                                lastModified: Date.now()
                            }));
                        } else {
                            resolve(file);
                        }
                    },
                    'image/jpeg',
                    quality
                );
            };
            img.onerror = () => resolve(file);
        };
        reader.onerror = () => resolve(file);
    });
};

const ProfileSetup = () => {
    const navigate = useNavigate();
    const [profile, setProfile] = useState({
        first_name: '',
        dob: '',
        gender: '',
        interested_in: '',
        district: 'ernakulam',
        bio: '',
        relationship_intents: [],
        interest_ids: [],
        height_cm: '',
        instagram_handle: '',
        photos: [],
        is_profile_complete: false,
        missing_profile_fields: [],
        verification_attempts: 0 // New field to track attempts
    });
    const [availableInterests, setAvailableInterests] = useState([]);
    const [loading, setLoading] = useState(true);
    const startedOnboardingRef = useRef(false);
    const isMountedRef = useRef(true);

    // Camera Logic
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const streamRef = useRef(null);
    const [isCameraOpen, setIsCameraOpen] = useState(false);
    const [capturedImage, setCapturedImage] = useState(null);
    const [capturedPreviewUrl, setCapturedPreviewUrl] = useState(null);
    const [saving, setSaving] = useState(false);
    const [brokenPhotos, setBrokenPhotos] = useState({});

    useEffect(() => {
        if (!capturedImage) {
            setCapturedPreviewUrl(null);
            return;
        }
        const url = URL.createObjectURL(capturedImage);
        setCapturedPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [capturedImage]);

    const startCamera = async () => {
        try {
            setIsCameraOpen(true);
            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
            if (!isMountedRef.current) {
                stream.getTracks().forEach(track => track.stop());
                return;
            }
            streamRef.current = stream;

            // Small delay to ensure ref is attached
            setTimeout(() => {
                if (isMountedRef.current && videoRef.current) {
                    videoRef.current.srcObject = stream;
                }
            }, 100);
        } catch (err) {
            toast.error("Camera access denied or not available");
            setIsCameraOpen(false);
        }
    };

    const stopCamera = () => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
        setIsCameraOpen(false);
    };

    const capturePhoto = () => {
        if (videoRef.current && canvasRef.current) {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            if (!video.videoWidth || !video.videoHeight) {
                toast.info("Camera is initializing, please wait a moment.");
                return;
            }
            const context = canvas.getContext('2d');

            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            context.save();
            context.translate(canvas.width, 0);
            context.scale(-1, 1);
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            context.restore();

            canvas.toBlob(blob => {
                if (!blob) {
                    toast.error("Could not capture selfie, please try again.");
                    return;
                }
                setCapturedImage(blob);
                stopCamera();
            }, 'image/jpeg', 0.85);
        }
    };

    const retakePhoto = () => {
        setCapturedImage(null);
        startCamera();
    };

    const submitVerification = async () => {
        if (!capturedImage) return;

        // Check Monthly Limit (3 attempts)
        const localAttempts = JSON.parse(localStorage.getItem('verification_attempts') || '{"count": 0}');
        // Use backend count if available, otherwise fallback to local
        const currentCount = profile.verification_attempts || localAttempts.count;

        if (currentCount >= 3) {
            toast.error("Monthly verification limit reached (3 attempts). Please try again next month.");
            setCapturedImage(null); // Reset captured image
            setIsCameraOpen(false); // Close camera interface
            return;
        }

        const formData = new FormData();
        formData.append('image', capturedImage, 'verification_live.jpg');

        try {
            const toastId = toast.loading("Uploading verification...");
            await api.post('/verification/request/', formData);
            toast.update(toastId, { render: "Verification requested!", type: "success", isLoading: false, autoClose: 3000 });

            const currentMonth = new Date().toISOString().slice(0, 7);
            const newCount = (localAttempts.count || 0) + 1;
            localStorage.setItem('verification_attempts', JSON.stringify({ month: currentMonth, count: newCount }));

            await fetchProfile({ preserveForm: true });
            setCapturedImage(null);
        } catch (err) {
            toast.dismiss();
            toast.error(err.response?.data?.error || "Failed to upload.");
        }
    };

    const fetchInterests = async () => {
        try {
            const res = await api.get('/interests/');
            if (Array.isArray(res.data)) {
                setAvailableInterests(res.data);
            }
        } catch (err) { }
    };

    useEffect(() => {
        isMountedRef.current = true;
        fetchProfile();
        fetchInterests();

        // Cleanup camera on unmount
        return () => {
            isMountedRef.current = false;
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(track => track.stop());
                streamRef.current = null;
            }
        };
    }, []);

    const fetchProfile = async ({ preserveForm = false } = {}) => {
        try {
            const res = await api.get('/profile/');
            const isComplete = Boolean(res.data?.is_profile_complete);
            if (!isComplete) {
                startedOnboardingRef.current = true;
            }
            localStorage.setItem('profile_complete', String(isComplete));

            if (preserveForm) {
                setProfile(prev => ({
                    ...prev,
                    photos: res.data.photos || [],
                    is_verified: Boolean(res.data.is_verified),
                    verification_status: res.data.verification_status ?? prev.verification_status,
                    verification_image: res.data.verification_image ?? prev.verification_image,
                    is_profile_complete: isComplete,
                    missing_profile_fields: Array.isArray(res.data?.missing_profile_fields) ? res.data.missing_profile_fields : [],
                }));
            } else {
                const existingInterestIds = Array.isArray(res.data?.interests)
                    ? res.data.interests.map(i => i.id)
                    : [];
                setProfile({
                    ...res.data,
                    first_name: res.data.first_name || '',
                    dob: res.data.dob || '',
                    bio: res.data.bio || '',
                    gender: res.data.gender || '',
                    interested_in: res.data.interested_in || '',
                    district: res.data.district || 'ernakulam',
                    height_cm: res.data.height_cm ?? '',
                    relationship_intents: Array.isArray(res.data.relationship_intents) ? res.data.relationship_intents : [],
                    interest_ids: existingInterestIds,
                    instagram_handle: res.data.instagram_handle || '',
                    photos: res.data.photos || [],
                    is_profile_complete: isComplete,
                    missing_profile_fields: Array.isArray(res.data?.missing_profile_fields) ? res.data.missing_profile_fields : [],
                    verification_attempts: res.data.verification_attempts || 0
                });
            }

            // Sync with local storage for extra safety if backend doesn't persist
            const localAttempts = JSON.parse(localStorage.getItem('verification_attempts') || '{}');
            const currentMonth = new Date().toISOString().slice(0, 7); // YYYY-MM
            if (localAttempts.month !== currentMonth) {
                localStorage.setItem('verification_attempts', JSON.stringify({ month: currentMonth, count: 0 }));
            }

            setLoading(false);
            return res.data;
        } catch (err) {
            console.error(err);
            setLoading(false);
            return null;
        }
    };

    const handleSave = async () => {
        if (saving) return;
        const cleanName = (profile.first_name || '').trim();
        if (!cleanName) return toast.error('Display Name is required');
        if (!profile.gender) return toast.error('Please select your gender');
        if (!profile.interested_in) return toast.error('Please select who you are looking for');
        if (!profile.dob) return toast.error('Date of Birth is required');

        // Local-date age check (avoids UTC midnight off-by-one bug)
        const dobParts = String(profile.dob).split('-').map(Number);
        if (dobParts.length !== 3 || dobParts.some(Number.isNaN)) {
            return toast.error('Please enter a valid Date of Birth');
        }
        const [birthYear, birthMonth, birthDay] = dobParts;
        const today = new Date();
        let age = today.getFullYear() - birthYear;
        const currentMonth = today.getMonth() + 1;
        const currentDay = today.getDate();
        if (currentMonth < birthMonth || (currentMonth === birthMonth && currentDay < birthDay)) {
            age--;
        }
        if (age < 18) {
            return toast.error("You must be at least 18 years old to use Twingle.");
        }

        let parsedHeight = null;
        if (profile.height_cm !== '' && profile.height_cm !== null && profile.height_cm !== undefined) {
            parsedHeight = Number(profile.height_cm);
            if (!Number.isInteger(parsedHeight) || parsedHeight < 100 || parsedHeight > 250) {
                return toast.error('Height must be a whole number between 100 and 250 cm');
            }
        }

        if (!profile.relationship_intents || profile.relationship_intents.length === 0) return toast.error('Select at least one relationship goal');

        const cleanInstagram = profile.instagram_handle
            ? profile.instagram_handle
                .trim()
                .replace(/^@+/, '')
                .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
                .replace(/\/+$/, '')
                .trim()
            : '';

        const payload = {
            first_name: cleanName,
            dob: profile.dob,
            gender: profile.gender,
            interested_in: profile.interested_in,
            district: profile.district,
            bio: (profile.bio || '').slice(0, 500),
            instagram_handle: cleanInstagram,
            relationship_intents: profile.relationship_intents,
            height_cm: parsedHeight,
            ...(availableInterests.length > 0 ? { interest_ids: profile.interest_ids || [] } : {}),
        };

        setSaving(true);
        try {
            const res = await api.patch('/profile/', payload);
            const isNowComplete = Boolean(res.data?.is_profile_complete);
            const missingFields = Array.isArray(res.data?.missing_profile_fields) ? res.data.missing_profile_fields : [];
            localStorage.setItem('profile_complete', String(isNowComplete));

            setProfile(prev => ({
                ...prev,
                first_name: res.data?.first_name ?? cleanName,
                instagram_handle: res.data?.instagram_handle ?? cleanInstagram,
                interests: res.data?.interests ?? prev.interests,
                is_profile_complete: isNowComplete,
                missing_profile_fields: missingFields,
            }));

            window.dispatchEvent(new CustomEvent('profile-updated', {
                detail: { is_profile_complete: isNowComplete }
            }));

            if (isNowComplete && startedOnboardingRef.current) {
                startedOnboardingRef.current = false;
                toast.success('Profile setup complete! Welcome to Twingle 🎉');
                setTimeout(() => navigate('/', { replace: true }), 0);
            } else if (!isNowComplete) {
                toast.info('Profile details saved! Upload at least 1 photo above to unlock all features.');
            } else {
                toast.success('Profile updated successfully!');
            }
        } catch (err) {
            console.error("Profile update error:", err);
            const errorMsg = err.response?.data ?
                Object.values(err.response.data).flat().join(', ') :
                'Failed to update profile';
            toast.error(errorMsg || 'Failed to update profile');
        } finally {
            setSaving(false);
        }
    };

    const handleSetPrimaryPhoto = async (photoId) => {
        try {
            await api.patch(`/photos/${photoId}/`, { is_primary: true });
            const refreshed = await fetchProfile({ preserveForm: true });
            window.dispatchEvent(new CustomEvent('profile-updated', {
                detail: { is_profile_complete: Boolean(refreshed?.is_profile_complete) }
            }));
            toast.success("Main photo updated");
        } catch (err) {
            toast.error("Failed to set main photo");
        }
    };

    const handleLogout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('refresh');
        localStorage.removeItem('user_id');
        localStorage.removeItem('is_staff');
        localStorage.removeItem('profile_complete');
        window.location.href = '/';
    };

    const handleDeleteAccount = async () => {
        if (window.confirm("Are you sure you want to PERMANENTLY delete your account? This action cannot be undone.")) {
            try {
                await api.delete('/auth/delete/');
                localStorage.clear();
                window.location.href = '/';
            } catch (e) {
                toast.error("Failed to delete account");
            }
        }
    };

    const toggleIntent = (intent) => {
        setProfile(prev => ({
            ...prev,
            relationship_intents: prev.relationship_intents.includes(intent)
                ? prev.relationship_intents.filter(i => i !== intent)
                : [...prev.relationship_intents, intent]
        }));
    };

    const toggleInterest = (interestId) => {
        setProfile(prev => {
            const current = Array.isArray(prev.interest_ids) ? prev.interest_ids : [];
            return {
                ...prev,
                interest_ids: current.includes(interestId)
                    ? current.filter(id => id !== interestId)
                    : [...current, interestId]
            };
        });
    };

    if (loading) return (
        <div className="flex items-center justify-center h-screen bg-slate-50">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-primary"></div>
        </div>
    );

    const hasPhoto = Boolean(profile.photos && profile.photos.length > 0);
    const hasBasicInfo = Boolean(profile.first_name?.trim() && profile.dob && profile.gender && profile.interested_in);
    const hasGoals = Boolean(profile.relationship_intents && profile.relationship_intents.length > 0);
    const isOnboarding = !profile.is_profile_complete;
    const hasExplicitPrimary = (profile.photos || []).some(p => p.is_primary);

    const nowDate = new Date();
    const max18Dob = `${nowDate.getFullYear() - 18}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;

    return (
        <div className="bg-[#eaeff5] min-h-screen overflow-x-clip">
            {/* Sticky Header */}
            <div className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-slate-200 px-6 py-4 pt-safe shadow-sm">
                <div className="max-w-lg mx-auto w-full flex justify-between items-center">
                    <div>
                        <h1 className="text-2xl font-black text-slate-800 font-outfit tracking-tight">
                            {isOnboarding ? 'Complete Your Profile' : 'Edit Profile'}
                        </h1>
                        <p className="text-xs font-semibold text-slate-500 tracking-wide">
                            {isOnboarding ? 'Finish setup to unlock Discover, Explore, Matches & Chats' : 'Customize your public card'}
                        </p>
                    </div>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={handleLogout}
                            className="p-2.5 bg-slate-50 text-slate-500 rounded-full hover:bg-slate-100 active:scale-95 transition-all"
                            title="Log Out"
                            aria-label="Log Out"
                        >
                            <LogOut size={18} strokeWidth={2.5} />
                        </button>
                    </div>
                </div>
            </div>

            <div className="p-5 pb-32 space-y-8 max-w-lg mx-auto">

                {isOnboarding && (
                    <section className="bg-gradient-to-br from-rose-50 via-white to-pink-50 rounded-[2rem] p-5 border border-rose-200/80 shadow-sm space-y-3">
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0">
                                    <Sparkles size={16} aria-hidden="true" />
                                </div>
                                <div>
                                    <h2 className="text-sm font-black text-slate-900">Step 1: Set up your profile first</h2>
                                    <p className="text-xs text-slate-500">Complete all 3 items and save to unlock Twingle</p>
                                </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-700 text-[11px] font-black shrink-0">
                                {[hasPhoto, hasBasicInfo, hasGoals].filter(Boolean).length}/3
                            </span>
                        </div>

                        <div className="grid gap-2 text-xs font-semibold">
                            <div className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border ${hasPhoto ? 'bg-green-50/80 border-green-200 text-green-800' : 'bg-white border-slate-200/80 text-slate-700'}`}>
                                <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${hasPhoto ? 'bg-green-500 text-white' : 'bg-slate-200 text-slate-500'}`}>
                                    <Check size={12} strokeWidth={3} aria-hidden="true" />
                                </span>
                                <span>Upload at least 1 profile photo</span>
                            </div>
                            <div className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border ${hasBasicInfo ? 'bg-green-50/80 border-green-200 text-green-800' : 'bg-white border-slate-200/80 text-slate-700'}`}>
                                <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${hasBasicInfo ? 'bg-green-500 text-white' : 'bg-slate-200 text-slate-500'}`}>
                                    <Check size={12} strokeWidth={3} aria-hidden="true" />
                                </span>
                                <span>Fill Display Name, Gender, Looking For &amp; 18+ Birthday</span>
                            </div>
                            <div className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border ${hasGoals ? 'bg-green-50/80 border-green-200 text-green-800' : 'bg-white border-slate-200/80 text-slate-700'}`}>
                                <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${hasGoals ? 'bg-green-500 text-white' : 'bg-slate-200 text-slate-500'}`}>
                                    <Check size={12} strokeWidth={3} aria-hidden="true" />
                                </span>
                                <span>Pick at least 1 Relationship Goal &amp; tap Save</span>
                            </div>
                        </div>
                    </section>
                )}

                {/* Photos Section */}
                <section>
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-3 ml-1">
                        Profile Photos <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex gap-4 overflow-x-auto pb-4 -mx-5 px-5 snap-x snap-mandatory scrollbar-hide">
                        {/* Add Photo Button (First if photos exist, to encourage adding more) */}
                        {(!profile.photos || profile.photos.length < 6) && (
                            <div className="relative flex-shrink-0 w-[100px] h-[140px] bg-white rounded-3xl border-2 border-dashed border-brand-primary/30 flex flex-col items-center justify-center gap-2 shadow-sm text-brand-primary snap-center active:scale-95 transition-transform overflow-hidden group">
                                <input
                                    type="file"
                                    aria-label="Upload profile photo"
                                    className="absolute inset-0 opacity-0 cursor-pointer z-10"
                                    accept="image/*"
                                    onChange={async (e) => {
                                        const file = e.target.files?.[0];
                                        e.target.value = '';
                                        if (!file) return;
                                        if (file.size > 15 * 1024 * 1024) return toast.error("Image size must be less than 15MB");

                                        const toastId = toast.loading("Compressing & Uploading...");
                                        try {
                                            const compressedFile = await compressImage(file);
                                            const formData = new FormData();
                                            formData.append('image', compressedFile);
                                            formData.append('is_primary', (!profile.photos || profile.photos.length === 0));

                                            await api.post('/photos/', formData);
                                            setBrokenPhotos({});
                                            const refreshed = await fetchProfile({ preserveForm: true });
                                            window.dispatchEvent(new CustomEvent('profile-updated', {
                                                detail: { is_profile_complete: Boolean(refreshed?.is_profile_complete) }
                                            }));
                                            toast.update(toastId, { render: "Successfully uploaded", type: "success", isLoading: false, autoClose: 1500 });
                                            if (refreshed?.is_profile_complete && startedOnboardingRef.current) {
                                                startedOnboardingRef.current = false;
                                                toast.success('Profile setup complete! Welcome to Twingle 🎉');
                                                setTimeout(() => navigate('/', { replace: true }), 0);
                                            }
                                        } catch (err) {
                                            toast.update(toastId, { render: err.response?.data?.image?.[0] || err.response?.data?.detail || "Upload failed", type: "error", isLoading: false, autoClose: 2500 });
                                        }
                                    }}
                                />
                                <div className="p-3 bg-brand-primary/10 rounded-full group-hover:bg-brand-primary/20 transition-colors">
                                    <Camera size={22} strokeWidth={2.5} />
                                </div>
                                <span className="text-[10px] font-bold uppercase">Add New</span>
                            </div>
                        )}

                        {profile.photos?.map((photo, idx) => {
                            const isMainPhoto = hasExplicitPrimary ? Boolean(photo.is_primary) : idx === 0;
                            return (
                            <div key={photo.id} className="relative flex-shrink-0 w-[100px] h-[140px] rounded-3xl overflow-hidden shadow-md snap-center border-2 border-white bg-slate-100">
                                {brokenPhotos[photo.id] ? (
                                    <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center bg-rose-50 text-rose-500">
                                        <Camera size={20} className="mb-1 opacity-70" />
                                        <span className="text-[10px] font-bold leading-tight">Missing file</span>
                                        <span className="text-[9px] text-rose-400 mt-0.5">Delete &amp; re-upload</span>
                                    </div>
                                ) : (
                                    <img
                                        src={getMediaUrl(photo.image)}
                                        className="w-full h-full object-cover"
                                        alt="Profile"
                                        onError={() => setBrokenPhotos(prev => ({ ...prev, [photo.id]: true }))}
                                    />
                                )}
                                {isMainPhoto ? (
                                    <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-rose-500/90 text-white text-[10px] font-black uppercase tracking-wider shadow-sm">
                                        Main
                                    </span>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => handleSetPrimaryPhoto(photo.id)}
                                        className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-sm text-white text-[9px] font-bold uppercase tracking-wide z-10 transition-colors"
                                        title="Set as main photo"
                                    >
                                        Set Main
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={async () => {
                                        if (!window.confirm("Delete photo?")) return;
                                        try {
                                            await api.delete(`/photos/${photo.id}/`);
                                            const refreshed = await fetchProfile({ preserveForm: true });
                                            window.dispatchEvent(new CustomEvent('profile-updated', {
                                                detail: { is_profile_complete: Boolean(refreshed?.is_profile_complete) }
                                            }));
                                            toast.success("Photo removed");
                                        } catch (err) {
                                            toast.error("Failed to delete photo");
                                        }
                                    }}
                                    className="absolute top-1.5 right-1.5 bg-black/55 hover:bg-black/75 backdrop-blur-sm text-white p-1.5 rounded-full z-10"
                                    title="Delete photo"
                                    aria-label="Delete photo"
                                >
                                    <X size={12} strokeWidth={3} />
                                </button>
                            </div>
                        );
                        })}
                    </div>
                </section>

                {/* Personal Details */}
                <section className="bg-white rounded-[2rem] p-6 shadow-[0_2px_20px_rgba(0,0,0,0.02)] border border-slate-100 space-y-6">
                    <div>
                        <h2 className="text-sm font-bold text-slate-900 uppercase tracking-widest mb-4 flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-brand-primary"></span>
                            Basic Info
                        </h2>

                        <div className="space-y-4">
                            <div>
                                <label htmlFor="profile-first-name" className="text-xs font-bold text-slate-400 uppercase tracking-wide ml-1 mb-1.5 block">
                                    Display Name <span className="text-rose-500">*</span>
                                </label>
                                <input
                                    id="profile-first-name"
                                    type="text"
                                    maxLength={50}
                                    className="w-full bg-slate-50 px-5 py-4 rounded-xl text-slate-800 font-bold border-none outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all placeholder:font-normal"
                                    placeholder="Your Name"
                                    value={profile.first_name}
                                    onChange={(e) => setProfile({ ...profile, first_name: e.target.value })}
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="relative">
                                    <label htmlFor="profile-gender" className="text-xs font-bold text-slate-400 uppercase tracking-wide ml-1 mb-1.5 block">
                                        Gender <span className="text-rose-500">*</span>
                                    </label>
                                    <select
                                        id="profile-gender"
                                        className="w-full bg-slate-50 px-5 py-4 rounded-xl text-slate-800 font-bold border-none outline-none focus:ring-2 focus:ring-brand-primary/20 appearance-none"
                                        value={profile.gender || ''}
                                        onChange={(e) => setProfile({ ...profile, gender: e.target.value })}
                                    >
                                        <option value="" disabled>Select Gender</option>
                                        <option value="male">Male</option>
                                        <option value="female">Female</option>
                                        <option value="other">Other</option>
                                    </select>
                                    <ChevronDown className="absolute right-4 top-[42px] text-slate-400 pointer-events-none" size={16} />
                                </div>

                                <div className="relative">
                                    <label htmlFor="profile-interested-in" className="text-xs font-bold text-slate-400 uppercase tracking-wide ml-1 mb-1.5 block">
                                        Looking For <span className="text-rose-500">*</span>
                                    </label>
                                    <select
                                        id="profile-interested-in"
                                        className="w-full bg-slate-50 px-5 py-4 rounded-xl text-slate-800 font-bold border-none outline-none focus:ring-2 focus:ring-brand-primary/20 appearance-none"
                                        value={profile.interested_in || ''}
                                        onChange={(e) => setProfile({ ...profile, interested_in: e.target.value })}
                                    >
                                        <option value="" disabled>Select Preference</option>
                                        <option value="female">Women</option>
                                        <option value="male">Men</option>
                                        <option value="all">Everyone</option>
                                    </select>
                                    <ChevronDown className="absolute right-4 top-[42px] text-slate-400 pointer-events-none" size={16} />
                                </div>
                            </div>

                            <div>
                                <label htmlFor="profile-dob" className="text-xs font-bold text-slate-400 uppercase tracking-wide ml-1 mb-1.5 block">
                                    Birthday (18+) <span className="text-rose-500">*</span>
                                </label>
                                <input
                                    id="profile-dob"
                                    type="date"
                                    max={max18Dob}
                                    className="w-full bg-slate-50 px-5 py-4 rounded-xl text-slate-800 font-bold border-none outline-none focus:ring-2 focus:ring-brand-primary/20"
                                    value={profile.dob}
                                    onChange={(e) => setProfile({ ...profile, dob: e.target.value })}
                                />
                            </div>

                            <div className="relative">
                                <label htmlFor="profile-district" className="text-xs font-bold text-slate-400 uppercase tracking-wide ml-1 mb-1.5 block">Location (District)</label>
                                <select
                                    id="profile-district"
                                    className="w-full bg-slate-50 px-5 py-4 rounded-xl text-slate-800 font-bold border-none outline-none focus:ring-2 focus:ring-brand-primary/20 appearance-none capitalize"
                                    value={profile.district}
                                    onChange={(e) => setProfile({ ...profile, district: e.target.value })}
                                >
                                    {[
                                        "alappuzha", "ernakulam", "idukki", "kannur", "kasaragod",
                                        "kollam", "kottayam", "kozhikode", "malappuram", "palakkad",
                                        "pathanamthitta", "thiruvananthapuram", "thrissur", "wayanad"
                                    ].map(d => (
                                        <option key={d} value={d} className="capitalize">{d.charAt(0).toUpperCase() + d.slice(1)}</option>
                                    ))}
                                </select>
                                <ChevronDown className="absolute right-4 top-[42px] text-slate-400 pointer-events-none" size={16} />
                            </div>

                            <div>
                                <label htmlFor="profile-height" className="text-xs font-bold text-slate-400 uppercase tracking-wide ml-1 mb-1.5 block">Height (cm)</label>
                                <input
                                    id="profile-height"
                                    type="number"
                                    min={100}
                                    max={250}
                                    inputMode="numeric"
                                    placeholder="e.g. 175"
                                    className="w-full bg-slate-50 px-5 py-4 rounded-xl text-slate-800 font-bold border-none outline-none focus:ring-2 focus:ring-brand-primary/20 placeholder:font-normal"
                                    value={profile.height_cm || ''}
                                    onChange={(e) => setProfile({ ...profile, height_cm: e.target.value })}
                                />
                            </div>
                        </div>
                    </div>
                </section>

                {/* Instagram Section */}
                <section className="bg-white rounded-[2rem] p-6 shadow-[0_2px_20px_rgba(0,0,0,0.02)] border border-slate-100 space-y-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-sm font-bold text-slate-900 uppercase tracking-widest flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-gradient-to-r from-amber-500 via-rose-500 to-purple-600"></span>
                            Instagram Profile
                        </h2>
                        <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] flex items-center justify-center text-white shadow-xs">
                            <Instagram size={16} strokeWidth={2.3} />
                        </div>
                    </div>

                    <p className="text-xs text-slate-500 font-medium leading-relaxed">
                        Link your Instagram account so other users on Twingle can see your Instagram profile and connect with you!
                    </p>

                    <div>
                        <label className="text-xs font-bold text-slate-400 uppercase tracking-wide ml-1 mb-1.5 block">Instagram Username or Profile Link</label>
                        <div className="relative flex items-center">
                            <div className="absolute left-4 text-slate-400 font-bold select-none text-sm flex items-center gap-1">
                                <span>@</span>
                            </div>
                            <input
                                type="text"
                                className="w-full bg-slate-50 pl-9 pr-10 py-4 rounded-xl text-slate-800 font-bold border-none outline-none focus:ring-2 focus:ring-rose-500/20 transition-all placeholder:font-normal placeholder:text-slate-400 text-[15px]"
                                placeholder="your_username"
                                value={profile.instagram_handle || ''}
                                onChange={(e) => setProfile({ ...profile, instagram_handle: e.target.value })}
                            />
                            {profile.instagram_handle && (
                                <button
                                    type="button"
                                    onClick={() => setProfile({ ...profile, instagram_handle: '' })}
                                    className="absolute right-3 p-1.5 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-200 transition-colors"
                                    title="Clear"
                                >
                                    <X size={16} />
                                </button>
                            )}
                        </div>
                    </div>

                    {profile.instagram_handle && (
                        <div className="p-3.5 bg-gradient-to-r from-pink-50 via-rose-50 to-purple-50 rounded-xl border border-pink-100 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2 overflow-hidden">
                                <span className="w-2 h-2 rounded-full bg-green-500 shrink-0"></span>
                                <span className="text-xs font-bold text-slate-700 truncate">
                                    instagram.com/{profile.instagram_handle.trim().replace(/^@+/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/+$/, '')}
                                </span>
                            </div>
                            <a
                                href={`https://instagram.com/${profile.instagram_handle.trim().replace(/^@+/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/+$/, '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1 shrink-0 px-2.5 py-1.5 bg-white rounded-lg border border-rose-100 shadow-xs"
                            >
                                Test Link <ExternalLink size={12} />
                            </a>
                        </div>
                    )}
                </section>

                {/* Verification Section */}
                <section className="bg-white rounded-[2rem] p-6 shadow-[0_2px_20px_rgba(0,0,0,0.02)] border border-slate-100">
                    <h2 className="text-sm font-bold text-slate-900 uppercase tracking-widest mb-4 flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                        Verification
                    </h2>

                    {profile.is_verified ? (
                        <div className="bg-green-50 border border-green-200 text-green-700 p-4 rounded-xl flex items-center gap-3">
                            <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
                                <Check size={20} strokeWidth={3} />
                            </div>
                            <div>
                                <h3 className="font-bold">You are Verified!</h3>
                                <p className="text-xs opacity-80">Your blue tick is active.</p>
                            </div>
                        </div>
                    ) : profile.verification_status === 'pending' ? (
                        <div className="bg-orange-50 border border-orange-200 text-orange-700 p-4 rounded-xl flex items-center gap-3">
                            <div className="w-10 h-10 bg-orange-100 rounded-full flex items-center justify-center">
                                <Clock size={20} strokeWidth={2.5} />
                            </div>
                            <div>
                                <h3 className="font-bold">Verification Pending</h3>
                                <p className="text-xs opacity-80">We are reviewing your request.</p>
                            </div>
                        </div>
                    ) : (
                        <div>
                            <p className="text-sm text-slate-500 mb-4">
                                Get a Blue Tick! Take a selfie showing your face and <b>waving "Hi"</b> with your hand. <br />
                                <span className="text-xs font-bold text-slate-400 uppercase">Premium Users Only</span>
                            </p>

                            {profile.verification_status === 'rejected' && (
                                <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3.5 rounded-xl flex items-start gap-2.5 text-xs font-medium">
                                    <AlertTriangle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>Your previous verification photo could not be approved. Please retake a clear selfie waving &quot;Hi&quot;.</span>
                                </div>
                            )}

                            {profile.is_premium ? (
                                <div className="flex flex-col gap-4">
                                    {/* Camera Interface */}
                                    {isCameraOpen ? (
                                        <div className="relative rounded-2xl overflow-hidden bg-black aspect-[3/4] flex flex-col items-center justify-center">
                                            <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover transform scale-x-[-1]" />
                                            <canvas ref={canvasRef} className="hidden" />

                                            <div className="absolute top-4 bg-black/50 backdrop-blur-md px-4 py-2 rounded-full z-20">
                                                <p className="text-white text-xs font-bold">Wave "Hi" with your hand! 👋</p>
                                            </div>

                                            <div className="absolute bottom-4 flex gap-4 z-20">
                                                <button type="button" onClick={stopCamera} aria-label="Close camera" className="p-3 bg-white/20 backdrop-blur-md rounded-full text-white">
                                                    <X size={24} />
                                                </button>
                                                <button type="button" onClick={capturePhoto} aria-label="Capture selfie" className="p-4 bg-white rounded-full text-brand-primary shadow-lg border-4 border-white/50">
                                                    <Camera size={32} />
                                                </button>
                                            </div>
                                        </div>
                                    ) : capturedImage ? (
                                        <div className="space-y-4">
                                            <div className="relative rounded-2xl overflow-hidden aspect-[3/4]">
                                                {/* Display Blob Preview */}
                                                {capturedPreviewUrl && <img src={capturedPreviewUrl} className="w-full h-full object-cover" alt="Preview" />}
                                            </div>
                                            <div className="flex gap-2">
                                                <button type="button" onClick={retakePhoto} className="flex-1 py-3 bg-slate-100 text-slate-700 font-bold rounded-xl">
                                                    Retake
                                                </button>
                                                <button type="button" onClick={submitVerification} className="flex-1 py-3 bg-blue-500 text-white font-bold rounded-xl shadow-lg shadow-blue-200">
                                                    Submit
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={startCamera}
                                            className="w-full py-4 border-2 border-dashed border-blue-300 bg-blue-50 rounded-xl text-blue-600 font-bold flex flex-col items-center gap-2 hover:bg-blue-100 transition-colors"
                                        >
                                            <div className="p-3 bg-white rounded-full shadow-sm">
                                                <Camera size={24} />
                                            </div>
                                            <span>Take Selfie (Face + Hand Wave 👋)</span>
                                            <span className="text-xs font-normal opacity-70">Live camera only</span>
                                        </button>
                                    )}
                                </div>
                            ) : isOnboarding ? (
                                <div className="w-full py-3 px-4 bg-slate-100 text-slate-500 font-semibold text-center text-xs rounded-xl flex items-center justify-center gap-1.5">
                                    <Lock size={14} aria-hidden="true" />
                                    Finish your profile setup first to unlock Premium &amp; Verification
                                </div>
                            ) : (
                                <Link to="/subscription" className="block w-full py-3 bg-gradient-to-r from-amber-400 to-orange-500 text-white font-bold text-center rounded-xl shadow-lg shadow-orange-200">
                                    Upgrade to Premium to Verify
                                </Link>
                            )}
                        </div>
                    )}
                </section>

                {/* Bio Section */}
                <section className="bg-white rounded-[2rem] p-6 shadow-[0_2px_20px_rgba(0,0,0,0.02)] border border-slate-100">
                    <div className="flex items-center justify-between mb-4">
                        <label htmlFor="profile-bio" className="text-sm font-bold text-slate-900 uppercase tracking-widest flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                            About You
                        </label>
                        <span className="text-[11px] font-semibold text-slate-400">{(profile.bio || '').length}/500</span>
                    </div>
                    <textarea
                        id="profile-bio"
                        rows="4"
                        maxLength={500}
                        className="w-full bg-slate-50 px-5 py-4 rounded-xl text-slate-800 border-none outline-none focus:ring-2 focus:ring-brand-primary/20 text-[15px] leading-relaxed"
                        placeholder="Write something interesting about yourself..."
                        value={profile.bio}
                        onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
                    ></textarea>
                </section>

                {/* Interests Section */}
                {availableInterests.length > 0 && (
                    <section className="bg-white rounded-[2rem] p-6 shadow-[0_2px_20px_rgba(0,0,0,0.02)] border border-slate-100">
                        <h2 className="text-sm font-bold text-slate-900 uppercase tracking-widest mb-4 flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                            Interests
                        </h2>
                        <div className="flex flex-wrap gap-2">
                            {availableInterests.map(item => {
                                const selected = Array.isArray(profile.interest_ids) && profile.interest_ids.includes(item.id);
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        aria-pressed={selected}
                                        onClick={() => toggleInterest(item.id)}
                                        className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all active:scale-95 ${
                                            selected
                                                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                                                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                                        }`}
                                    >
                                        {item.name}
                                    </button>
                                );
                            })}
                        </div>
                    </section>
                )}

                {/* Intent Section */}
                <section className="bg-white rounded-[2rem] p-6 shadow-[0_2px_20px_rgba(0,0,0,0.02)] border border-slate-100">
                    <h2 className="text-sm font-bold text-slate-900 uppercase tracking-widest mb-4 flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                        Relationship Goals <span className="text-rose-500">*</span>
                    </h2>
                    <div className="flex flex-wrap gap-2.5">
                        {['Marriage', 'Serious Dating', 'Friendship', 'Situationship', 'Casual'].map(intent => {
                            const selected = profile.relationship_intents && profile.relationship_intents.includes(intent);
                            return (
                            <button
                                key={intent}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => toggleIntent(intent)}
                                className={`px-5 py-3 rounded-xl text-sm font-bold border transition-all active:scale-95 touch-manipulation shadow-sm ${selected
                                    ? 'bg-gradient-to-br from-rose-500 to-red-500 border-transparent text-white shadow-rose-200 shadow-md'
                                    : 'bg-white border-slate-200 text-slate-600 hover:border-rose-200'
                                    }`}
                            >
                                {intent}
                            </button>
                        );
                        })}
                    </div>
                </section>

                <div className="pt-4 space-y-4">
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={saving}
                        className="w-full bg-slate-900 text-white font-bold py-4 rounded-2xl shadow-xl shadow-slate-200 flex items-center justify-center gap-2 active:scale-95 transition-all text-lg disabled:opacity-60"
                    >
                        <Save size={20} strokeWidth={2.5} />
                        {saving
                            ? 'Saving...'
                            : isOnboarding
                                ? (hasPhoto ? 'Save & Unlock Twingle' : 'Save Profile Details')
                                : 'Save Changes'}
                    </button>

                    <button
                        type="button"
                        onClick={handleDeleteAccount}
                        className="w-full py-3 rounded-2xl border border-red-200 bg-red-50/70 text-red-600 font-bold text-sm hover:bg-red-100/80 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
                    >
                        <Trash2 size={16} aria-hidden="true" />
                        Delete Account Permanently
                    </button>

                    <Link to="/terms" className="block text-center text-xs text-slate-400 font-semibold hover:text-slate-600 py-2">
                        Terms & Conditions • Privacy Policy
                    </Link>
                </div>
            </div>
        </div>
    );
};

export default ProfileSetup;
