import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Users, ToggleLeft, ToggleRight, Trash2, ShieldCheck, ShieldOff, Key, Search, Eye, UserPlus, RefreshCw, KeyRound, X } from 'lucide-react';

const AdminPanel = () => {
    const [users, setUsers] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [feedback, setFeedback] = useState(null);
    const [showCreate, setShowCreate] = useState(false);
    const [newUser, setNewUser] = useState({ username: '', password: '', email: '', organization: '', role: 'USER' });
    const [creating, setCreating] = useState(false);
    const navigate = useNavigate();

    const fetchUsers = async () => {
        try {
            const res = await axios.get('/api/admin/users');
            setUsers(res.data);
        } catch (err) {
            console.error('Failed to fetch users', err);
        }
    };

    useEffect(() => { fetchUsers(); }, []);

    const showFeedback = (message, type = 'success') => {
        setFeedback({ message, type });
        setTimeout(() => setFeedback(null), 3000);
    };

    const handleToggle = async (user) => {
        try {
            await axios.patch(`/api/admin/users/${user.id}/toggle`);
            showFeedback(`${user.username} ${user.enabled ? 'disabled' : 'enabled'}.`);
            fetchUsers();
        } catch (err) {
            showFeedback('Failed to toggle user.', 'error');
        }
    };

    const handleRoleChange = async (user) => {
        const newRole = user.role === 'ADMIN' ? 'USER' : 'ADMIN';
        if (!confirm(`${newRole === 'ADMIN' ? 'Promote' : 'Demote'} ${user.username} to ${newRole}?`)) return;
        try {
            await axios.put(`/api/admin/users/${user.id}`, { role: newRole });
            showFeedback(`${user.username} is now ${newRole}.`);
            fetchUsers();
        } catch (err) {
            showFeedback('Failed to update role.', 'error');
        }
    };

    const handleDelete = async (user) => {
        if (!confirm(`Permanently delete ${user.username}? This cannot be undone.`)) return;
        try {
            await axios.delete(`/api/admin/users/${user.id}`);
            showFeedback(`${user.username} deleted.`);
            fetchUsers();
        } catch (err) {
            showFeedback('Failed to delete user.', 'error');
        }
    };

    const handleCreate = async (e) => {
        e?.preventDefault?.();
        if (!newUser.username || !newUser.password) {
            showFeedback('Username and password are required.', 'error');
            return;
        }
        setCreating(true);
        try {
            await axios.post('/api/admin/users', newUser);
            showFeedback(`${newUser.username} created.`);
            setShowCreate(false);
            setNewUser({ username: '', password: '', email: '', organization: '', role: 'USER' });
            fetchUsers();
        } catch (err) {
            showFeedback(err.response?.data?.error || 'Failed to create user.', 'error');
        } finally {
            setCreating(false);
        }
    };

    const handleResetPassword = async (user) => {
        const pwd = prompt(`Enter a NEW password for ${user.username}:`);
        if (!pwd) return;
        try {
            await axios.post(`/api/admin/users/${user.id}/reset-password`, { password: pwd });
            showFeedback(`Password reset for ${user.username}.`);
        } catch {
            showFeedback('Failed to reset password.', 'error');
        }
    };

    const handleRegenerateKey = async (user) => {
        if (!confirm(`Regenerate API key for ${user.username}? Their running agent will stop posting until reconfigured.`)) return;
        try {
            const res = await axios.post(`/api/admin/users/${user.id}/regenerate-key`);
            showFeedback(`New API key: ${res.data.apiKey}`);
            fetchUsers();
        } catch {
            showFeedback('Failed to regenerate key.', 'error');
        }
    };

    const filtered = users.filter(u =>
        u.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (u.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (u.organization || '').toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div style={{ padding: '20px', height: '100%', overflowY: 'auto' }} className="animate-fade-in">

            {feedback && (
                <div style={{
                    position: 'fixed', top: '20px', right: '20px', zIndex: 9999,
                    background: feedback.type === 'error' ? 'rgba(239,68,68,0.9)' : 'rgba(16,185,129,0.9)',
                    color: '#fff', padding: '14px 24px', borderRadius: '10px',
                    boxShadow: '0 8px 32px rgba(0,0,0,0.4)', fontSize: '14px', fontWeight: 500,
                    animation: 'fadeIn 0.3s ease-out'
                }}>
                    {feedback.message}
                </div>
            )}

            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px' }}>
                <div>
                    <h2 className="text-gradient" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <Users size={28} /> User Management
                    </h2>
                    <p style={{ color: 'var(--text-muted)', margin: '5px 0 0 0' }}>
                        Manage all registered clients and their access levels.
                    </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                        display: 'flex', alignItems: 'center', gap: '8px',
                        background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
                        padding: '8px 16px', borderRadius: '8px', width: '260px'
                    }}>
                        <Search size={16} style={{ color: 'var(--text-muted)' }} />
                        <input
                            type="text"
                            placeholder="Search users..."
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            style={{ background: 'transparent', border: 'none', color: '#fff', outline: 'none', width: '100%', fontSize: '14px' }}
                        />
                    </div>
                    <button onClick={() => setShowCreate(true)} style={{
                        background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                        border: 'none', color: '#fff', padding: '8px 14px', borderRadius: '8px',
                        display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: 600, fontSize: '13px'
                    }}>
                        <UserPlus size={16} /> Create User
                    </button>
                </div>
            </div>

            {/* Create User modal */}
            {showCreate && (
                <div style={{
                    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
                    zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                    <div className="glass-panel" style={{ width: '460px', padding: '28px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                            <h3 className="text-gradient" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px', fontSize: '20px' }}>
                                <UserPlus size={20} /> Create New User
                            </h3>
                            <button onClick={() => setShowCreate(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                                <X size={20} />
                            </button>
                        </div>
                        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <input required type="text" placeholder="Username" value={newUser.username}
                                onChange={e => setNewUser({ ...newUser, username: e.target.value })}
                                style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '10px 14px', borderRadius: '8px' }} />
                            <input required type="password" placeholder="Password" value={newUser.password}
                                onChange={e => setNewUser({ ...newUser, password: e.target.value })}
                                style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '10px 14px', borderRadius: '8px' }} />
                            <input type="email" placeholder="Email (optional)" value={newUser.email}
                                onChange={e => setNewUser({ ...newUser, email: e.target.value })}
                                style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '10px 14px', borderRadius: '8px' }} />
                            <input type="text" placeholder="Organization (optional)" value={newUser.organization}
                                onChange={e => setNewUser({ ...newUser, organization: e.target.value })}
                                style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '10px 14px', borderRadius: '8px' }} />
                            <select value={newUser.role}
                                onChange={e => setNewUser({ ...newUser, role: e.target.value })}
                                style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '10px 14px', borderRadius: '8px', outline: 'none' }}>
                                <option value="USER">USER</option>
                                <option value="ADMIN">ADMIN</option>
                            </select>
                            <button type="submit" disabled={creating} style={{
                                background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                                border: 'none', color: '#fff', padding: '12px', borderRadius: '8px',
                                fontWeight: 600, cursor: creating ? 'not-allowed' : 'pointer', marginTop: '6px',
                                opacity: creating ? 0.6 : 1
                            }}>
                                {creating ? 'Creating…' : 'Create user'}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* Stats Row */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '24px' }}>
                <div className="glass-panel" style={{ padding: '20px', textAlign: 'center' }}>
                    <div style={{ fontSize: '28px', fontWeight: 700 }} className="text-gradient">{users.length}</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '13px', marginTop: '4px' }}>Total Users</div>
                </div>
                <div className="glass-panel" style={{ padding: '20px', textAlign: 'center' }}>
                    <div style={{ fontSize: '28px', fontWeight: 700, color: '#10b981' }}>{users.filter(u => u.enabled).length}</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '13px', marginTop: '4px' }}>Active</div>
                </div>
                <div className="glass-panel" style={{ padding: '20px', textAlign: 'center' }}>
                    <div style={{ fontSize: '28px', fontWeight: 700, color: 'var(--accent-purple)' }}>{users.filter(u => u.role === 'ADMIN').length}</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '13px', marginTop: '4px' }}>Admins</div>
                </div>
            </div>

            {/* Users Table */}
            <div className="glass-panel" style={{ padding: '0', overflow: 'hidden' }}>
                <table className="glass-table">
                    <thead>
                        <tr>
                            <th>Status</th>
                            <th>Username</th>
                            <th>Email</th>
                            <th>Organization</th>
                            <th>Role</th>
                            <th>API Key</th>
                            <th>Registered</th>
                            <th style={{ textAlign: 'right' }}>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filtered.length === 0 ? (
                            <tr>
                                <td colSpan="8" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '50px' }}>
                                    No users found.
                                </td>
                            </tr>
                        ) : filtered.map(user => (
                            <tr key={user.id} style={{ opacity: user.enabled ? 1 : 0.5 }}>
                                <td>
                                    <button onClick={() => handleToggle(user)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: user.enabled ? '#10b981' : '#6b7280' }}>
                                        {user.enabled ? <ToggleRight size={24} /> : <ToggleLeft size={24} />}
                                    </button>
                                </td>
                                <td style={{ fontWeight: 600 }}>{user.username}</td>
                                <td style={{ color: 'var(--text-muted)' }}>{user.email || '—'}</td>
                                <td style={{ color: 'var(--text-muted)' }}>{user.organization || '—'}</td>
                                <td>
                                    <span style={{
                                        background: user.role === 'ADMIN' ? 'rgba(157,78,221,0.2)' : 'rgba(59,130,246,0.2)',
                                        color: user.role === 'ADMIN' ? 'var(--accent-purple)' : '#3b82f6',
                                        border: `1px solid ${user.role === 'ADMIN' ? 'var(--accent-purple)' : '#3b82f6'}`,
                                        padding: '4px 10px', borderRadius: '4px', fontSize: '12px', fontWeight: 600
                                    }}>
                                        {user.role}
                                    </span>
                                </td>
                                <td>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <Key size={12} style={{ color: 'var(--text-muted)' }} />
                                        <code style={{ fontSize: '11px', color: 'var(--text-muted)', maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'inline-block' }}>
                                            {user.apiKey}
                                        </code>
                                    </div>
                                </td>
                                <td style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
                                    {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}
                                </td>
                                <td style={{ textAlign: 'right' }}>
                                    <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                                        <button onClick={() => navigate(`/admin/users/${user.id}`)} title="View Dashboard"
                                            style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.2)', color: '#10b981', padding: '6px 10px', borderRadius: '6px', cursor: 'pointer' }}>
                                            <Eye size={14} />
                                        </button>
                                        <button onClick={() => handleRoleChange(user)} title={user.role === 'ADMIN' ? 'Demote to User' : 'Promote to Admin'}
                                            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--accent-purple)', padding: '6px 10px', borderRadius: '6px', cursor: 'pointer' }}>
                                            {user.role === 'ADMIN' ? <ShieldOff size={14} /> : <ShieldCheck size={14} />}
                                        </button>
                                        <button onClick={() => handleResetPassword(user)} title="Reset password"
                                            style={{ background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.2)', color: '#3b82f6', padding: '6px 10px', borderRadius: '6px', cursor: 'pointer' }}>
                                            <KeyRound size={14} />
                                        </button>
                                        <button onClick={() => handleRegenerateKey(user)} title="Regenerate API key"
                                            style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.2)', color: '#f59e0b', padding: '6px 10px', borderRadius: '6px', cursor: 'pointer' }}>
                                            <RefreshCw size={14} />
                                        </button>
                                        <button onClick={() => handleDelete(user)} title="Delete user"
                                            style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', color: '#ef4444', padding: '6px 10px', borderRadius: '6px', cursor: 'pointer' }}>
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default AdminPanel;
