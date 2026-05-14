import React, { useEffect, useState, useContext, useCallback, useRef } from 'react';
import { BrowserRouter, Routes, Route, NavLink, Navigate } from 'react-router-dom';
import { Activity, ShieldAlert, Database, Settings, LogOut, PieChart, Users, Shield } from 'lucide-react';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import axios from 'axios';
import Dashboard from './components/Dashboard';
import AlertsFeed from './components/AlertsFeed';
import Analytics from './components/Analytics';
import EngineLogs from './components/EngineLogs';
import SettingsPage from './components/SettingsPage';
import AdminPanel from './components/AdminPanel';
import UserDashboard from './components/UserDashboard';
import BlockedIPs from './components/BlockedIPs';
import LandingPage from './components/LandingPage';
import Login from './components/Login';
import CriticalAlertToast from './components/CriticalAlertToast';
import { AuthProvider, AuthContext } from './context/AuthContext';

const TOAST_DURATION = 8000;
let toastIdCounter = 0;

function AppLayout() {
  const [alerts, setAlerts] = useState([]);
  const [packets, setPackets] = useState([]);
  const [stats, setStats] = useState({ totalScanned: 0, criticalAlerts: 0, highAlerts: 0 });
  const [notifications, setNotifications] = useState([]);
  const { logout, user, isAdmin } = useContext(AuthContext);

  // Auto-dismiss notifications after TOAST_DURATION
  const dismissNotification = useCallback((id) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  }, []);

  const addNotification = useCallback((notif) => {
    const id = ++toastIdCounter;
    const newNotif = { ...notif, id };
    setNotifications(prev => [newNotif, ...prev].slice(0, 5)); // Max 5 toasts

    // Auto-dismiss
    setTimeout(() => {
      dismissNotification(id);
    }, TOAST_DURATION);
  }, [dismissNotification]);

  useEffect(() => {
    // 1. Fetch initial data via REST (will send HttpOnly cookie)
    axios.get('/api/nids/alerts').then(res => {
      setAlerts(res.data);
      const crit = res.data.filter(a => a.severity === 'CRITICAL').length;
      const high = res.data.filter(a => a.severity === 'HIGH').length;
      setStats(prev => ({ ...prev, criticalAlerts: crit, highAlerts: high }));
    }).catch(console.error);

    axios.get('/api/nids/packets').then(res => {
        setPackets(res.data.reverse());
        setStats(prev => ({ ...prev, totalScanned: res.data.length }));
    }).catch(console.error);

    // 2. Connect to WebSocket
    const wsBase = import.meta.env.VITE_API_URL || window.location.origin;
    const client = new Client({
      webSocketFactory: () => new SockJS(`${wsBase}/ws-nids`),
      reconnectDelay: 5000,
      onConnect: () => {
        console.log("Connected to WebSocket");

        client.subscribe('/topic/alerts', message => {
          const newAlert = JSON.parse(message.body);
          setAlerts(prev => [newAlert, ...prev].slice(0, 50));

          if(newAlert.severity === 'CRITICAL') {
              setStats(prev => ({ ...prev, criticalAlerts: prev.criticalAlerts + 1 }));

              // ═══════════════════════════════════════════════════
              // TASK 1: Critical Alert Popup Notification
              // ═══════════════════════════════════════════════════
              addNotification({
                type: 'alert',
                title: newAlert.description?.split("Type:")[1]?.trim() || 'Critical Threat Detected',
                description: newAlert.description?.split("Type:")[0]?.trim() || 'A critical security event has been detected.',
                sourceIp: newAlert.sourceIp,
                targetIp: newAlert.targetIp,
                timestamp: newAlert.timestamp,
              });
          } else if(newAlert.severity === 'HIGH') {
              setStats(prev => ({ ...prev, highAlerts: prev.highAlerts + 1 }));
          }
        });

        // ═══════════════════════════════════════════════════
        // TASK 2: Subscribe to IP block events
        // ═══════════════════════════════════════════════════
        client.subscribe('/topic/blocked', message => {
          const blockEvent = JSON.parse(message.body);
          addNotification({
            type: 'block',
            title: `IP ${blockEvent.ipAddress} Auto-Blocked`,
            description: blockEvent.reason || `Blocked due to ${blockEvent.attackType}`,
            sourceIp: blockEvent.ipAddress,
            targetIp: null,
            timestamp: blockEvent.blockedAt,
          });
        });

        client.subscribe('/topic/traffic', message => {
          const newPacket = JSON.parse(message.body);
          setPackets(prev => {
            const updated = [...prev, newPacket];
            if (updated.length > 50) updated.shift();
            return updated;
          });
          setStats(prev => ({ ...prev, totalScanned: prev.totalScanned + 1 }));
        });
      }
    });

    client.activate();
    return () => client.deactivate();
  }, [addNotification]);

  return (
    <div className="layout">
      {/* Critical Alert Toast Notifications — renders on top of everything */}
      <CriticalAlertToast
        notifications={notifications}
        onDismiss={dismissNotification}
      />

      {/* Sidebar */}
      <aside className="sidebar glass-panel" style={{borderRadius: 0, borderTop: 0, borderBottom: 0, borderLeft: 0, display: 'flex', flexDirection: 'column'}}>
        <div>
          <h1 className="text-gradient">NIDS.AI</h1>
          <p style={{fontSize: 12, color: 'var(--text-muted)', marginTop: 4}}>Network Intrusion Detection</p>
        </div>

        <nav className="nav-links" style={{ flexGrow: 1 }}>
          <NavLink to="/dashboard" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
            <Activity size={20} /> Dashboard
          </NavLink>
          <NavLink to="/alerts" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
            <ShieldAlert size={20} /> Alerts Feed
          </NavLink>
          <NavLink to="/analytics" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
            <PieChart size={20} /> Analytics
          </NavLink>
          <NavLink to="/engine" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
            <Database size={20} /> Engine Logs
          </NavLink>
          <NavLink to="/prevention" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
            <Shield size={20} /> Prevention
          </NavLink>

          {/* Admin-only links */}
          {isAdmin && (
            <>
              <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', margin: '8px 0' }}></div>
              <NavLink to="/admin" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
                <Users size={20} /> User Management
              </NavLink>
              <NavLink to="/settings" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
                <Settings size={20} /> Rules Engine
              </NavLink>
            </>
          )}
        </nav>

        <div style={{ marginTop: 'auto', paddingTop: '20px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '15px' }}>
                <div style={{
                    width: '32px', height: '32px', borderRadius: '50%',
                    background: isAdmin ? 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))' : 'rgba(255,255,255,0.1)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', color: '#fff', fontSize: '14px'
                }}>
                    {user?.username?.charAt(0).toUpperCase()}
                </div>
                <div>
                    <div style={{ fontWeight: 'bold', fontSize: '14px' }}>{user?.username}</div>
                    <div style={{ fontSize: '11px', color: isAdmin ? 'var(--accent-purple)' : 'var(--text-muted)' }}>
                        {isAdmin ? '⚡ Administrator' : user?.organization || 'User'}
                    </div>
                </div>
            </div>
            <button onClick={logout} className="nav-link" style={{ width: '100%', border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', color: 'var(--accent-red)' }}>
                <LogOut size={20} style={{ marginRight: '12px' }} /> Logout
            </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-content">
        <Routes>
          <Route path="/dashboard" element={<Dashboard stats={stats} alerts={alerts} packets={packets} />} />
          <Route path="/alerts" element={<AlertsFeed liveAlerts={alerts} />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/engine" element={<EngineLogs livePackets={packets} />} />
          <Route path="/prevention" element={<BlockedIPs />} />

          {/* Admin-only routes */}
          {isAdmin && (
            <>
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/admin" element={<AdminPanel />} />
              <Route path="/admin/users/:userId" element={<UserDashboard />} />
            </>
          )}

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </main>
    </div>
  );
}

function AppContent() {
    const { user } = useContext(AuthContext);

    return (
        <BrowserRouter>
            <Routes>
                {/* Public routes */}
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <Login />} />

                {/* Protected routes — redirect to login if not authenticated */}
                <Route path="/*" element={user ? <AppLayout /> : <Navigate to="/login" replace />} />
            </Routes>
        </BrowserRouter>
    );
}

function App() {
    return (
        <AuthProvider>
            <AppContent />
        </AuthProvider>
    );
}

export default App;
