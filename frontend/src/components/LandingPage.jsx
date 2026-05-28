import React, { useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { Shield, Zap, BarChart3, Settings, Globe, Lock, ArrowRight } from 'lucide-react';

const features = [
    { icon: <Shield size={32} />, title: 'Real-Time Detection', desc: 'Monitor network threats as they happen with live WebSocket streaming and instant anomaly flagging.' },
    { icon: <Zap size={32} />, title: 'Dynamic Rule Engine', desc: 'Create, edit, and toggle detection rules from the browser — zero code changes needed.' },
    { icon: <BarChart3 size={32} />, title: 'Deep Analytics', desc: 'Visualize attack patterns with severity charts, threat actor rankings, and volume timelines.' },
    { icon: <Globe size={32} />, title: 'Multi-Client Support', desc: 'Deploy lightweight Python agents on any machine. Each client gets their own isolated dashboard.' },
    { icon: <Lock size={32} />, title: 'Enterprise Security', desc: 'BCrypt hashing, JWT with HTTP-only cookies, CSRF protection, and role-based access control.' },
    { icon: <Settings size={32} />, title: 'Admin Control', desc: 'Full user management panel. View, enable, disable, or promote any registered client.' },
];

const steps = [
    { num: '01', title: 'Deploy Agent', desc: 'Install our lightweight Python agent on the target machine or server you want to monitor.' },
    { num: '02', title: 'Capture Traffic', desc: 'The agent captures live network packets and streams them to the NIDS central server.' },
    { num: '03', title: 'Detect Threats', desc: 'Our rule engine inspects every packet against configurable detection signatures in real time.' },
    { num: '04', title: 'Act on Insights', desc: 'View alerts, analyze patterns, and respond to threats from a single unified dashboard.' },
];

const LandingPage = () => {
    const { user } = useContext(AuthContext);
    const navigate = useNavigate();

    return (
        <div style={{ minHeight: '100vh', overflowY: 'auto' }}>

            {/* Navbar */}
            <nav style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '20px 60px', borderBottom: '1px solid rgba(255,255,255,0.05)'
            }}>
                <h1 className="text-gradient" style={{ fontSize: '22px', letterSpacing: '1px' }}>NexusShield</h1>
                <div style={{ display: 'flex', gap: '12px' }}>
                    {user ? (
                        <button onClick={() => navigate('/dashboard')} style={{
                            background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                            border: 'none', color: '#fff', padding: '10px 24px', borderRadius: '8px',
                            cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px'
                        }}>Go to Dashboard <ArrowRight size={16} /></button>
                    ) : (
                        <>
                            <button onClick={() => navigate('/login')} style={{
                                background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
                                color: '#fff', padding: '10px 24px', borderRadius: '8px', cursor: 'pointer', fontWeight: 500
                            }}>Login</button>
                            <button onClick={() => navigate('/login')} style={{
                                background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                                border: 'none', color: '#fff', padding: '10px 24px', borderRadius: '8px',
                                cursor: 'pointer', fontWeight: 600
                            }}>Get Started</button>
                        </>
                    )}
                </div>
            </nav>

            {/* Hero Section */}
            <section style={{ textAlign: 'center', padding: '100px 60px 60px' }}>
                <div style={{
                    display: 'inline-block', background: 'rgba(0,229,255,0.1)', border: '1px solid rgba(0,229,255,0.2)',
                    borderRadius: '20px', padding: '6px 16px', fontSize: '13px', color: 'var(--accent-blue)', marginBottom: '24px'
                }}>
                    🛡️ Network Intrusion Detection System
                </div>
                <h1 style={{ fontSize: '52px', fontWeight: 700, lineHeight: 1.2, maxWidth: '700px', margin: '0 auto 24px' }}>
                    <span className="text-gradient">Detect Threats</span> Before
                    <br />They Reach Your Network
                </h1>
                <p style={{ color: 'var(--text-muted)', fontSize: '18px', maxWidth: '580px', margin: '0 auto 40px', lineHeight: 1.6 }}>
                    Real-time network monitoring powered by a dynamic rule engine. Deploy agents on any machine
                    and get instant visibility into every packet crossing your infrastructure.
                </p>
                <div style={{ display: 'flex', gap: '16px', justifyContent: 'center' }}>
                    <button onClick={() => navigate(user ? '/dashboard' : '/login')} style={{
                        background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                        border: 'none', color: '#fff', padding: '14px 32px', borderRadius: '10px',
                        cursor: 'pointer', fontWeight: 600, fontSize: '15px', display: 'flex', alignItems: 'center', gap: '8px'
                    }}>Start Monitoring <ArrowRight size={18} /></button>
                </div>
            </section>

            {/* Features Grid */}
            <section style={{ padding: '60px 60px 80px' }}>
                <h2 style={{ textAlign: 'center', marginBottom: '10px' }} className="text-gradient">Platform Features</h2>
                <p style={{ textAlign: 'center', color: 'var(--text-muted)', marginBottom: '50px', fontSize: '15px' }}>
                    Everything you need to protect your network infrastructure
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '24px', maxWidth: '1000px', margin: '0 auto' }}>
                    {features.map((f, i) => (
                        <div key={i} className="glass-panel" style={{
                            padding: '32px', display: 'flex', flexDirection: 'column', gap: '16px',
                            transition: 'transform 0.2s, box-shadow 0.2s', cursor: 'default'
                        }}
                        onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.boxShadow = '0 16px 48px rgba(0,229,255,0.1)'; }}
                        onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = ''; }}
                        >
                            <div style={{ color: 'var(--accent-blue)' }}>{f.icon}</div>
                            <h3 style={{ fontSize: '18px', fontWeight: 600 }}>{f.title}</h3>
                            <p style={{ color: 'var(--text-muted)', fontSize: '14px', lineHeight: 1.6 }}>{f.desc}</p>
                        </div>
                    ))}
                </div>
            </section>

            {/* How It Works */}
            <section style={{ padding: '60px 60px 100px', background: 'rgba(0,0,0,0.2)' }}>
                <h2 style={{ textAlign: 'center', marginBottom: '10px' }} className="text-gradient">How It Works</h2>
                <p style={{ textAlign: 'center', color: 'var(--text-muted)', marginBottom: '50px', fontSize: '15px' }}>
                    Four simple steps to secure your network
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '32px', maxWidth: '1000px', margin: '0 auto' }}>
                    {steps.map((s, i) => (
                        <div key={i} style={{ textAlign: 'center' }}>
                            <div style={{
                                width: '60px', height: '60px', borderRadius: '50%',
                                background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                margin: '0 auto 20px', fontSize: '20px', fontWeight: 700
                            }}>{s.num}</div>
                            <h4 style={{ marginBottom: '8px', fontSize: '16px' }}>{s.title}</h4>
                            <p style={{ color: 'var(--text-muted)', fontSize: '13px', lineHeight: 1.6 }}>{s.desc}</p>
                        </div>
                    ))}
                </div>
            </section>

            {/* Footer */}
            <footer style={{ textAlign: 'center', padding: '30px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>© 2026 NexusShield — Network Intrusion Detection System. Built for MCA Capstone.</p>
            </footer>
        </div>
    );
};

export default LandingPage;
