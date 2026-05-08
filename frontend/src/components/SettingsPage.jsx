import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Settings, Plus, Pencil, Trash2, ToggleLeft, ToggleRight, X, Save, Shield } from 'lucide-react';

const SEVERITY_OPTIONS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
const SEVERITY_COLORS = { CRITICAL: '#ef4444', HIGH: '#f97316', MEDIUM: '#eab308', LOW: '#3b82f6' };

const emptyRule = { name: '', description: '', protocol: '', port: '', minLength: '', maxLength: '', severity: 'HIGH', enabled: true };

const SettingsPage = () => {
    const [rules, setRules] = useState([]);
    const [showModal, setShowModal] = useState(false);
    const [editingRule, setEditingRule] = useState(null);
    const [formData, setFormData] = useState({ ...emptyRule });
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState(null);

    const fetchRules = async () => {
        try {
            const res = await axios.get('/api/rules');
            setRules(res.data);
        } catch (err) {
            console.error('Failed to fetch rules', err);
        }
    };

    useEffect(() => { fetchRules(); }, []);

    const showFeedback = (message, type = 'success') => {
        setFeedback({ message, type });
        setTimeout(() => setFeedback(null), 3000);
    };

    const openAddModal = () => {
        setEditingRule(null);
        setFormData({ ...emptyRule });
        setShowModal(true);
    };

    const openEditModal = (rule) => {
        setEditingRule(rule);
        setFormData({
            name: rule.name,
            description: rule.description || '',
            protocol: rule.protocol || '',
            port: rule.port ?? '',
            minLength: rule.minLength ?? '',
            maxLength: rule.maxLength ?? '',
            severity: rule.severity,
            enabled: rule.enabled
        });
        setShowModal(true);
    };

    const handleSubmit = async () => {
        if (!formData.name.trim() || !formData.severity) {
            showFeedback('Rule name and severity are required.', 'error');
            return;
        }

        setSaving(true);
        const payload = {
            name: formData.name,
            description: formData.description || null,
            protocol: formData.protocol || null,
            port: formData.port !== '' ? parseInt(formData.port) : null,
            minLength: formData.minLength !== '' ? parseInt(formData.minLength) : null,
            maxLength: formData.maxLength !== '' ? parseInt(formData.maxLength) : null,
            severity: formData.severity,
            enabled: formData.enabled
        };

        try {
            if (editingRule) {
                await axios.put(`/api/rules/${editingRule.id}`, payload);
                showFeedback(`Rule "${formData.name}" updated successfully.`);
            } else {
                await axios.post('/api/rules', payload);
                showFeedback(`Rule "${formData.name}" created successfully.`);
            }
            setShowModal(false);
            fetchRules();
        } catch (err) {
            showFeedback('Failed to save rule. Check your inputs.', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleToggle = async (rule) => {
        try {
            await axios.patch(`/api/rules/${rule.id}/toggle`);
            showFeedback(`Rule "${rule.name}" ${rule.enabled ? 'disabled' : 'enabled'}.`);
            fetchRules();
        } catch (err) {
            showFeedback('Failed to toggle rule.', 'error');
        }
    };

    const handleDelete = async (rule) => {
        if (!confirm(`Delete rule "${rule.name}"? This cannot be undone.`)) return;
        try {
            await axios.delete(`/api/rules/${rule.id}`);
            showFeedback(`Rule "${rule.name}" deleted.`);
            fetchRules();
        } catch (err) {
            showFeedback('Failed to delete rule.', 'error');
        }
    };

    const inputStyle = {
        width: '100%',
        background: 'rgba(255,255,255,0.05)',
        border: '1px solid rgba(255,255,255,0.1)',
        color: '#fff',
        padding: '10px 12px',
        borderRadius: '8px',
        fontSize: '14px',
        outline: 'none'
    };

    return (
        <div style={{ padding: '20px', height: '100%', overflowY: 'auto' }} className="animate-fade-in">

            {/* Feedback Toast */}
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
                        <Settings size={28} /> Detection Rules Engine
                    </h2>
                    <p style={{ color: 'var(--text-muted)', margin: '5px 0 0 0' }}>
                        Configure dynamic threat detection rules. Changes take effect within 30 seconds.
                    </p>
                </div>
                <button
                    onClick={openAddModal}
                    style={{
                        background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                        border: 'none', color: '#fff', padding: '10px 20px', borderRadius: '10px',
                        cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px',
                        fontSize: '14px'
                    }}
                >
                    <Plus size={18} /> Add Rule
                </button>
            </div>

            {/* Rules Table */}
            <div className="glass-panel" style={{ padding: '0', overflow: 'hidden' }}>
                <table className="glass-table">
                    <thead>
                        <tr>
                            <th>Status</th>
                            <th>Rule Name</th>
                            <th>Protocol</th>
                            <th>Port</th>
                            <th>Min Size</th>
                            <th>Max Size</th>
                            <th>Severity</th>
                            <th style={{ textAlign: 'right' }}>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rules.length === 0 ? (
                            <tr>
                                <td colSpan="8" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '50px' }}>
                                    <Shield size={40} style={{ opacity: 0.3, marginBottom: '10px' }} />
                                    <br />No detection rules configured. Click "Add Rule" to get started.
                                </td>
                            </tr>
                        ) : rules.map(rule => (
                            <tr key={rule.id} style={{ opacity: rule.enabled ? 1 : 0.5 }}>
                                <td>
                                    <button onClick={() => handleToggle(rule)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: rule.enabled ? '#10b981' : '#6b7280' }}>
                                        {rule.enabled ? <ToggleRight size={24} /> : <ToggleLeft size={24} />}
                                    </button>
                                </td>
                                <td>
                                    <div style={{ fontWeight: 600 }}>{rule.name}</div>
                                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>{rule.description}</div>
                                </td>
                                <td style={{ fontFamily: 'monospace' }}>{rule.protocol || 'Any'}</td>
                                <td style={{ color: 'var(--accent-purple)' }}>{rule.port ?? 'Any'}</td>
                                <td>{rule.minLength != null ? `${rule.minLength.toLocaleString()} B` : '—'}</td>
                                <td>{rule.maxLength != null ? `${rule.maxLength.toLocaleString()} B` : '—'}</td>
                                <td>
                                    <span style={{
                                        background: `${SEVERITY_COLORS[rule.severity]}20`,
                                        color: SEVERITY_COLORS[rule.severity],
                                        border: `1px solid ${SEVERITY_COLORS[rule.severity]}`,
                                        padding: '4px 10px', borderRadius: '4px', fontSize: '12px', fontWeight: 600
                                    }}>
                                        {rule.severity}
                                    </span>
                                </td>
                                <td style={{ textAlign: 'right' }}>
                                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                                        <button onClick={() => openEditModal(rule)} style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--accent-blue)', padding: '6px 10px', borderRadius: '6px', cursor: 'pointer' }}>
                                            <Pencil size={14} />
                                        </button>
                                        <button onClick={() => handleDelete(rule)} style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', color: '#ef4444', padding: '6px 10px', borderRadius: '6px', cursor: 'pointer' }}>
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Info Banner */}
            <div className="glass-panel" style={{ padding: '16px 24px', marginTop: '20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent-green)', boxShadow: '0 0 10px var(--accent-green)' }}></div>
                <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                    Rule cache refreshes every 30 seconds. Newly created or toggled rules will take effect on the next cache cycle.
                </span>
            </div>

            {/* Modal Popup */}
            {showModal && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
                    background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9998
                }}
                    onClick={() => setShowModal(false)}
                >
                    <div
                        className="glass-panel animate-fade-in"
                        style={{ width: '520px', padding: '32px', position: 'relative' }}
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
                            <h3 className="text-gradient" style={{ margin: 0 }}>
                                {editingRule ? 'Edit Detection Rule' : 'Create Detection Rule'}
                            </h3>
                            <button onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                                <X size={20} />
                            </button>
                        </div>

                        {/* Form Fields */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                            <div>
                                <label style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '6px', display: 'block' }}>Rule Name *</label>
                                <input style={inputStyle} value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} placeholder="e.g. DNS Tunneling Attack" />
                            </div>

                            <div>
                                <label style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '6px', display: 'block' }}>Description</label>
                                <input style={inputStyle} value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} placeholder="Human-readable explanation" />
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '6px', display: 'block' }}>Protocol</label>
                                    <select style={inputStyle} value={formData.protocol} onChange={e => setFormData({ ...formData, protocol: e.target.value })}>
                                        <option value="">Any Protocol</option>
                                        <option value="TCP">TCP</option>
                                        <option value="UDP">UDP</option>
                                        <option value="ICMP">ICMP</option>
                                        <option value="HTTP">HTTP</option>
                                        <option value="DNS">DNS</option>
                                    </select>
                                </div>
                                <div>
                                    <label style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '6px', display: 'block' }}>Target Port</label>
                                    <input style={inputStyle} type="number" value={formData.port} onChange={e => setFormData({ ...formData, port: e.target.value })} placeholder="Any port" />
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '6px', display: 'block' }}>Min Packet Size (bytes)</label>
                                    <input style={inputStyle} type="number" value={formData.minLength} onChange={e => setFormData({ ...formData, minLength: e.target.value })} placeholder="No minimum" />
                                </div>
                                <div>
                                    <label style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '6px', display: 'block' }}>Max Packet Size (bytes)</label>
                                    <input style={inputStyle} type="number" value={formData.maxLength} onChange={e => setFormData({ ...formData, maxLength: e.target.value })} placeholder="No maximum" />
                                </div>
                            </div>

                            <div>
                                <label style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '6px', display: 'block' }}>Severity *</label>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                    {SEVERITY_OPTIONS.map(sev => (
                                        <button
                                            key={sev}
                                            onClick={() => setFormData({ ...formData, severity: sev })}
                                            style={{
                                                flex: 1,
                                                padding: '8px',
                                                borderRadius: '8px',
                                                border: formData.severity === sev ? `2px solid ${SEVERITY_COLORS[sev]}` : '1px solid rgba(255,255,255,0.1)',
                                                background: formData.severity === sev ? `${SEVERITY_COLORS[sev]}20` : 'rgba(255,255,255,0.03)',
                                                color: formData.severity === sev ? SEVERITY_COLORS[sev] : 'var(--text-muted)',
                                                cursor: 'pointer',
                                                fontWeight: 600,
                                                fontSize: '12px',
                                                transition: 'all 0.2s'
                                            }}
                                        >
                                            {sev}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Save Button */}
                            <button
                                onClick={handleSubmit}
                                disabled={saving}
                                style={{
                                    background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                                    border: 'none', color: '#fff', padding: '12px',
                                    borderRadius: '10px', cursor: saving ? 'not-allowed' : 'pointer',
                                    fontWeight: 600, fontSize: '14px',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                    marginTop: '8px', opacity: saving ? 0.7 : 1
                                }}
                            >
                                <Save size={16} /> {saving ? 'Saving...' : (editingRule ? 'Update Rule' : 'Create Rule')}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default SettingsPage;
