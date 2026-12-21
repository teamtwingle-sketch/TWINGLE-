import { Brand } from './Brand';
import Postcards from './Postcards';

export default function AuthLayout({ registering, children }) {
    const localPreview = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
        && !import.meta.env.VITE_API_BASE_URL;
    return (
        <main className="auth-page">
            <div className="wrap">
                <Postcards />
                <div className="auth-card">
                    <Brand />
                    <h1 className="display-title">{registering ? 'Join Twingle' : 'Welcome back'}</h1>
                    <p className="mb-6 text-slate-500">
                        {localPreview ? 'Local preview. Use a test account here.' :
                            registering ? 'Create your free account to get started.' : 'Log in to your Twingle account.'}
                    </p>
                    {children}
                </div>
            </div>
        </main>
    );
}
