import React, { useState, useEffect, useRef } from 'react';
import { 
  LayoutDashboard, Map as MapIcon, Smartphone, History, Settings, LogOut, 
  Plus, RefreshCw, Trash2, AlertTriangle, Battery, Navigation, Compass, 
  Search, Shield, CheckCircle2, Lock, Mail, Key, Globe, Wifi, Server,
  ChevronRight, ArrowUpRight, Zap, Play, Square, Info, Eye, EyeOff
} from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import { dict } from './i18n';
import './styles/glass.css';

import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
  iconUrl: icon,
  shadowUrl: iconShadow,
  iconAnchor: [12, 41]
});
L.Marker.prototype.options.icon = DefaultIcon;

function MapController({ center, zoom }: { center: [number, number], zoom?: number }) {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.setView(center, zoom || map.getZoom(), { animate: true });
    }
  }, [center, zoom, map]);
  return null;
}

export default function App() {
  const [lang, setLang] = useState<'fa' | 'en'>('fa');
  const t = dict[lang];
  const dir = lang === 'fa' ? 'rtl' : 'ltr';

  const [user, setUser] = useState<any>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [isInitialized, setIsInitialized] = useState<boolean | null>(null);

  const [activeTab, setActiveTab] = useState<'map' | 'dashboard' | 'devices' | 'history' | 'settings'>('map');
  const [devices, setDevices] = useState<any[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<any>(null);

  // Auth form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [setupTokenInput, setSetupTokenInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [setupSuccess, setSetupSuccess] = useState('');

  // New Device modal state
  const [showAddDeviceModal, setShowAddDeviceModal] = useState(false);
  const [newDeviceName, setNewDeviceName] = useState('');
  const [createdDeviceToken, setCreatedDeviceToken] = useState<string | null>(null);

  // Map settings
  const [mapStyle, setMapStyle] = useState<'osm' | 'topo'>('osm');

  // History state
  const [historyPositions, setHistoryPositions] = useState<any[]>([]);
  const [historyFrom, setHistoryFrom] = useState('');
  const [historyTo, setHistoryTo] = useState('');

  useEffect(() => {
    checkSetupStatus();
  }, []);

  const checkSetupStatus = async () => {
    try {
      const res = await fetch('/api/auth/setup-status');
      if (res.ok) {
        const data = await res.json();
        setIsInitialized(data.initialized);
        if (data.initialized) {
          checkAuth();
        } else {
          setLoadingUser(false);
        }
      } else {
        setLoadingUser(false);
      }
    } catch (e) {
      setLoadingUser(false);
    }
  };

  const checkAuth = async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        fetchDevices();
      } else {
        setUser(null);
      }
    } catch (e) {
      setUser(null);
    } finally {
      setLoadingUser(false);
    }
  };

  const fetchDevices = async () => {
    try {
      const res = await fetch('/api/devices');
      if (res.ok) {
        const data = await res.json();
        setDevices(data.devices || []);
        if (data.devices && data.devices.length > 0 && !selectedDevice) {
          setSelectedDevice(data.devices[0]);
        }
      }
    } catch (e) {}
  };

  // WebSocket real-time updates
  useEffect(() => {
    if (!user) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/api/live`;
    const ws = new WebSocket(wsUrl);

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'position') {
          setDevices(prev => prev.map(d => {
            if (d.id === msg.deviceId) {
              const updated = {
                ...d,
                last_seen_at: Date.now(),
                last_latitude: msg.position.latitude,
                last_longitude: msg.position.longitude,
                last_fix_at: msg.position.fixTime,
                last_battery: msg.position.battery,
                last_speed: msg.position.speed,
                last_bearing: msg.position.bearing,
                last_altitude: msg.position.altitude,
                last_accuracy: msg.position.accuracy
              };
              if (selectedDevice && selectedDevice.id === msg.deviceId) {
                setSelectedDevice(updated);
              }
              return updated;
            }
            return d;
          }));
        }
      } catch (e) {}
    };

    return () => {
      ws.close();
    };
  }, [user, selectedDevice]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (res.ok) {
        setUser(data.user);
        fetchDevices();
      } else {
        setAuthError(data.error || (lang === 'fa' ? 'خطا در ورود' : 'Login failed'));
      }
    } catch (e) {
      setAuthError(lang === 'fa' ? 'خطای شبکه' : 'Network error');
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSetupSuccess('');

    if (password !== confirmPassword) {
      setAuthError(lang === 'fa' ? 'رمز عبور و تکرار آن مطابقت ندارند' : 'Passwords do not match');
      return;
    }

    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, setupToken: setupTokenInput })
      });
      const data = await res.json();
      if (res.ok) {
        setSetupSuccess(lang === 'fa' ? 'حساب مدیریت با موفقیت ایجاد شد. در حال ورود...' : 'Admin account created successfully. Logging in...');
        setIsInitialized(true);
        setTimeout(() => {
          handleLogin(e);
        }, 1000);
      } else {
        setAuthError(data.error || (lang === 'fa' ? 'خطا در راه‌اندازی' : 'Setup failed'));
      }
    } catch (e) {
      setAuthError(lang === 'fa' ? 'خطای شبکه' : 'Network error');
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
  };

  const createDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeviceName) return;
    try {
      const res = await fetch('/api/devices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newDeviceName, platform: 'android' })
      });
      const data = await res.json();
      if (res.ok) {
        setCreatedDeviceToken(data.identifier);
        setNewDeviceName('');
        fetchDevices();
      }
    } catch (e) {}
  };

  const deleteDevice = async (id: string) => {
    if (!confirm(lang === 'fa' ? 'آیا از حذف این دستگاه اطمینان دارید؟' : 'Are you sure you want to delete this device?')) return;
    try {
      await fetch(`/api/devices/${id}`, { method: 'DELETE' });
      fetchDevices();
      if (selectedDevice?.id === id) setSelectedDevice(null);
    } catch (e) {}
  };

  const loadHistory = async () => {
    if (!selectedDevice) return;
    try {
      const res = await fetch(`/api/devices/${selectedDevice.id}/positions?limit=200`);
      const data = await res.json();
      if (res.ok) {
        setHistoryPositions(data.positions || []);
      }
    } catch (e) {}
  };

  if (loadingUser || isInitialized === null) {
    return (
      <div className="flex items-center justify-center h-screen bg-[#050508] text-white">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-full border-2 border-cyan-500 border-t-transparent animate-spin"></div>
          <div className="text-sm font-medium tracking-wider text-cyan-400">MHDLABS GPS V1</div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#050508] text-slate-100 flex items-center justify-center p-6 relative overflow-hidden font-sans" dir={dir}>
        {/* Ambient background glows */}
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="w-full max-w-md relative z-10">
          <div className="glass-panel p-8 rounded-3xl border border-white/10 shadow-2xl backdrop-blur-xl bg-[#0b0c14]/80">
            <div className="flex justify-between items-center mb-8">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
                  <Navigation className="text-white" size={20} />
                </div>
                <div>
                  <h1 className="font-bold text-lg text-white tracking-wide">MHDLabs GPS</h1>
                  <p className="text-xs text-slate-400">Secure Tracking Platform</p>
                </div>
              </div>
              <button 
                onClick={() => setLang(lang === 'fa' ? 'en' : 'fa')}
                className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-cyan-400 font-medium transition flex items-center gap-1.5"
              >
                <Globe size={14} />
                {lang === 'fa' ? 'English' : 'فارسی'}
              </button>
            </div>

            {authError && (
              <div className="mb-6 p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-200 text-sm flex items-center gap-3">
                <AlertTriangle size={18} className="text-red-400 flex-shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            {setupSuccess && (
              <div className="mb-6 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-sm flex items-center gap-3">
                <CheckCircle2 size={18} className="text-emerald-400 flex-shrink-0" />
                <span>{setupSuccess}</span>
              </div>
            )}

            {!isInitialized ? (
              <div>
                <div className="mb-6 p-4 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-200 text-xs flex items-center gap-3">
                  <Shield size={18} className="text-cyan-400 flex-shrink-0" />
                  <span>{lang === 'fa' ? 'راه‌اندازی اولیه: لطفاً حساب مدیریت سیستم را ایجاد کنید.' : 'First-run setup: Create your system admin account.'}</span>
                </div>
                <form onSubmit={handleSetup} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">{t.email}</label>
                    <div className="relative">
                      <Mail className="absolute right-3.5 top-3 text-slate-500" size={16} />
                      <input 
                        type="email" 
                        value={email} 
                        onChange={e => setEmail(e.target.value)} 
                        required 
                        className="w-full bg-[#050508]/60 border border-white/10 rounded-2xl py-2.5 px-4 pr-10 text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 text-sm transition"
                        placeholder="admin@mhdlabs.local"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">{t.password}</label>
                    <div className="relative">
                      <Lock className="absolute right-3.5 top-3 text-slate-500" size={16} />
                      <input 
                        type="password" 
                        value={password} 
                        onChange={e => setPassword(e.target.value)} 
                        required 
                        className="w-full bg-[#050508]/60 border border-white/10 rounded-2xl py-2.5 px-4 pr-10 text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 text-sm transition"
                        placeholder="••••••••"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">{lang === 'fa' ? 'تکرار رمز عبور' : 'Confirm Password'}</label>
                    <div className="relative">
                      <Lock className="absolute right-3.5 top-3 text-slate-500" size={16} />
                      <input 
                        type="password" 
                        value={confirmPassword} 
                        onChange={e => setConfirmPassword(e.target.value)} 
                        required 
                        className="w-full bg-[#050508]/60 border border-white/10 rounded-2xl py-2.5 px-4 pr-10 text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 text-sm transition"
                        placeholder="••••••••"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">{t.setupToken}</label>
                    <div className="relative">
                      <Key className="absolute right-3.5 top-3 text-slate-500" size={16} />
                      <input 
                        type="password" 
                        value={setupTokenInput} 
                        onChange={e => setSetupTokenInput(e.target.value)} 
                        required 
                        className="w-full bg-[#050508]/60 border border-white/10 rounded-2xl py-2.5 px-4 pr-10 text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 text-sm transition"
                        placeholder="SETUP_TOKEN"
                      />
                    </div>
                  </div>
                  <button type="submit" className="w-full mt-2 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-medium text-sm shadow-lg shadow-emerald-500/20 transition flex items-center justify-center gap-2">
                    <Zap size={16} />
                    {t.submitSetup}
                  </button>
                </form>
              </div>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">{t.email}</label>
                  <div className="relative">
                    <Mail className="absolute right-3.5 top-3 text-slate-500" size={16} />
                    <input 
                      type="email" 
                      value={email} 
                      onChange={e => setEmail(e.target.value)} 
                      required 
                      className="w-full bg-[#050508]/60 border border-white/10 rounded-2xl py-2.5 px-4 pr-10 text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 text-sm transition"
                      placeholder="admin@mhdlabs.local"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">{t.password}</label>
                  <div className="relative">
                    <Lock className="absolute right-3.5 top-3 text-slate-500" size={16} />
                    <input 
                      type="password" 
                      value={password} 
                      onChange={e => setPassword(e.target.value)} 
                      required 
                      className="w-full bg-[#050508]/60 border border-white/10 rounded-2xl py-2.5 px-4 pr-10 text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 text-sm transition"
                      placeholder="••••••••"
                    />
                  </div>
                </div>
                <button type="submit" className="w-full mt-2 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-medium text-sm shadow-lg shadow-cyan-500/20 transition flex items-center justify-center gap-2">
                  <Zap size={16} />
                  {t.submitLogin}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  const onlineCount = devices.filter(d => d.last_seen_at && Date.now() - d.last_seen_at < 15 * 60 * 1000).length;
  const centerCoord: [number, number] = (selectedDevice && selectedDevice.last_latitude && selectedDevice.last_longitude)
    ? [selectedDevice.last_latitude, selectedDevice.last_longitude]
    : [35.6892, 51.3890];

  return (
    <div className="flex h-screen bg-[#050508] text-slate-100 overflow-hidden font-sans" dir={dir}>
      {/* Sidebar */}
      <aside className="w-72 bg-[#0b0c14]/90 border-l border-white/10 flex flex-col backdrop-blur-xl z-20">
        <div className="p-6 border-b border-white/10 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <Navigation className="text-white" size={20} />
            </div>
            <div>
              <h1 className="font-bold text-white tracking-wide">MHDLabs GPS</h1>
              <span className="text-[10px] text-cyan-400 font-mono tracking-widest uppercase">v1.0 Production</span>
            </div>
          </div>
          <button 
            onClick={() => setLang(lang === 'fa' ? 'en' : 'fa')} 
            className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-xs text-cyan-400 transition"
            title="Toggle Language"
          >
            <Globe size={14} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-4 space-y-1.5">
          <button onClick={() => setActiveTab('map')} className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-2xl text-sm font-medium transition ${activeTab === 'map' ? 'bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 text-cyan-300 border border-cyan-500/30 shadow-lg shadow-cyan-500/10' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
            <MapIcon size={18} className={activeTab === 'map' ? 'text-cyan-400' : 'text-slate-400'} /> 
            <span>{t.liveMap}</span>
          </button>
          <button onClick={() => setActiveTab('dashboard')} className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-2xl text-sm font-medium transition ${activeTab === 'dashboard' ? 'bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 text-cyan-300 border border-cyan-500/30 shadow-lg shadow-cyan-500/10' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
            <LayoutDashboard size={18} className={activeTab === 'dashboard' ? 'text-cyan-400' : 'text-slate-400'} /> 
            <span>{t.dashboard}</span>
          </button>
          <button onClick={() => setActiveTab('devices')} className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-2xl text-sm font-medium transition ${activeTab === 'devices' ? 'bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 text-cyan-300 border border-cyan-500/30 shadow-lg shadow-cyan-500/10' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
            <Smartphone size={18} className={activeTab === 'devices' ? 'text-cyan-400' : 'text-slate-400'} /> 
            <span>{t.devices}</span>
          </button>
          <button onClick={() => setActiveTab('history')} className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-2xl text-sm font-medium transition ${activeTab === 'history' ? 'bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 text-cyan-300 border border-cyan-500/30 shadow-lg shadow-cyan-500/10' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
            <History size={18} className={activeTab === 'history' ? 'text-cyan-400' : 'text-slate-400'} /> 
            <span>{t.history}</span>
          </button>
          <button onClick={() => setActiveTab('settings')} className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-2xl text-sm font-medium transition ${activeTab === 'settings' ? 'bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 text-cyan-300 border border-cyan-500/30 shadow-lg shadow-cyan-500/10' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
            <Settings size={18} className={activeTab === 'settings' ? 'text-cyan-400' : 'text-slate-400'} /> 
            <span>{t.settings}</span>
          </button>
        </nav>

        <div className="p-4 border-t border-white/10 m-4 rounded-2xl bg-white/5 flex items-center justify-between">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center font-bold text-white text-xs flex-shrink-0">
              {user.email.slice(0, 2).toUpperCase()}
            </div>
            <div className="overflow-hidden">
              <div className="text-xs font-medium text-white truncate">{user.email}</div>
              <div className="text-[10px] text-emerald-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                Online
              </div>
            </div>
          </div>
          <button onClick={handleLogout} title={t.logout} className="p-2 rounded-xl bg-white/5 hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition">
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-hidden relative">
        {/* Top Bar */}
        <header className="h-20 bg-[#0b0c14]/60 border-b border-white/10 flex items-center justify-between px-8 backdrop-blur-xl z-10">
          <div className="flex items-center gap-4">
            <h2 className="font-bold text-lg text-white">
              {activeTab === 'map' && t.liveMap}
              {activeTab === 'dashboard' && t.dashboard}
              {activeTab === 'devices' && t.devices}
              {activeTab === 'history' && t.history}
              {activeTab === 'settings' && t.settings}
            </h2>
          </div>

          {activeTab === 'map' && (
            <div className="flex items-center gap-3 bg-white/5 p-1.5 rounded-2xl border border-white/10">
              <span className="text-xs text-slate-400 px-2 font-medium">{t.mapStyle}</span>
              <button 
                onClick={() => setMapStyle('osm')} 
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition ${mapStyle === 'osm' ? 'bg-cyan-500 text-white shadow-lg shadow-cyan-500/20' : 'text-slate-400 hover:text-white'}`}
              >
                Roadmap
              </button>
              <button 
                onClick={() => setMapStyle('topo')} 
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition ${mapStyle === 'topo' ? 'bg-cyan-500 text-white shadow-lg shadow-cyan-500/20' : 'text-slate-400 hover:text-white'}`}
              >
                Topographic
              </button>
            </div>
          )}
        </header>

        {/* Content Body */}
        <div className="flex-1 overflow-auto relative flex">
          {/* Map View */}
          <div className={`flex-1 h-full relative ${activeTab === 'map' ? 'block' : 'hidden'}`}>
            <MapContainer center={centerCoord} zoom={13} style={{ width: '100%', height: '100%' }} zoomControl={false}>
              <MapController center={centerCoord} />
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url={mapStyle === 'osm' ? "https://tile.openstreetmap.org/{z}/{x}/{y}.png" : "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"}
              />
              {devices.map(d => {
                if (d.last_latitude && d.last_longitude) {
                  return (
                    <Marker key={d.id} position={[d.last_latitude, d.last_longitude]}>
                      <Popup>
                        <div className="text-sm font-sans p-1">
                          <strong className="text-cyan-400 font-bold">{d.name}</strong><br />
                          <span className="text-slate-600 text-xs">آخرین بروزرسانی: {d.last_fix_at ? new Date(d.last_fix_at).toLocaleTimeString('fa-IR') : 'نامشخص'}</span><br />
                          <span className="text-slate-600 text-xs">باتری: {d.last_battery !== null ? `${d.last_battery}%` : 'نامشخص'}</span>
                        </div>
                      </Popup>
                    </Marker>
                  );
                }
                return null;
              })}
            </MapContainer>

            {/* Floating Device Info Panel */}
            <div className="absolute bottom-6 right-6 z-[1000] bg-[#0b0c14]/90 border border-white/10 p-5 rounded-3xl shadow-2xl backdrop-blur-xl w-80 text-white">
              <div className="flex justify-between items-center mb-3 pb-3 border-b border-white/10">
                <h3 className="font-semibold text-sm text-cyan-400 flex items-center gap-2">
                  <Smartphone size={16} />
                  {t.devices}
                </h3>
                <span className="text-xs px-2.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300">
                  {devices.length} Total
                </span>
              </div>
              {devices.length === 0 ? (
                <div className="text-xs text-slate-400 text-center py-4">دستگاهی ثبت نشده است.</div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {devices.map(d => (
                    <div 
                      key={d.id} 
                      onClick={() => setSelectedDevice(d)} 
                      className={`p-3 rounded-2xl cursor-pointer transition text-xs flex justify-between items-center border ${selectedDevice?.id === d.id ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200 shadow-lg shadow-cyan-500/10' : 'bg-white/5 border-white/5 hover:bg-white/10 text-slate-300'}`}
                    >
                      <span className="font-medium">{d.name}</span>
                      <span className={`w-2 h-2 rounded-full ${d.last_seen_at && Date.now() - d.last_seen_at < 15*60*1000 ? 'bg-emerald-400 shadow-lg shadow-emerald-400/50' : 'bg-slate-500'}`} />
                    </div>
                  ))}
                </div>
              )}
              {selectedDevice && (
                <div className="mt-4 pt-4 border-t border-white/10 text-xs space-y-2 text-slate-300">
                  <div className="font-bold text-white text-sm">{selectedDevice.name}</div>
                  <div className="flex justify-between text-slate-400">
                    <span>مختصات:</span>
                    <span className="font-mono text-cyan-300">{selectedDevice.last_latitude?.toFixed(4)}, {selectedDevice.last_longitude?.toFixed(4)}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>باتری:</span>
                    <span className="text-emerald-400">{selectedDevice.last_battery !== null ? `${selectedDevice.last_battery}%` : 'نامشخص'}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>سرعت:</span>
                    <span className="text-white">{selectedDevice.last_speed !== null ? `${(selectedDevice.last_speed * 1.852).toFixed(1)} km/h` : '0'}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Dashboard View */}
          {activeTab === 'dashboard' && (
            <div className="p-8 w-full max-w-5xl mx-auto space-y-8 overflow-y-auto">
              <div className="grid grid-cols-3 gap-6">
                <div className="glass-panel p-6 rounded-3xl border border-white/10 bg-[#0b0c14]/80 backdrop-blur-xl">
                  <div className="text-slate-400 text-xs font-medium mb-2 uppercase tracking-wider">{t.totalDevices}</div>
                  <div className="text-4xl font-extrabold text-white">{devices.length}</div>
                </div>
                <div className="glass-panel p-6 rounded-3xl border border-white/10 bg-[#0b0c14]/80 backdrop-blur-xl">
                  <div className="text-slate-400 text-xs font-medium mb-2 uppercase tracking-wider">{t.onlineDevices}</div>
                  <div className="text-4xl font-extrabold text-emerald-400">{onlineCount}</div>
                </div>
                <div className="glass-panel p-6 rounded-3xl border border-white/10 bg-[#0b0c14]/80 backdrop-blur-xl">
                  <div className="text-slate-400 text-xs font-medium mb-2 uppercase tracking-wider">{t.offlineDevices}</div>
                  <div className="text-4xl font-extrabold text-slate-400">{devices.length - onlineCount}</div>
                </div>
              </div>

              <div className="glass-panel p-8 rounded-3xl border border-white/10 bg-[#0b0c14]/80 backdrop-blur-xl space-y-4">
                <h3 className="font-bold text-base text-white flex items-center gap-2">
                  <Server className="text-cyan-400" size={20} />
                  {t.serverUrlInstruction}
                </h3>
                <div className="p-4 rounded-2xl bg-[#050508]/80 border border-white/10 text-cyan-400 font-mono text-sm select-all flex items-center justify-between">
                  <span>{window.location.origin}/api/osmand/</span>
                  <span className="text-xs text-slate-500">Traccar Client OsmAnd Protocol</span>
                </div>
              </div>
            </div>
          )}

          {/* Devices View */}
          {activeTab === 'devices' && (
            <div className="p-8 w-full max-w-6xl mx-auto space-y-8 overflow-y-auto">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-xl font-bold text-white">{t.devices}</h3>
                  <p className="text-xs text-slate-400 mt-1">مدیریت دستگاه‌های ردیاب متصل</p>
                </div>
                <button onClick={() => { setShowAddDeviceModal(true); setCreatedDeviceToken(null); }} className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white text-sm font-medium shadow-lg shadow-cyan-500/20 transition flex items-center gap-2">
                  <Plus size={18} /> {t.addDevice}
                </button>
              </div>

              <div className="glass-panel rounded-3xl border border-white/10 overflow-hidden bg-[#0b0c14]/80 backdrop-blur-xl">
                <table className="w-full text-right text-sm">
                  <thead className="bg-white/5 text-slate-400 border-b border-white/10 text-xs uppercase tracking-wider">
                    <tr>
                      <th className="p-5">{t.deviceName}</th>
                      <th className="p-5">{t.platform}</th>
                      <th className="p-5">{t.status}</th>
                      <th className="p-5">{t.lastSeen}</th>
                      <th className="p-5">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {devices.map(d => {
                      const isOnline = d.last_seen_at && Date.now() - d.last_seen_at < 15 * 60 * 1000;
                      return (
                        <tr key={d.id} className="hover:bg-white/5 transition">
                          <td className="p-5 font-semibold text-white">{d.name}</td>
                          <td className="p-5 text-slate-300">{d.platform}</td>
                          <td className="p-5">
                            <span className={`px-3 py-1 rounded-xl text-xs font-medium ${isOnline ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30' : 'bg-slate-500/10 text-slate-400 border border-slate-500/30'}`}>
                              {isOnline ? t.active : t.inactive}
                            </span>
                          </td>
                          <td className="p-5 text-slate-400 text-xs">{d.last_seen_at ? new Date(d.last_seen_at).toLocaleString('fa-IR') : 'هرگز'}</td>
                          <td className="p-5 flex items-center gap-3">
                            <button onClick={async () => {
                              const res = await fetch(`/api/devices/${d.id}/regenerate-token`, { method: 'POST' });
                              const data = await res.json();
                              if (res.ok) {
                                alert(`توکن جدید:
${data.identifier}`);
                              }
                            }} title={t.regenerateToken} className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-cyan-400 transition"><RefreshCw size={16} /></button>
                            <button onClick={() => deleteDevice(d.id)} title={t.delete} className="p-2 rounded-xl bg-white/5 hover:bg-red-500/20 text-red-400 transition"><Trash2 size={16} /></button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Add Device Modal */}
              {showAddDeviceModal && (
                <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50 backdrop-blur-md">
                  <div className="glass-panel border border-white/10 p-8 rounded-3xl w-full max-w-md space-y-6 bg-[#0b0c14] shadow-2xl">
                    <h3 className="font-bold text-white text-lg">{t.addDevice}</h3>
                    {!createdDeviceToken ? (
                      <form onSubmit={createDevice} className="space-y-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-400 mb-1.5">{t.deviceName}</label>
                          <input type="text" value={newDeviceName} onChange={e => setNewDeviceName(e.target.value)} required className="w-full bg-[#050508] border border-white/10 rounded-2xl p-3 text-white focus:outline-none focus:border-cyan-500 text-sm" placeholder="مثلاً: گوشی سامسونگ" />
                        </div>
                        <div className="flex justify-end gap-3 pt-2">
                          <button type="button" onClick={() => setShowAddDeviceModal(false)} className="px-5 py-2.5 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-medium transition">{t.cancel}</button>
                          <button type="submit" className="px-5 py-2.5 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-white text-sm font-medium shadow-lg shadow-cyan-500/20 transition">{t.save}</button>
                        </div>
                      </form>
                    ) : (
                      <div className="space-y-5">
                        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs leading-relaxed">
                          {t.tokenWarning}
                        </div>
                        <div className="p-4 rounded-2xl bg-[#050508] border border-white/10 font-mono text-cyan-400 text-xs select-all break-all">
                          {createdDeviceToken}
                        </div>
                        <div>
                          <div className="text-xs font-medium text-slate-400 mb-1.5">{t.serverUrlInstruction}</div>
                          <div className="p-4 rounded-2xl bg-[#050508] border border-white/10 font-mono text-cyan-400 text-xs select-all">
                            {window.location.origin}/api/osmand/
                          </div>
                        </div>
                        <button onClick={() => setShowAddDeviceModal(false)} className="w-full py-3 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-white text-sm font-medium shadow-lg shadow-cyan-500/20 transition">بستن</button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* History View */}
          {activeTab === 'history' && (
            <div className="p-8 w-full max-w-6xl mx-auto space-y-8 overflow-y-auto">
              <div className="glass-panel p-6 rounded-3xl border border-white/10 bg-[#0b0c14]/80 backdrop-blur-xl flex items-center gap-6">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">انتخاب دستگاه</label>
                  <select value={selectedDevice?.id || ''} onChange={e => setSelectedDevice(devices.find(d => d.id === e.target.value))} className="bg-[#050508] border border-white/10 text-white text-sm rounded-2xl px-4 py-2.5 focus:outline-none focus:border-cyan-500">
                    {devices.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <button onClick={loadHistory} className="mt-6 px-6 py-2.5 bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white text-sm font-medium rounded-2xl shadow-lg shadow-cyan-500/20 transition">{t.loadHistory}</button>
              </div>

              <div className="glass-panel rounded-3xl border border-white/10 overflow-hidden bg-[#0b0c14]/80 backdrop-blur-xl">
                <table className="w-full text-right text-sm">
                  <thead className="bg-white/5 text-slate-400 border-b border-white/10 text-xs uppercase tracking-wider">
                    <tr>
                      <th className="p-5">زمان ثبت</th>
                      <th className="p-5">مختصات</th>
                      <th className="p-5">سرعت</th>
                      <th className="p-5">باتری</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {historyPositions.map(p => (
                      <tr key={p.id} className="hover:bg-white/5 transition">
                        <td className="p-5 text-slate-300 text-xs">{new Date(p.fix_time).toLocaleString('fa-IR')}</td>
                        <td className="p-5 font-mono text-xs text-cyan-400">{p.latitude.toFixed(4)}, {p.longitude.toFixed(4)}</td>
                        <td className="p-5 text-slate-300">{p.speed !== null ? `${(p.speed * 1.852).toFixed(1)} km/h` : '-'}</td>
                        <td className="p-5 text-slate-300">{p.battery !== null ? `${p.battery}%` : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Settings View */}
          {activeTab === 'settings' && (
            <div className="p-8 w-full max-w-2xl mx-auto space-y-8 overflow-y-auto">
              <div className="glass-panel p-8 rounded-3xl border border-white/10 bg-[#0b0c14]/80 backdrop-blur-xl space-y-6">
                <h3 className="font-bold text-white text-lg">تنظیمات حساب کاربری</h3>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">{t.email}</label>
                  <input type="email" disabled value={user.email} className="w-full bg-[#050508]/60 border border-white/10 rounded-2xl p-3 text-slate-400 text-sm cursor-not-allowed" />
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
