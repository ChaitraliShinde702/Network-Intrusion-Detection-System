import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Settings, Plus, Pencil, Trash2, ToggleLeft, ToggleRight, X, Save, Shield } from 'lucide-react';
import HexViewer from './HexViewer';

const SEVERITY_OPTIONS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
const SEVERITY_COLORS = { CRITICAL: '#ef4444', HIGH: '#f97316', MEDIUM: '#eab308', LOW: '#3b82f6' };

const emptyRule = { name: '', description: '', protocol: '', port: '', minLength: '', maxLength: '', severity: 'HIGH', ruleAction: 'ALERT', blockDurationSeconds: 0, rateLimitCount: '', rateLimitWindowSeconds: '', enabled: true };

const SettingsPage = () => {
    const [rules, setRules] = useState([]);
    const [showModal, setShowModal] = useState(false);
    const [editingRule, setEditingRule] = useState(null);
    const [formData, setFormData] = useState({ ...emptyRule });
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState(null);

    const [simulationResults, setSimulationResults] = useState(null);
    const [simulating, setSimulating] = useState(false);
    const [selectedPacket, setSelectedPacket] = useState(null);

    useEffect(() => {
        if (!showModal) {
            setSimulationResults(null);
            return;
        }

        setSimulating(true);
        const delayDebounce = setTimeout(async () => {
            const payload = {
                name: formData.name || 'Simulation Draft',
                description: formData.description || null,
                protocol: formData.protocol || null,
                port: formData.port !== '' ? parseInt(formData.port) : null,
                minLength: formData.minLength !== '' ? parseInt(formData.minLength) : null,
                maxLength: formData.maxLength !== '' ? parseInt(formData.maxLength) : null,
                severity: formData.severity,
                ruleAction: formData.ruleAction,
                blockDurationSeconds: formData.blockDurationSeconds !== '' ? parseInt(formData.blockDurationSeconds) : 0,
                rateLimitCount: formData.rateLimitCount !== '' ? parseInt(formData.rateLimitCount) : null,
                rateLimitWindowSeconds: formData.rateLimitWindowSeconds !== '' ? parseInt(formData.rateLimitWindowSeconds) : null,
                enabled: formData.enabled
            };
            try {
                const res = await axios.post('/api/rules/simulate', payload);
                setSimulationResults(res.data);
            } catch (err) {
                console.error('Simulation failed', err);
            } finally {
                setSimulating(false);
            }
        }, 300);

        return () => clearTimeout(delayDebounce);
    }, [formData.protocol, formData.port, formData.minLength, formData.maxLength, formData.ruleAction, formData.blockDurationSeconds, formData.rateLimitCount, formData.rateLimitWindowSeconds, showModal]);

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
            ruleAction: rule.ruleAction || 'ALERT',
            blockDurationSeconds: rule.blockDurationSeconds ?? 0,
            rateLimitCount: rule.rateLimitCount ?? '',
            rateLimitWindowSeconds: rule.rateLimitWindowSeconds ?? '',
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
            ruleAction: formData.ruleAction,
            blockDurationSeconds: formData.blockDurationSeconds !== '' ? parseInt(formData.blockDurationSeconds) : 0,
            rateLimitCount: formData.rateLimitCount !== '' ? parseInt(formData.rateLimitCount) : null,
            rateLimitWindowSeconds: formData.rateLimitWindowSeconds !== '' ? parseInt(formData.rateLimitWindowSeconds) : null,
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
                            <th>Prevention</th>
                            <th style={{ textAlign: 'right' }}>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rules.length === 0 ? (
                            <tr>
                                <td colSpan="9" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '50px' }}>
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
                                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                                        {rule.description}
                                        {rule.rateLimitCount && rule.rateLimitWindowSeconds && (
                                            <span style={{ color: 'var(--accent-purple)', marginLeft: '8px', fontWeight: 600 }}>
                                                [Rate Limit: {rule.rateLimitCount} pkts / {rule.rateLimitWindowSeconds}s]
                                            </span>
                                        )}
                                    </div>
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
                                <td>
                                    {rule.ruleAction === 'BLOCK_IP' ? (
                                        <span style={{
                                            background: 'rgba(239,68,68,0.15)',
                                            color: '#ef4444',
                                            border: '1px solid rgba(239,68,68,0.3)',
                                            padding: '4px 10px', borderRadius: '4px', fontSize: '12px', fontWeight: 600
                                        }}>
                                            BLOCK ({rule.blockDurationSeconds > 0 ? `${rule.blockDurationSeconds}s` : '∞'})
                                        </span>
                                    ) : rule.ruleAction === 'DROP' ? (
                                        <span style={{
                                            background: 'rgba(156,163,175,0.15)',
                                            color: '#9ca3af',
                                            border: '1px solid rgba(156,163,175,0.3)',
                                            padding: '4px 10px', borderRadius: '4px', fontSize: '12px', fontWeight: 600
                                        }}>
                                            DROP
                                        </span>
                                    ) : (
                                        <span style={{
                                            background: 'rgba(59,130,246,0.15)',
                                            color: '#3b82f6',
                                            border: '1px solid rgba(59,130,246,0.3)',
                                            padding: '4px 10px', borderRadius: '4px', fontSize: '12px', fontWeight: 600
                                        }}>
                                            ALERT
                                        </span>
                                    )}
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
                        style={{ width: '1000px', maxWidth: '95vw', maxHeight: '90vh', overflowY: 'auto', padding: '32px', position: 'relative' }}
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

                        {/* Side-by-Side Content */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '32px', alignItems: 'start' }}>
                            {/* Left Column: Form Fields */}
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

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                    <div>
                                        <label style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '6px', display: 'block' }}>Prevention Action</label>
                                        <select style={inputStyle} value={formData.ruleAction} onChange={e => setFormData({ ...formData, ruleAction: e.target.value })}>
                                            <option value="ALERT">ALERT (Log Only)</option>
                                            <option value="DROP">DROP (Silently Discard)</option>
                                            <option value="BLOCK_IP">BLOCK_IP (Ban Host)</option>
                                        </select>
                                    </div>
                                    <div>
                                        {formData.ruleAction === 'BLOCK_IP' ? (
                                            <>
                                                <label style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '6px', display: 'block' }}>Block Duration (seconds)</label>
                                                <input style={inputStyle} type="number" value={formData.blockDurationSeconds} onChange={e => setFormData({ ...formData, blockDurationSeconds: e.target.value })} placeholder="0 = Permanent" />
                                            </>
                                        ) : (
                                            <div style={{ opacity: 0.4 }}>
                                                <label style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '6px', display: 'block' }}>Block Duration (seconds)</label>
                                                <input style={inputStyle} type="number" disabled value="" placeholder="N/A" />
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div style={{ 
                                    background: 'rgba(255,255,255,0.02)', 
                                    border: '1px solid rgba(255,255,255,0.05)', 
                                    borderRadius: '8px', 
                                    padding: '12px',
                                    marginTop: '4px'
                                }}>
                                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--accent-purple)', marginBottom: '8px' }}>
                                        Stateful Rate Limiting (Optional)
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                        <div>
                                            <label style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '4px', display: 'block' }}>Max Packets</label>
                                            <input style={inputStyle} type="number" value={formData.rateLimitCount} onChange={e => setFormData({ ...formData, rateLimitCount: e.target.value })} placeholder="e.g. 5" />
                                        </div>
                                        <div>
                                            <label style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '4px', display: 'block' }}>Time Window (sec)</label>
                                            <input style={inputStyle} type="number" value={formData.rateLimitWindowSeconds} onChange={e => setFormData({ ...formData, rateLimitWindowSeconds: e.target.value })} placeholder="e.g. 10" />
                                        </div>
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

                            {/* Right Column: Sandbox Simulator */}
                            <div style={{ 
                                display: 'flex', 
                                flexDirection: 'column', 
                                gap: '16px', 
                                borderLeft: '1px solid rgba(255,255,255,0.1)', 
                                paddingLeft: '32px',
                                height: '100%'
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <h4 style={{ margin: 0, fontSize: '16px', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <Shield size={18} className={simulating ? "animate-pulse" : ""} style={{ color: 'var(--accent-blue)' }} /> Rules Sandbox / Live Simulator
                                    </h4>
                                    {simulating && (
                                        <span style={{ fontSize: '11px', color: 'var(--accent-blue)', fontFamily: 'monospace' }}>
                                            Simulating...
                                        </span>
                                    )}
                                </div>
                                <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: 0, lineHeight: 1.5 }}>
                                    Evaluating rule draft against the last 500 captured network packets. Edits trigger simulations automatically.
                                </p>

                                {/* Flowchart Visualizer */}
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '8px 0', padding: '12px', background: 'rgba(255,255,255,0.02)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)' }}>
                                    <div style={{ textAlign: 'center', flex: 1 }}>
                                        <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>Incoming Feed</div>
                                        <div style={{ background: 'rgba(0, 229, 255, 0.1)', border: '1px solid rgba(0, 229, 255, 0.3)', borderRadius: '8px', padding: '6px', fontFamily: 'monospace', fontWeight: 'bold', fontSize: '12px', color: 'var(--accent-blue)' }}>
                                            {simulationResults?.totalPackets || 0} Packets
                                        </div>
                                    </div>
                                    
                                    <div style={{ padding: '0 4px', color: 'rgba(255,255,255,0.3)', fontSize: '12px' }}>➔</div>
                                    
                                    <div style={{ textAlign: 'center', flex: 1.2, minWidth: 0 }}>
                                        <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>Draft Rule Filter</div>
                                        <div style={{ 
                                            background: 'rgba(157, 78, 221, 0.1)', 
                                            border: '1px solid rgba(157, 78, 221, 0.3)', 
                                            borderRadius: '8px', 
                                            padding: '6px 4px', 
                                            fontSize: '10px', 
                                            fontWeight: 600, 
                                            color: 'var(--accent-purple)',
                                            textOverflow: 'ellipsis',
                                            overflow: 'hidden',
                                            whiteSpace: 'nowrap'
                                        }}>
                                            {formData.protocol || formData.port || formData.minLength || formData.maxLength ? 
                                                `${formData.protocol || 'ANY'} ${formData.port ? `:${formData.port}` : ''} ${formData.minLength || formData.maxLength ? `(${formData.minLength || 0}-${formData.maxLength || '∞'}B)` : ''}` : 
                                                'No Filter'
                                            }
                                        </div>
                                    </div>
                                    
                                    <div style={{ padding: '0 4px', color: 'rgba(255,255,255,0.3)', fontSize: '12px' }}>➔</div>
                                    
                                    <div style={{ textAlign: 'center', flex: 1 }}>
                                        <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>Matched / Dropped</div>
                                        <div style={{ 
                                            background: (simulationResults?.matchedCount || 0) > 0 ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)', 
                                            border: `1px solid ${(simulationResults?.matchedCount || 0) > 0 ? 'rgba(239, 68, 68, 0.4)' : 'rgba(16, 185, 129, 0.4)'}`, 
                                            borderRadius: '8px', 
                                            padding: '6px', 
                                            fontFamily: 'monospace', 
                                            fontWeight: 'bold', 
                                            fontSize: '12px',
                                            color: (simulationResults?.matchedCount || 0) > 0 ? 'var(--accent-red)' : 'var(--accent-green)' 
                                        }}>
                                            {simulationResults?.matchedCount || 0} Packets
                                        </div>
                                    </div>
                                </div>

                                {/* Stats Grid */}
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                    <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
                                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Match Rate</div>
                                        <div style={{ fontSize: '18px', fontWeight: 'bold', color: 'var(--accent-blue)', marginTop: '4px' }}>
                                            {simulationResults ? `${simulationResults.matchedPercentage.toFixed(1)}%` : '0.0%'}
                                        </div>
                                    </div>
                                    <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
                                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Potential Drop Rate</div>
                                        <div style={{ fontSize: '18px', fontWeight: 'bold', color: (simulationResults?.matchedCount || 0) > 0 ? 'var(--accent-red)' : 'var(--accent-green)', marginTop: '4px' }}>
                                            {simulationResults ? `${simulationResults.potentialDropRate.toFixed(1)}%` : '0.0%'}
                                        </div>
                                    </div>
                                </div>

                                {/* Sample Matches List */}
                                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
                                    <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px' }}>
                                        Sample Matches (Last 5)
                                    </div>
                                    <div style={{ 
                                        flex: 1, 
                                        overflowY: 'auto', 
                                        background: 'rgba(0,0,0,0.2)', 
                                        borderRadius: '8px', 
                                        border: '1px solid rgba(255,255,255,0.05)', 
                                        maxHeight: '160px' 
                                    }}>
                                        {!simulationResults?.sampleMatches || simulationResults.sampleMatches.length === 0 ? (
                                            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                                                No packets match this rule draft. Normal traffic will flow freely.
                                            </div>
                                        ) : (
                                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                                                <thead>
                                                    <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', textAlign: 'left' }}>
                                                        <th style={{ padding: '8px', color: 'var(--text-muted)', fontWeight: 500 }}>Proto</th>
                                                        <th style={{ padding: '8px', color: 'var(--text-muted)', fontWeight: 500 }}>Source IP</th>
                                                        <th style={{ padding: '8px', color: 'var(--text-muted)', fontWeight: 500 }}>Port</th>
                                                        <th style={{ padding: '8px', color: 'var(--text-muted)', fontWeight: 500 }}>Len</th>
                                                        <th style={{ padding: '8px', color: 'var(--text-muted)', fontWeight: 500, textAlign: 'right' }}>Payload</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {simulationResults.sampleMatches.map((p, idx) => (
                                                        <tr key={p.id || idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                                                            <td style={{ padding: '8px', fontFamily: 'monospace', fontWeight: 600 }}>{p.protocol}</td>
                                                            <td style={{ padding: '8px', fontFamily: 'monospace' }}>{p.sourceIp}</td>
                                                            <td style={{ padding: '8px', color: 'var(--accent-purple)' }}>{p.destinationPort}</td>
                                                            <td style={{ padding: '8px' }}>{p.length} B</td>
                                                            <td style={{ padding: '8px', textAlign: 'right' }}>
                                                                <button 
                                                                    onClick={() => setSelectedPacket(p)}
                                                                    style={{
                                                                        background: 'rgba(0, 229, 255, 0.1)',
                                                                        border: '1px solid rgba(0, 229, 255, 0.3)',
                                                                        color: 'var(--accent-blue)',
                                                                        padding: '2px 8px',
                                                                        borderRadius: '4px',
                                                                        cursor: 'pointer',
                                                                        fontSize: '11px',
                                                                        fontWeight: 600
                                                                    }}
                                                                >
                                                                    Inspect
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Selected Packet Hex Viewer */}
            {selectedPacket && (
                <HexViewer packet={selectedPacket} onClose={() => setSelectedPacket(null)} />
            )}
        </div>
    );
};

export default SettingsPage;
