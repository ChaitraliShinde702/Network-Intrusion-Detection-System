import React, { useState, useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import { Network, Lock, User, AlertCircle } from 'lucide-react';

// Public self-registration was removed — admins create accounts via the
// Admin Panel. This component now only handles login.
const Login = () => {
    const { login } = useContext(AuthContext);
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        try {
            await login(username, password);
        } catch (err) {
            setError(err.response?.data?.message || err.response?.data || "Authentication failed.");
        }
    };

    const inputRowStyle = { display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.05)', padding: '10px 15px', borderRadius: '8px' };
    const inputStyle = { background: 'transparent', border: 'none', color: '#fff', outline: 'none', width: '100%' };
    const iconStyle = { color: 'var(--text-muted)', marginRight: '10px' };

    return (
        <div style={{ display: 'flex', height: '100vh', width: '100vw', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--bg-dark)' }}>
            <div className="glass-panel" style={{ padding: '40px', width: '100%', maxWidth: '420px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div style={{ textAlign: 'center', marginBottom: '10px' }}>
                    <Network size={48} className="text-gradient" style={{ margin: '0 auto', marginBottom: '10px' }} />
                    <h2 className="text-gradient">NexusShield Secure Access</h2>
                    <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginTop: '5px' }}>
                        Login to your threat dashboard
                    </p>
                </div>

                {error && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: 'rgba(255, 59, 48, 0.1)', color: 'var(--critical)', padding: '10px', borderRadius: '8px' }}>
                        <AlertCircle size={20} />
                        <span style={{ fontSize: '14px' }}>{error}</span>
                    </div>
                )}

                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={inputRowStyle}>
                        <User size={20} style={iconStyle} />
                        <input type="text" placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)} style={inputStyle} required />
                    </div>

                    <div style={inputRowStyle}>
                        <Lock size={20} style={iconStyle} />
                        <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} style={inputStyle} required />
                    </div>

                    <button type="submit" style={{
                        background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                        color: '#fff', padding: '12px', border: 'none', borderRadius: '8px',
                        cursor: 'pointer', fontWeight: 'bold', marginTop: '8px', fontSize: '14px'
                    }}>
                        System Login
                    </button>
                </form>

                <p style={{ color: 'var(--text-muted)', fontSize: '12px', textAlign: 'center', marginTop: '5px' }}>
                    Need an account? Contact your administrator.
                </p>
            </div>
        </div>
    );
};

export default Login;
