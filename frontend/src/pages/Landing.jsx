import { useState } from 'react';
import { Link } from 'react-router-dom';
import { TreePalm, MapPin, ArrowRight, ArrowUpRight, BadgeCheck, HeartHandshake, MessagesSquare, ShieldCheck, Plus, Minus } from 'lucide-react';
import { Brand, PublicHeader } from '../components/Brand';
import Postcards from '../components/Postcards';
import SEOHead from '../components/SEOHead';
import { PROGRAMMATIC_PAGES, KERALA_DISTRICTS } from '../data/seoPagesData';

const Landing = () => {
    const [openFaq, setOpenFaq] = useState(0);

    const landingFaqs = [
        {
            question: "Which is the best Mallu dating app in Kerala?",
            answer: "Twingle helps Malayalis in Kerala and worldwide find matches across all 14 districts. You can verify your profile with a selfie, chat with matches, and make voice calls in the app. Premium plans add unlimited swipes, rewind, and profile boosts."
        },
        {
            question: "Is there a free Malayalam dating website or app?",
            answer: "Yes, Twingle offers free signup, profile customization, daily free swiping, mutual matching, and free messaging between matched singles on both web (https://twingle.online) and mobile."
        },
        {
            question: "How does Twingle protect users from fake profiles?",
            answer: "Twingle has a zero-tolerance policy for catfishing and fake accounts. Users can undergo live selfie verification to earn a verified Blue Checkmark. Additionally, our automated moderation blocks external links and phone number spam in chat."
        },
        {
            question: "What is the most affordable dating app for Mallus?",
            answer: "You can start for free. Compare Gold and Platinum in the Premium section for current prices. Pay by UPI with GPay, PhonePe, or Paytm. Payments are reviewed manually and plans do not auto-renew."
        }
    ];

    return (
        <div className="landing">
            <SEOHead
                title="Twingle | No. 1 Mallu Dating App for Malayalis in Kerala"
                description="Twingle is the #1 Mallu Dating App & Website for Malayalis. Verified profiles, Kerala district matching, private voice calls, and affordable plans from ₹199."
                canonical="https://twingle.online/"
                keywords="mallu dating app, mallu dating website, malayalis dating app, malayalam dating app, best mallu dating app, affordable dating app for mallus, kerala dating, malayali matrimony"
                faqs={landingFaqs}
            />

            <PublicHeader />
            <main>
                <section className="welcome wrap">
                    <div className="welcome-copy">
                        <p className="kicker"><TreePalm size={21} strokeWidth={2.1} /> Dating for Malayalis</p>
                        <h1>Find your<br />kind of <em>love.
                            <svg aria-hidden="true" viewBox="0 0 230 22" preserveAspectRatio="none">
                                <path d="M2 18Q96 -8 226 10Q232 12 225 14Q124 3 7 22Z" fill="currentColor" />
                            </svg>
                        </em></h1>
                        <p className="welcome-intro">Meet Malayali singles in Kerala and around the world. Match, chat, and see where it goes.</p>
                        <div className="welcome-links">
                            <Link className="primary-link" to="/register">Create free account <ArrowRight size={21} /></Link>
                            <Link className="login-link" to="/login">Log in</Link>
                        </div>
                        <p className="welcome-note"><ShieldCheck size={18} /> Free to join <i /> For ages 18+ only</p>
                    </div>
                    <Postcards />
                </section>

                <section id="how" aria-label="How it works">
                    <div className="wrap features">
                        <FeatureCard icon={<BadgeCheck />} title="Verified profiles" desc="Look for the blue tick on profiles verified by selfie." />
                        <FeatureCard icon={<HeartHandshake />} title="Smart matching" desc="Find people by district, shared interests, and dating goals." />
                        <FeatureCard icon={<MessagesSquare />} title="Private chats" desc="Match first, then message or call without sharing your number." />
                    </div>
                </section>

                <section id="kerala" className="wrap directory">
                    <p className="kicker"><MapPin size={18} /> All 14 districts</p>
                    <h2>Explore Kerala</h2>
                    <p>Choose a district to meet Malayali singles near you.</p>
                    <div className="districts">
                        {KERALA_DISTRICTS.map(d => <Link key={d.slug} to={`/dating/${d.slug}`}>{d.name}</Link>)}
                    </div>
                    <h3>Dating guides</h3>
                    <div className="guides">
                        {Object.values(PROGRAMMATIC_PAGES).map(p => (
                            <Link key={p.slug} to={`/${p.slug}`}>
                                <span>{p.badge}</span>
                                <h4>{p.keyword} <ArrowUpRight size={18} /></h4>
                                <p className="line-clamp-2">{p.description}</p>
                            </Link>
                        ))}
                    </div>
                </section>
                <section id="faq">
                    <div className="wrap faq-grid">
                        <div>
                            <p className="kicker">FAQs</p>
                            <h2>Frequently asked questions</h2>
                        </div>
                        <div>
                            {landingFaqs.map((faq, idx) => (
                                <div key={idx} className="faq-row">
                                    <button onClick={() => setOpenFaq(openFaq === idx ? -1 : idx)}
                                        aria-expanded={openFaq === idx} aria-controls={`faq-${idx}`}>
                                        {faq.question}
                                        {openFaq === idx ? <Minus /> : <Plus />}
                                    </button>
                                    <p id={`faq-${idx}`} hidden={openFaq !== idx}>{faq.answer}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            </main>
            <footer className="wrap site-footer">
                <div>
                    <Brand />
                    <p>© 2026 Twingle. Made for Malayalis.</p>
                </div>
                <nav aria-label="Dating guides">
                    <Link to="/mallu-dating-app">Mallu Dating App</Link>
                    <Link to="/mallu-dating-website">Mallu Dating Website</Link>
                    <Link to="/best-mallu-dating-app">Best Dating App</Link>
                    <Link to="/affordable-dating-app-for-mallus">Affordable Plans</Link>
                </nav>
                <nav aria-label="Policies">
                    <Link to="/privacy">Privacy</Link>
                    <Link to="/terms">Terms</Link>
                    <Link to="/safety">Safety</Link>
                    <Link to="/guidelines">Community guidelines</Link>
                </nav>
            </footer>
        </div>
    );
};

const FeatureCard = ({ icon, title, desc }) => (
    <div className="feature">
        <div>{icon}</div>
        <div><h3>{title}</h3><p>{desc}</p></div>
    </div>
);

export default Landing;
