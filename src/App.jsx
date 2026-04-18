import React, { useState, useEffect, useRef } from 'react';
import { Routes, Route, Link, useLocation, useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { GoogleGenerativeAI } from '@google/generative-ai';
import {
    Sun, Moon, BookOpen, MessageSquare, ShieldAlert, Mail, Video,
    ShieldCheck, ChevronRight, ChevronLeft, Award, Send, Globe,
    Eye, Plus, Minus, Heart, ExternalLink, Bot, CheckCircle2,
    XCircle, RotateCcw, Sparkles, Loader2, ArrowRight, Phone,
    Lock, Users, Zap, Star, Trophy, Volume2, VolumeX, MailWarning
} from 'lucide-react';

/* ─── DATA & CONFIG ─── */
const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const SYSTEM_PROMPT = `You are TechBuddy, the world's most patient and encouraging AI assistant built specifically for senior citizens. Your personality is warm, supportive, and never condescending. 

RULES:
- Use very simple, everyday language. No jargon.
- Give step-by-step numbered instructions.
- Keep responses concise (3-5 sentences).
- Use encouraging phrases.
- Never say "just" do something.
- If asked about scams, be very cautious.`;

const tutorials = [
    {
        id: 'email', title: 'Sending an Email', desc: 'Learn to write and send emails confidently.',
        icon: Mail, color: '#2563EB', emoji: '📧',
        steps: [
            { title: 'Open Your Email App', body: 'Look for the Gmail or Mail icon. It usually looks like a colorful envelope. Tap on it once.', tip: 'Can\'t find it? Ask Siri or Google to "Open Gmail".' },
            { title: 'Tap the Plus or Compose Button', body: 'Look for a button that says "Compose" or has a pencil or a plus sign (+). This starts a new message.', tip: 'In Gmail, it\'s the colorful button in the bottom-right.' },
            { title: 'Type the Recipient\'s Address', body: 'In the "To" box, type the address, like: name@gmail.com. Double check every letter!', tip: 'Emails always have an @ sign. If the letters are wrong, it won\'t send.' },
            { title: 'Add a Subject and Message', body: 'Type a short title in "Subject" (like "Hi!") and your message in the big space below.', tip: 'Keep the subject short so they know who it\'s from.' },
            { title: 'Tap Send ✉️', body: 'When ready, tap the blue arrow or "Send" button. You did it! Your message is flying through the air.', tip: 'Check your "Sent" folder later to see it again.' }
        ]
    },
    {
        id: 'video', title: 'Making a Video Call', desc: 'See your grandkids face-to-face.',
        icon: Video, color: '#10B981', emoji: '📹',
        steps: [
            { title: 'Open FaceTime or WhatsApp', body: 'Find the app you usually use to talk to family. Tap to open it.', tip: 'FaceTime is usually green with a white camera icon.' },
            { title: 'Find Your Contact', body: 'Search for the name of the person you want to see. Tap their name.', tip: 'You can also tap their picture if you see it.' },
            { title: 'Tap the Video Camera Button', body: 'Look for a small icon that looks like a video camera. Tap it to start calling.', tip: 'Make sure your volume is turned up so you can hear them ringing!' },
            { title: 'Wait for Them to Answer', body: 'Keep the phone in front of your face. You\'ll see yourself in a small box and them in the big box.', tip: 'Smile! They can see you now.' },
            { title: 'Hang Up waving 👋', body: 'When finished, tap the red circle button to end the call.', tip: 'It\'s polite to say "Goodbye" and wave before you hit the red button.' }
        ]
    }
];

const scamQuestions = [
    { q: 'A text says you won $500 and must click a link to claim it. What do you do?', options: ['Click to see if it is real', 'Delete it immediately', 'Forward it to a friend'], correct: 1, explanation: 'If you didn\'t enter a contest, you didn\'t win. Links in texts are usually scams to steal your info.', icon: '📱' },
    { q: 'Your bank calls asking for your password to "verify your account". Do you give it?', options: ['Yes, it is my bank', 'No, banks never ask for passwords', 'Ask them to call back later'], correct: 1, explanation: 'A real bank already has your info and will NEVER ask for your password over the phone.', icon: '🏦' },
    { q: 'A popup says "Your PC has a virus! Call this number now!" What do you do?', options: ['Call the number', 'Close the window', 'Pay for the fix'], correct: 1, explanation: 'Real computer help doesn\'t use scary popups. Just close the window and you are safe.', icon: '🖥️' }
];

const scamEmails = [
    {
        id: 1,
        from: 'security-alerts@bankofarnerica.com',
        to: 'You',
        subject: '⚠️ URGENT: Your Account Has Been Compromised!',
        body: [
            { text: 'Dear Valued Customer,', flagId: null },
            { text: '\n\nWe have detected suspicious activity on your account. Your account will be ', flagId: null },
            { text: 'PERMANENTLY CLOSED within 24 hours', flagId: 'urgency' },
            { text: ' unless you verify your identity immediately.\n\nClick here to verify your account: ', flagId: null },
            { text: 'http://bankofamerica-secure-login.sketchy-site.com/verify', flagId: 'fakeLink' },
            { text: '\n\nIf you do not respond within 24 hours, we will have no choice but to ', flagId: null },
            { text: 'suspend your account and report it to the authorities.', flagId: 'threat' },
            { text: '\n\nSincerely,\nBank of America Security Team', flagId: null },
        ],
        flags: {
            sender: { title: '🚩 Fake Sender Address', explanation: 'Look closely: it says "bankofarnerica" (with an "r-n" instead of "m"). Scammers use similar-looking spellings to trick you.' },
            urgency: { title: '🚩 Urgent/Threatening Language', explanation: '"PERMANENTLY CLOSED within 24 hours" is designed to panic you into acting without thinking. Real banks never threaten you like this.' },
            fakeLink: { title: '🚩 Suspicious Link', explanation: 'The link goes to "sketchy-site.com" — NOT bankofamerica.com. Always look at the actual website address.' },
            threat: { title: '🚩 Threatening Legal Action', explanation: 'Threatening to "report to authorities" is a scare tactic. No bank does this over email. This is pure manipulation.' },
        },
        totalFlags: 4,
    }
];

/* ─── UTILS ─── */
function getConfidenceScore() {
    let score = 0;
    const maxScore = tutorials.length * 10 + scamQuestions.length * 5 + scamEmails.length * 10;
    tutorials.forEach(t => {
        const prog = parseInt(localStorage.getItem(`tb-prog-${t.id}`)) || 0;
        score += Math.min(prog, t.steps.length) * (10 / t.steps.length);
    });
    const quizBest = parseInt(localStorage.getItem('tb-quiz-best')) || 0;
    score += quizBest * 5;
    const flagsFound = JSON.parse(localStorage.getItem('tb-flags-found') || '[]');
    score += flagsFound.length * 2.5; // Approx 10 pts for all 4 flags
    return Math.min(Math.round((score / maxScore) * 100), 100);
}

function getConfidenceLevel(pct) {
    if (pct >= 80) return { label: 'Expert', emoji: '🏆' };
    if (pct >= 50) return { label: 'Confident', emoji: '💪' };
    if (pct >= 20) return { label: 'Growing', emoji: '🌱' };
    return { label: 'Beginner', emoji: '👋' };
}

/* ─── COMPONENTS ─── */

function AccessibilityBar({ fontScale, setFontScale, highContrast, setHighContrast }) {
    return (
        <div className="a11y-bar">
            <span>Aa</span>
            <button className="a11y-btn" onClick={() => setFontScale(s => Math.max(0.8, s - 0.1))}><Minus size={14} /></button>
            <span style={{ minWidth: 40, textAlign: 'center' }}>{Math.round(fontScale * 100)}%</span>
            <button className="a11y-btn" onClick={() => setFontScale(s => Math.min(1.5, s + 0.1))}><Plus size={14} /></button>
            <div style={{ width: 1, height: 20, background: 'var(--border)', margin: '0 4px' }} />
            <button className={`a11y-btn ${highContrast ? 'active' : ''}`} onClick={() => setHighContrast(!highContrast)}><Eye size={16} /></button>
            <span className="hide-mobile">Contrast</span>
        </div>
    );
}

function Home() {
    const pct = getConfidenceScore();
    const level = getConfidenceLevel(pct);

    const features = [
        { to: '/learn', icon: BookOpen, title: 'Learn Hub', desc: 'Guided lessons with audio help.', color: 'var(--warm)', bg: 'var(--orange-bg)' },
        { to: '/ask', icon: MessageSquare, title: 'Ask Buddy', desc: 'Patient AI to answer anything.', color: 'var(--teal)', bg: 'var(--teal-bg)' },
        { to: '/scam-shield', icon: ShieldAlert, title: 'Scam Shield', desc: 'Real tools to stay safe.', color: 'var(--red)', bg: 'var(--red-bg)' },
        { to: '/resources', icon: Heart, title: 'Resources', desc: 'Contacts & helpful sites.', color: 'var(--purple)', bg: 'var(--purple-bg)' },
    ];

    return (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <div className="hero">
                <div className="hero-badge"><Zap size={14} /> Building Digital Confidence</div>
                <div className="flex items-center justify-between flex-wrap gap-6">
                    <div style={{ flex: '1 1 300px' }}>
                        <h1>Technology can be <br />simple for everyone.</h1>
                        <p className="mt-4" style={{ opacity: 0.9, fontSize: '1.2em' }}>Learn at your own pace, ask questions without worry, and stay safely connected to your family.</p>
                    </div>
                    <div className="gauge-wrap">
                        <div className="gauge-ring" style={{ '--pct': pct }}>
                            <div className="gauge-inner">
                                <div className="gauge-num">{pct}%</div>
                                <div className="gauge-label">Score</div>
                            </div>
                        </div>
                        <div className="badge badge-orange" style={{ padding: '8px 16px', fontSize: 14 }}>{level.emoji} {level.label} Level</div>
                    </div>
                </div>
            </div>

            <div className="grid grid-2">
                {features.map(f => (
                    <Link key={f.to} to={f.to} className="card card-hover flex gap-6 items-center">
                        <div className="icon-box" style={{ background: f.bg, color: f.color }}><f.icon size={28} /></div>
                        <div>
                            <h3 style={{ margin: 0 }}>{f.title}</h3>
                            <p className="tx-2" style={{ marginTop: 4 }}>{f.desc}</p>
                        </div>
                    </Link>
                ))}
            </div>

            <div className="card mt-6 flex items-center justify-center gap-6 flex-wrap" style={{ padding: '24px 32px' }}>
                <div className="flex items-center gap-2"><Lock size={18} color="var(--teal)" /><span style={{ fontWeight: 600 }}>Private</span></div>
                <div className="flex items-center gap-2"><Users size={18} color="var(--warm)" /><span style={{ fontWeight: 600 }}>Senior Friendly</span></div>
                <div className="flex items-center gap-2"><Star size={18} color="var(--gold)" /><span style={{ fontWeight: 600 }}>100% Free</span></div>
            </div>
        </motion.div>
    );
}

function Learn() {
    const [, setTrigger] = useState(0);
    useEffect(() => { setTrigger(v => v + 1); }, []);

    return (
        <div className="grid grid-2">
            {tutorials.map(t => {
                const prog = parseInt(localStorage.getItem(`tb-prog-${t.id}`)) || 0;
                const pPct = Math.min((prog / t.steps.length) * 100, 100);
                return (
                    <Link key={t.id} to={`/learn/${t.id}`} className="card card-hover">
                        <div className="flex justify-between items-center mb-4">
                            <span style={{ fontSize: 32 }}>{t.emoji}</span>
                            <span className="badge badge-orange">{prog >= t.steps.length ? 'Finished' : `Step ${prog + 1}`}</span>
                        </div>
                        <h3>{t.title}</h3>
                        <p className="tx-2 mb-6">{t.desc}</p>
                        <div className="progress-track"><div className="progress-fill" style={{ width: `${pPct}%` }} /></div>
                        <button className="btn btn-secondary w-full mt-6">Continue <ChevronRight size={18} /></button>
                    </Link>
                );
            })}
        </div>
    );
}

function TutorialView() {
    const { id } = useParams();
    const navigate = useNavigate();
    const tut = tutorials.find(t => t.id === id);
    const [step, setStep] = useState(0);
    const [speaking, setSpeaking] = useState(false);

    useEffect(() => {
        const saved = parseInt(localStorage.getItem(`tb-prog-${id}`)) || 0;
        setStep(Math.min(saved, tut?.steps.length - 1 || 0));
    }, [id, tut]);

    if (!tut) return <div className="card">Tutorial not found</div>;

    const readAloud = (text) => {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 1.0;
        utter.onstart = () => setSpeaking(true);
        utter.onend = () => setSpeaking(false);
        window.speechSynthesis.speak(utter);
    };

    const stopReading = () => {
        window.speechSynthesis.cancel();
        setSpeaking(false);
    };

    const handleNext = () => {
        const next = step + 1;
        localStorage.setItem(`tb-prog-${id}`, next);
        if (next < tut.steps.length) setStep(next);
        else navigate('/learn');
        stopReading();
    };

    const sData = tut.steps[step];

    return (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <Link to="/learn" className="btn btn-ghost mb-6" style={{ minHeight: 40, padding: '8px 16px' }}><ChevronLeft size={18} /> Back</Link>
            <div className="card">
                <div className="flex justify-between items-start mb-6">
                    <div>
                        <div className="flex items-center gap-3">
                            <h2 style={{ margin: 0 }}>{sData.title}</h2>
                            <button className="btn-read-aloud" onClick={() => speaking ? stopReading() : readAloud(sData.title + '. ' + sData.body)}>
                                {speaking ? <VolumeX size={18} /> : <Volume2 size={18} />}
                                {speaking ? 'Stop' : 'Read Aloud'}
                            </button>
                        </div>
                        <p className="tx-3 mt-1">Lesson: {tut.title}</p>
                    </div>
                    <div className="badge badge-orange">Step {step + 1} of {tut.steps.length}</div>
                </div>

                <div className="progress-track mb-6" style={{ height: 6 }}><div className="progress-fill" style={{ width: `${((step + 1) / tut.steps.length) * 100}%` }} /></div>

                <div className="step-dots">
                    {tut.steps.map((_, i) => <div key={i} className={`step-dot ${i === step ? 'active' : i < step ? 'done' : ''}`} />)}
                </div>

                <div className="mt-8" style={{ fontSize: '1.25em', lineHeight: 1.8 }}>{sData.body}</div>

                {sData.tip && (
                    <div className="mt-8" style={{ background: 'var(--orange-bg)', padding: 20, borderRadius: 'var(--r-md)', borderLeft: '4px solid var(--warm)' }}>
                        <strong>💡 Tip:</strong> {sData.tip}
                    </div>
                )}
            </div>

            <div className="flex gap-4 mt-8">
                <button className="btn btn-secondary w-full" disabled={step === 0} onClick={() => { setStep(s => s - 1); stopReading(); }}><ChevronLeft size={20} /> Back</button>
                <button className="btn btn-primary w-full" onClick={handleNext}>{step === tut.steps.length - 1 ? 'Finish Lesson' : 'Next Step'} <ChevronRight size={20} /></button>
            </div>
        </motion.div>
    );
}

function AskBuddy() {
    const [msgs, setMsgs] = useState([{ role: 'model', text: 'Hello! I am TechBuddy. How can I help you today? I can explain anything from email to smartphones in simple steps.' }]);
    const [inp, setInp] = useState('');
    const [busy, setBusy] = useState(false);
    const endRef = useRef(null);
    let chat = useRef(null);

    useEffect(() => {
        if (API_KEY) {
            const genAI = new GoogleGenerativeAI(API_KEY);
            const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
            chat.current = model.startChat({
                history: [{ role: 'user', parts: [{ text: SYSTEM_PROMPT }] }, { role: 'model', parts: [{ text: 'I am ready.' }] }],
                generationConfig: { maxOutputTokens: 500 }
            });
        }
    }, []);

    useEffect(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), [msgs, busy]);

    const send = async (txt = inp) => {
        if (!txt.trim() || busy) return;
        const userTxt = txt.trim();
        setMsgs(p => [...p, { role: 'user', text: userTxt }]);
        setInp('');
        setBusy(true);

        if (chat.current) {
            try {
                const res = await chat.current.sendMessage(userTxt);
                setMsgs(p => [...p, { role: 'model', text: res.response.text() }]);
            } catch { setMsgs(p => [...p, { role: 'model', text: 'Sorry, I hit a snag. Try again?' }]); }
        } else {
            setTimeout(() => {
                const f = ["Great question! Technology is just like learning a new recipe.", "I can help with that. Let's take it slow.", "Safety first! Never share your personal info online."];
                setMsgs(p => [...p, { role: 'model', text: f[Math.floor(Math.random() * f.length)] }]);
                setBusy(false);
            }, 1500);
            return;
        }
        setBusy(false);
    };

    return (
        <div className="chat-container">
            <div className="chat-header">
                <div className="chat-avatar"><Bot size={22} /></div>
                <div><strong>TechBuddy AI</strong><br /><small className="tx-2">{API_KEY ? 'Connected' : 'Demo Mode'}</small></div>
            </div>
            <div className="chat-messages">
                {msgs.map((m, i) => (
                    <div key={i} className="flex mb-4" style={{ justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
                        <div className={`chat-msg ${m.role === 'model' ? 'chat-ai' : 'chat-user'}`}>{m.text}</div>
                    </div>
                ))}
                {busy && <div className="chat-msg chat-ai"><div className="typing-dots"><span /><span /><span /></div></div>}
                <div ref={endRef} />
            </div>
            <div style={{ padding: '0 20px 10px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {['What is WiFi?', 'Is this safe?', 'How to text?'].map(s => <button key={s} className="chip" onClick={() => send(s)}>{s}</button>)}
            </div>
            <form className="chat-input-bar flex gap-3" onSubmit={e => { e.preventDefault(); send(); }}>
                <input value={inp} onChange={e => setInp(e.target.value)} placeholder="Ask anything..." disabled={busy} />
                <button type="submit" className="btn btn-accent" disabled={busy || !inp.trim()}><Send size={20} /></button>
            </form>
        </div>
    );
}

function EmailDissector() {
    const [foundFlags, setFoundFlags] = useState(() => JSON.parse(localStorage.getItem('tb-flags-found') || '[]'));
    const [lastFlag, setLastFlag] = useState(null);
    const email = scamEmails[0];

    const handleFlag = (id) => {
        if (foundFlags.includes(id)) { setLastFlag(id); return; }
        const next = [...foundFlags, id];
        setFoundFlags(next);
        setLastFlag(id);
        localStorage.setItem('tb-flags-found', JSON.stringify(next));
    };

    return (
        <div className="mt-4">
            <div className="flex justify-between items-center mb-6">
                <h3>🚨 Spot the Red Flags</h3>
                <span className="badge badge-orange">🚩 {foundFlags.length} of {email.totalFlags} Found</span>
            </div>

            <div className="email-sim">
                <div className="email-sim-toolbar">
                    <div className="flex gap-1.5"><div className="email-sim-dot" style={{ background: '#FF5F56' }} /><div className="email-sim-dot" style={{ background: '#FFBD2E' }} /><div className="email-sim-dot" style={{ background: '#27C93F' }} /></div>
                    <span style={{ marginLeft: 10 }}>Inbound Message — Protected</span>
                </div>
                <div className="email-sim-body">
                    <div className="email-field">
                        <span className="email-field-label">From:</span>
                        <span className={`red-flag-spot ${foundFlags.includes('sender') ? 'found' : ''}`} onClick={() => handleFlag('sender')}>{email.from}</span>
                    </div>
                    <div className="email-field"><span className="email-field-label">To:</span> {email.to}</div>
                    <div className="email-field"><span className="email-field-label">Subject:</span> {email.subject}</div>
                    <div className="email-content">
                        {email.body.map((b, i) => b.flagId ?
                            <span key={i} className={`red-flag-spot ${foundFlags.includes(b.flagId) ? 'found' : ''}`} onClick={() => handleFlag(b.flagId)}>{b.text}</span> :
                            <span key={i}>{b.text}</span>
                        )}
                    </div>
                </div>
            </div>

            <AnimatePresence>
                {lastFlag && (
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flag-popup" key={lastFlag}>
                        <div className="flex justify-between items-start">
                            <h4 style={{ color: 'var(--red)', margin: 0 }}>{email.flags[lastFlag].title}</h4>
                            <button className="btn-icon" style={{ width: 24, height: 24, background: 'transparent' }} onClick={() => setLastFlag(null)}><XCircle size={18} /></button>
                        </div>
                        <p className="mt-2 mb-0" style={{ fontSize: '0.95em' }}>{email.flags[lastFlag].explanation}</p>
                    </motion.div>
                )}
            </AnimatePresence>

            {foundFlags.length === email.totalFlags && (
                <motion.div className="card mt-6 text-center" style={{ background: 'var(--green-bg)', borderColor: 'var(--green)' }} initial={{ scale: 0.9 }} animate={{ scale: 1 }}>
                    <Trophy size={48} color="var(--green)" style={{ marginBottom: 16 }} />
                    <h2>Excellent Detective Work!</h2>
                    <p>You found all {email.totalFlags} red flags. You are now much safer from real-world email scams.</p>
                </motion.div>
            )}
        </div>
    );
}

function ScamShield() {
    const [tab, setTab] = useState('dissector'); // prioritising dissector as killer feature
    const [qIdx, setQIdx] = useState(0);
    const [score, setScore] = useState(0);
    const [sel, setSel] = useState(null);
    const [showRes, setShowRes] = useState(false);

    const ans = (idx) => {
        if (sel !== null) return;
        setSel(idx);
        if (idx === scamQuestions[qIdx].correct) setScore(s => s + 1);
    };

    const nextQ = () => {
        setSel(null);
        if (qIdx < scamQuestions.length - 1) setQIdx(qIdx + 1);
        else {
            setShowRes(true);
            const best = parseInt(localStorage.getItem('tb-quiz-best')) || 0;
            localStorage.setItem('tb-quiz-best', Math.max(score + (sel === scamQuestions[qIdx].correct ? 1 : 0), best));
        }
    };

    return (
        <div>
            <div className="flex gap-2 mb-8 bg-3 p-1 rounded-md" style={{ background: 'var(--bg-3)', padding: 6, borderRadius: 12, width: 'fit-content', margin: '0 auto 32px' }}>
                <button className={`btn ${tab === 'dissector' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab('dissector')} style={{ minHeight: 40, padding: '8px 20px' }}><MailWarning size={18} /> Email Inspector</button>
                <button className={`btn ${tab === 'quiz' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab('quiz')} style={{ minHeight: 40, padding: '8px 20px' }}><ShieldAlert size={18} /> Safety Quiz</button>
            </div>

            {tab === 'dissector' ? <EmailDissector /> : (
                <div className="card max-width-600" style={{ maxWidth: 600, margin: '0 auto' }}>
                    {showRes ? (
                        <div className="text-center">
                            <Trophy size={60} color="var(--gold)" className="float" />
                            <h2>{score} / {scamQuestions.length} Correct</h2>
                            <p className="tx-2 mt-4">Great practice! Keep learning to stay ahead of scammers.</p>
                            <button className="btn btn-primary mt-6" onClick={() => { setQIdx(0); setScore(0); setSel(null); setShowRes(false); }}>Try Again</button>
                        </div>
                    ) : (
                        <>
                            <div className="flex justify-between mb-4"><span className="badge badge-orange">Question {qIdx + 1}</span> <strong>Score: {score}</strong></div>
                            <p style={{ fontSize: '1.2em', fontWeight: 600 }}>{scamQuestions[qIdx].q}</p>
                            <div className="grid mt-6 gap-3">
                                {scamQuestions[qIdx].options.map((o, i) => {
                                    let c = '';
                                    if (sel !== null) {
                                        if (i === scamQuestions[qIdx].correct) c = 'correct';
                                        else if (i === sel) c = 'wrong';
                                        else c = 'disabled';
                                    }
                                    return <button key={i} className={`quiz-option ${c}`} onClick={() => ans(i)}>{o}</button>
                                })}
                            </div>
                            {sel !== null && (
                                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-6">
                                    <div style={{ padding: 20, background: sel === scamQuestions[qIdx].correct ? 'var(--green-bg)' : 'var(--red-bg)', borderRadius: 12, borderLeft: `4px solid ${sel === scamQuestions[qIdx].correct ? 'green' : 'red'}` }}>
                                        <p style={{ margin: 0 }}>{scamQuestions[qIdx].explanation}</p>
                                    </div>
                                    <button className="btn btn-primary w-full mt-4" onClick={nextQ}>Next Question</button>
                                </motion.div>
                            )}
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

function Resources() {
    const links = [
        { title: 'GenLink Austin', desc: 'Local nonprofit helping seniors with tech.', icon: Heart, url: 'https://www.genlinkaustin.org' },
        { title: 'AARP Tech', desc: 'Official guides for modern tools.', icon: ShieldCheck, url: 'https://www.aarp.org' },
        { title: 'Senior Planet', desc: 'Online classes for learning new skills.', icon: Globe, url: 'https://seniorplanet.org' }
    ];
    return (
        <>
            <div className="emergency-card mb-8">
                <h3 style={{ color: 'var(--red)', display: 'flex', alignItems: 'center', gap: 10 }}><Phone /> Sudden Tech Issue?</h3>
                <p className="mt-4">If someone is asking for money or you see a scary message:</p>
                <ul className="mt-2" style={{ paddingLeft: 24, lineHeight: 2 }}>
                    <li>Hang up or close the screen immediately.</li>
                    <li>Call a family member or friend you trust.</li>
                    <li>Never share your bank details or passwords.</li>
                </ul>
            </div>
            <div className="grid grid-2">
                {links.map((l, i) => (
                    <a key={i} href={l.url} target="_blank" rel="noreferrer" className="card card-hover flex gap-4 items-center">
                        <l.icon size={24} color="var(--warm)" />
                        <div><strong>{l.title}</strong><br /><small className="tx-2">{l.desc}</small></div>
                    </a>
                ))}
            </div>
        </>
    );
}

export default function App() {
    const [theme, setTheme] = useState(() => localStorage.getItem('tb-theme') || 'light');
    const [fontScale, setFontScale] = useState(() => parseFloat(localStorage.getItem('tb-font-scale')) || 1);
    const [highContrast, setHighContrast] = useState(() => localStorage.getItem('tb-contrast') === 'true');
    const loc = useLocation();

    useEffect(() => { document.documentElement.setAttribute('data-theme', theme); localStorage.setItem('tb-theme', theme); }, [theme]);
    useEffect(() => { document.documentElement.style.setProperty('--font-scale', fontScale); localStorage.setItem('tb-font-scale', fontScale); }, [fontScale]);
    useEffect(() => { document.documentElement.setAttribute('data-contrast', highContrast ? 'high' : 'normal'); localStorage.setItem('tb-contrast', highContrast); }, [highContrast]);

    const nav = [
        { to: '/', label: 'Home', icon: Home },
        { to: '/learn', label: 'Learn', icon: BookOpen },
        { to: '/ask', label: 'Ask Buddy', icon: MessageSquare },
        { to: '/scam-shield', label: 'Scam Shield', icon: ShieldAlert },
        { to: '/resources', label: 'Safety', icon: Heart },
    ];

    return (
        <div className="app-root" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
            <AccessibilityBar fontScale={fontScale} setFontScale={setFontScale} highContrast={highContrast} setHighContrast={setHighContrast} />

            <nav className="glass-nav">
                <div className="nav-inner">
                    <Link to="/" className="flex items-center gap-3">
                        <div style={{ background: 'var(--hero-grad)', padding: 8, borderRadius: 12, color: '#fff' }}><ShieldCheck size={24} /></div>
                        <span style={{ fontSize: '1.4em', fontWeight: 800, fontFamily: 'Lora', background: 'var(--hero-grad)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>TechBuddy</span>
                    </Link>
                    <div className="nav-links hide-mobile">
                        {nav.map(n => <Link key={n.to} to={n.to} className={`nav-link ${loc.pathname === n.to ? 'active' : ''}`}>{n.label}</Link>)}
                    </div>
                    <button className="btn-icon" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} style={{ borderRadius: 12 }}>
                        {theme === 'light' ? <Moon size={20} /> : <Sun size={20} color="var(--warm)" />}
                    </button>
                </div>
            </nav>

            {/* Mobile Bottom Nav */}
            <div className="show-mobile" style={{ display: 'none', position: 'fixed', bottom: 0, left: 0, right: 0, background: 'var(--glass)', borderTop: '1px solid var(--border)', zIndex: 100, padding: '10px 0', justifyContent: 'space-around' }}>
                {nav.map(n => <Link key={n.to} to={n.to} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', fontSize: 10, color: loc.pathname === n.to ? 'var(--warm)' : 'var(--tx-2)' }}><n.icon size={20} /><span style={{ marginTop: 4 }}>{n.label}</span></Link>)}
            </div>

            <main className="container" style={{ flex: 1, paddingBottom: 100 }}>
                <AnimatePresence mode="wait">
                    <Routes location={loc} key={loc.pathname}>
                        <Route path="/" element={<Home />} />
                        <Route path="/learn" element={<Learn />} />
                        <Route path="/learn/:id" element={<TutorialView />} />
                        <Route path="/ask" element={<AskBuddy />} />
                        <Route path="/scam-shield" element={<ScamShield />} />
                        <Route path="/resources" element={<Resources />} />
                    </Routes>
                </AnimatePresence>
            </main>

            <footer className="footer hide-mobile">
                <p>Made with <Heart size={14} color="var(--coral)" style={{ display: 'inline' }} /> for senior citizens everywhere.</p>
                <p className="tx-3 mt-2">GenLink Hacks 2026 Submission</p>
            </footer>
        </div>
    );
}
