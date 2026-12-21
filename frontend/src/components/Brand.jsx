import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';

export function Brand() {
    return (
        <Link to="/" className="wordmark" aria-label="Twingle home">
            <img src="/heart.svg" width="50" height="44" alt="" />
            twingle
        </Link>
    );
}

export function PublicHeader() {
    const [open, setOpen] = useState(false);
    const signedIn = Boolean(localStorage.getItem('token'));
    return (
        <header className="site-header" onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}>
            <div className="wrap">
                <Brand />
                <nav id="site-links" aria-label="Main" className={open ? 'open' : ''} onClick={() => setOpen(false)}>
                    {signedIn ? <>
                        <Link to="/matches">Matches</Link>
                        <Link to="/explore">Explore</Link>
                        <Link to="/chats">Chats</Link>
                    </> : <>
                        <a href="/#how">How it works</a>
                        <a href="/#kerala">Explore Kerala</a>
                    </>}
                    <Link to="/safety">Safety</Link>
                    {!signedIn && <a href="/#faq">FAQs</a>}
                </nav>
                <div className="header-actions">
                    {signedIn ? <Link className="primary-link" to="/">Open app</Link> : <>
                        <Link to="/login">Log in</Link>
                        <Link className="primary-link" to="/register">Join free</Link>
                    </>}
                    <button type="button" aria-label="Toggle navigation" aria-controls="site-links"
                        aria-expanded={open} onClick={() => setOpen(!open)}>
                        {open ? <X /> : <Menu />}
                    </button>
                </div>
            </div>
        </header>
    );
}
