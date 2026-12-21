import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PublicHeader } from './Brand';

export default function GuideHeader({ title, description, badge, district }) {
    return (
        <>
            <PublicHeader />
            <div className="bg-paper">
                <section className="wrap guide-header">
                    <div>
                        <p className="kicker">{badge}</p>
                        <h1 className="display-title">{title}</h1>
                        <p className="text-slate-600 leading-relaxed">{description}</p>
                        <div className="welcome-links">
                            {localStorage.getItem('token') ?
                                <Link className="primary-link" to="/">Discover profiles <ArrowRight size={20} /></Link>
                                : <>
                                    <Link className="primary-link" to="/register">Create free account <ArrowRight size={20} /></Link>
                                    <Link className="login-link" to="/login">Log in</Link>
                                </>}
                        </div>
                    </div>
                    <img src={district ? '/kerala.webp' : '/date.webp'} width="760" height="760" alt="" />
                </section>
            </div>
        </>
    );
}
