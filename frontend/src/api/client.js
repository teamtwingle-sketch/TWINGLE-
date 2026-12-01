import axios from 'axios';

export const API_BASE_URL =
    import.meta.env.VITE_API_BASE_URL ||
    (typeof window !== 'undefined' && ['twingle.online', 'www.twingle.online'].includes(window.location.hostname)
        ? 'https://twingle-production.up.railway.app/api'
        : '/api');

export const BACKEND_ORIGIN = API_BASE_URL.startsWith('http')
    ? API_BASE_URL.replace(/\/api\/?$/, '')
    : '';

export const DEFAULT_AVATAR_PLACEHOLDER =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 150 150'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%23ffe4e6'/%3E%3Cstop offset='100%25' stop-color='%23fce7f3'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='150' height='150' fill='url(%23g)'/%3E%3Ccircle cx='75' cy='58' r='26' fill='%23fda4af'/%3E%3Cpath d='M32 136c4-24 22-38 43-38s39 14 43 38' fill='%23fda4af'/%3E%3C/svg%3E";

export const DEFAULT_CARD_PLACEHOLDER =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 600'%3E%3Cdefs%3E%3ClinearGradient id='bg' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%23fff1f2'/%3E%3Cstop offset='100%25' stop-color='%23fce7f3'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='400' height='600' fill='url(%23bg)'/%3E%3Ccircle cx='200' cy='230' r='64' fill='%23fda4af'/%3E%3Cpath d='M92 430c12-64 52-104 108-104s96 40 108 104' fill='%23fda4af'/%3E%3C/svg%3E";

export const getMediaUrl = (path, fallback = '') => {
    if (!path) return fallback;
    if (
        path.startsWith('http://') ||
        path.startsWith('https://') ||
        path.startsWith('blob:') ||
        path.startsWith('data:')
    ) {
        return path;
    }
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return `${BACKEND_ORIGIN}${normalizedPath}`;
};

export const getWsUrl = (token) => {
    if (!token) return null;
    try {
        if (API_BASE_URL.startsWith('http')) {
            const url = new URL(API_BASE_URL);
            const protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
            return `${protocol}//${url.host}/ws/chat/?token=${token}`;
        }
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        return `${protocol}//${window.location.host}/ws/chat/?token=${token}`;
    } catch (e) {
        return `ws://127.0.0.1:8000/ws/chat/?token=${token}`;
    }
};

const api = axios.create({
    baseURL: API_BASE_URL,
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

let refreshPromise = null;

const clearAuthAndRedirect = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('refresh');
    localStorage.removeItem('user_id');
    localStorage.removeItem('is_staff');
    localStorage.removeItem('profile_complete');
    if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
    }
};

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const originalRequest = error.config;
        const statusCode = error.response?.status;

        const isAuthEndpoint =
            originalRequest?.url?.includes('/auth/login/') ||
            originalRequest?.url?.includes('/auth/register/') ||
            originalRequest?.url?.includes('/auth/google/') ||
            originalRequest?.url?.includes('/auth/refresh/');

        if (statusCode === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
            const refreshToken = localStorage.getItem('refresh');
            if (!refreshToken) {
                clearAuthAndRedirect();
                return Promise.reject(error);
            }

            originalRequest._retry = true;
            try {
                if (!refreshPromise) {
                    refreshPromise = axios
                        .post(`${API_BASE_URL}/auth/refresh/`, { refresh: refreshToken })
                        .finally(() => {
                            refreshPromise = null;
                        });
                }

                const refreshRes = await refreshPromise;
                const newAccess = refreshRes.data?.access;
                if (!newAccess) {
                    clearAuthAndRedirect();
                    return Promise.reject(error);
                }

                localStorage.setItem('token', newAccess);
                if (refreshRes.data?.refresh) {
                    localStorage.setItem('refresh', refreshRes.data.refresh);
                }

                originalRequest.headers.Authorization = `Bearer ${newAccess}`;
                return api(originalRequest);
            } catch (refreshError) {
                clearAuthAndRedirect();
                return Promise.reject(refreshError);
            }
        }

        if (statusCode === 401 && !isAuthEndpoint) {
            clearAuthAndRedirect();
        } else if (
            statusCode === 403 &&
            String(error.response?.data?.detail || '').toLowerCase().includes('complete your profile setup')
        ) {
            localStorage.setItem('profile_complete', 'false');
            window.dispatchEvent(new Event('profile-updated'));
            if (window.location.pathname !== '/profile-setup') {
                window.location.href = '/profile-setup';
            }
        }
        return Promise.reject(error);
    }
);

export default api;
