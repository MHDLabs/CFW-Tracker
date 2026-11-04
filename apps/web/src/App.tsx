import React, { useState, useEffect } from 'react';
import { LayoutDashboard, Map as MapIcon, Smartphone, History, Settings, LogOut, Plus, RefreshCw, Trash2, AlertTriangle } from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { dict } from './i18n';

import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
  iconUrl: icon,
  shadowUrl: iconShadow,
  iconAnchor: [12, 41]
});
L.Marker.prototype.options.icon = DefaultIcon;

function MapController({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.setView(center, map.getZoom(), { animate: true });
    }
  }, [center, map]);
  return null;
}

export default function App() {
  const [lang, setLang] = useState<'fa' | 'en'>('fa');
  const t = dict[lang];
  const dir = lang === 'fa' ? 'rtl' : 'ltr';

  const [user, setUser] = useState<any>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [isInitialized, setIsInitialized] = useState<boolean | null>(null);

  const [activeTab, setActiveTab] = useState<'dashboard' | 'map' | 'devices' | 'history' | 'settings'>('map');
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

  const [mapStyle, setMapStyle] = useState<'osm' | 'topo'>('osm');
  const [historyPositions, setHistoryPositions] = useState<any[]>([]);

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
                last_bearing: msg.position.bearing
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
        // Automatically login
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
    if (!confirm('آیا از حذف این دستگاه اطمینان دارید؟')) return;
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
    return <div className="flex items-center justify-center h-screen bg-[#0d1117] text-white">در حال بارگذاری...</div>;
  }

  if (!user) {
    return (
      <div className="flex items-center justify-center h-screen bg-[#0d1117] p-4" dir={dir}>
        <div className="bg-[#161b22] border border-[#30363d] p-8 rounded-xl shadow-2xl w-full max-w-md">
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-xl font-bold text-white">MHDLabs GPS</h1>
            <button onClick={() => setLang(lang === 'fa' ? 'en' : 'fa')} className="text-xs text-blue-400 hover:underline">
              {lang === 'fa' ? 'English' : 'فارسی'}
            </button>
          </div>

          {authError && <div className="bg-red-900/50 border border-red-500 text-red-200 p-3 rounded mb-4 text-sm">{authError}</div>}
          {setupSuccess && <div className="bg-emerald-900/50 border border-emerald-500 text-emerald-200 p-3 rounded mb-4 text-sm">{setupSuccess}</div>}

          {!isInitialized ? (
            <div>
              <div className="bg-blue-950/50 border border-blue-500 text-blue-200 p-3 rounded mb-4 text-xs">
                {lang === 'fa' ? 'راه‌اندازی اولیه: لطفاً حساب مدیریت سیستم را ایجاد کنید.' : 'First-run setup: Please create the system administrator account.'}
              </div>
              <form onSubmit={handleSetup} className="space-y-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">{t.email}</label>
                  <input type="email" value={email} onChange={e => setEmail(e.target.value)} required className="w-full bg-[#0d1117] border border-[#30363d] rounded p-2 text-white focus:outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">{t.password}</label>
                  <input type="password" value={password} onChange={e => setPassword(e.target.value)} required className="w-full bg-[#0d1117] border border-[#30363d] rounded p-2 text-white focus:outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">{lang === 'fa' ? 'تکرار رمز عبور' : 'Confirm Password'}</label>
                  <input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required className="w-full bg-[#0d1117] border border-[#30363d] rounded p-2 text-white focus:outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">{t.setupToken}</label>
                  <input type="password" placeholder={lang === 'fa' ? 'توکن امنیتی SETUP_TOKEN' : 'Security SETUP_TOKEN'} value={setupTokenInput} onChange={e => setSetupTokenInput(e.target.value)} required className="w-full bg-[#0d1117] border border-[#30363d] rounded p-2 text-white text-sm focus:outline-none focus:border-blue-500" />
                </div>
                <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-medium py-2 rounded transition">{t.submitSetup}</button>
              </form>
            </div>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">{t.email}</label>
                <input type="email" value={email} onChange={e => setEmail(e.target.value)} required className="w-full bg-[#0d1117] border border-[#30363d] rounded p-2 text-white focus:outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">{t.password}</label>
                <input type="password" value={password} onChange={e => setPassword(e.target.value)} required className="w-full bg-[#0d1117] border border-[#30363d] rounded p-2 text-white focus:outline-none focus:border-blue-500" />
              </div>
              <button type="submit" className="w-full bg-blue-600 hover:bg-blue-500 text-white font-medium py-2 rounded transition">{t.submitLogin}</button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const onlineCount = devices.filter(d => d.last_seen_at && Date.now() - d.last_seen_at < 15 * 60 * 1000).length;
  const centerCoord: [number, number] = (selectedDevice && selectedDevice.last_latitude && selectedDevice.last_longitude)
    ? [selectedDevice.last_latitude, selectedDevice.last_longitude]
    : [35.6892, 51.3890];

  return (
    <div className="flex h-screen bg-[#0d1117] overflow-hidden" dir={dir}>
      {/* Sidebar */}
      <div className="w-64 bg-[#161b22] border-l border-[#30363d] flex flex-col">
        <div className="p-4 border-b border-[#30363d] flex justify-between items-center">
          <h1 className="font-bold text-white text-lg">MHDLabs GPS</h1>
          <button onClick={() => setLang(lang === 'fa' ? 'en' : 'fa')} className="text-xs text-blue-400 hover:underline">
            {lang === 'fa' ? 'EN' : 'فا'}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-1">
          <button onClick={() => setActiveTab('map')} className={`w-full flex items-center gap-3 px-3 py-2 rounded text-sm font-medium transition ${activeTab === 'map' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-[#21262d] hover:text-white'}`}>
            <MapIcon size={18} /> {t.liveMap}
          </button>
          <button onClick={() => setActiveTab('dashboard')} className={`w-full flex items-center gap-3 px-3 py-2 rounded text-sm font-medium transition ${activeTab === 'dashboard' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-[#21262d] hover:text-white'}`}>
            <LayoutDashboard size={18} /> {t.dashboard}
          </button>
          <button onClick={() => setActiveTab('devices')} className={`w-full flex items-center gap-3 px-3 py-2 rounded text-sm font-medium transition ${activeTab === 'devices' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-[#21262d] hover:text-white'}`}>
            <Smartphone size={18} /> {t.devices}
          </button>
          <button onClick={() => setActiveTab('history')} className={`w-full flex items-center gap-3 px-3 py-2 rounded text-sm font-medium transition ${activeTab === 'history' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-[#21262d] hover:text-white'}`}>
            <History size={18} /> {t.history}
          </button>
          <button onClick={() => setActiveTab('settings')} className={`w-full flex items-center gap-3 px-3 py-2 rounded text-sm font-medium transition ${activeTab === 'settings' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-[#21262d] hover:text-white'}`}>
            <Settings size={18} /> {t.settings}
          </button>
        </div>
        <div className="p-4 border-t border-[#30363d] flex items-center justify-between">
          <span className="text-xs text-gray-400 truncate">{user.email}</span>
          <button onClick={handleLogout} title={t.logout} className="text-red-400 hover:text-red-300"><LogOut size={18} /></button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Navbar */}
        <div className="h-14 bg-[#161b22] border-b border-[#30363d] flex items-center justify-between px-6">
          <h2 className="font-semibold text-white">
            {activeTab === 'map' && t.liveMap}
            {activeTab === 'dashboard' && t.dashboard}
            {activeTab === 'devices' && t.devices}
            {activeTab === 'history' && t.history}
            {activeTab === 'settings' && t.settings}
          </h2>
          {activeTab === 'map' && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-400">{t.mapStyle}</span>
              <select value={mapStyle} onChange={e => setMapStyle(e.target.value as any)} className="bg-[#0d1117] border border-[#30363d] text-white text-xs rounded p-1.5 focus:outline-none">
                <option value="osm">OpenStreetMap (Roadmap)</option>
                <option value="topo">OpenTopoMap (Topographic)</option>
              </select>
            </div>
          )}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-auto bg-[#0d1117] relative flex">
          {/* Map View */}
          <div className={`flex-1 h-full relative ${activeTab === 'map' ? 'block' : 'hidden'}`}>
            <MapContainer center={centerCoord} zoom={13} style={{ width: '100%', height: '100%' }}>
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
                        <div className="text-sm font-sans">
                          <strong>{d.name}</strong><br />
                          آخرین بروزرسانی: {d.last_fix_at ? new Date(d.last_fix_at).toLocaleTimeString('fa-IR') : 'نامشخص'}<br />
                          باتری: {d.last_battery !== null ? `${d.last_battery}%` : 'نامشخص'}
                        </div>
                      </Popup>
                    </Marker>
                  );
                }
                return null;
              })}
            </MapContainer>

            {/* Device selection floating panel */}
            <div className="absolute bottom-6 right-6 z-[1000] bg-[#161b22]/90 border border-[#30363d] p-4 rounded-xl shadow-xl backdrop-blur w-80 text-white">
              <h3 className="font-semibold text-sm mb-2 border-b border-[#30363d] pb-2">{t.devices}</h3>
              {devices.length === 0 ? (
                <div className="text-xs text-gray-400">دستگاهی ثبت نشده است.</div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {devices.map(d => (
                    <div key={d.id} onClick={() => setSelectedDevice(d)} className={`p-2 rounded cursor-pointer transition text-xs flex justify-between items-center ${selectedDevice?.id === d.id ? 'bg-blue-600 text-white' : 'bg-[#0d1117] hover:bg-[#21262d] text-gray-300'}`}>
                      <span className="font-medium">{d.name}</span>
                      <span className={`w-2 h-2 rounded-full ${d.last_seen_at && Date.now() - d.last_seen_at < 15*60*1000 ? 'bg-emerald-500' : 'bg-gray-500'}`} />
                    </div>
                  ))}
                </div>
              )}
              {selectedDevice && (
                <div className="mt-3 pt-3 border-t border-[#30363d] text-xs space-y-1 text-gray-300">
                  <div className="font-semibold text-white">{selectedDevice.name}</div>
                  <div>مختصات: {selectedDevice.last_latitude?.toFixed(4)}, {selectedDevice.last_longitude?.toFixed(4)}</div>
                  <div className="flex justify-between">
                    <span>باتری: {selectedDevice.last_battery !== null ? `${selectedDevice.last_battery}%` : 'نامشخص'}</span>
                    <span>سرعت: {selectedDevice.last_speed !== null ? `${(selectedDevice.last_speed * 1.852).toFixed(1)} km/h` : '0'}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Dashboard View */}
          {activeTab === 'dashboard' && (
            <div className="p-8 w-full max-w-4xl mx-auto space-y-6">
              <div className="grid grid-cols-3 gap-6">
                <div className="bg-[#161b22] border border-[#30363d] p-6 rounded-xl">
                  <div className="text-gray-400 text-sm mb-1">{t.totalDevices}</div>
                  <div className="text-3xl font-bold text-white">{devices.length}</div>
                </div>
                <div className="bg-[#161b22] border border-[#30363d] p-6 rounded-xl">
                  <div className="text-gray-400 text-sm mb-1">{t.onlineDevices}</div>
                  <div className="text-3xl font-bold text-emerald-400">{onlineCount}</div>
                </div>
                <div className="bg-[#161b22] border border-[#30363d] p-6 rounded-xl">
                  <div className="text-gray-400 text-sm mb-1">{t.offlineDevices}</div>
                  <div className="text-3xl font-bold text-gray-400">{devices.length - onlineCount}</div>
                </div>
              </div>

              <div className="bg-[#161b22] border border-[#30363d] p-6 rounded-xl">
                <h3 className="font-semibold text-white mb-4">{t.serverUrlInstruction}</h3>
                <div className="bg-[#0d1117] border border-[#30363d] p-3 rounded text-blue-400 font-mono text-sm select-all">
                  {window.location.origin}/api/osmand/
                </div>
              </div>
            </div>
          )}

          {/* Devices View */}
          {activeTab === 'devices' && (
            <div className="p-8 w-full max-w-5xl mx-auto space-y-6">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-bold text-white">{t.devices}</h3>
                <button onClick={() => { setShowAddDeviceModal(true); setCreatedDeviceToken(null); }} className="bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-4 py-2 rounded flex items-center gap-2 transition">
                  <Plus size={16} /> {t.addDevice}
                </button>
              </div>

              <div className="bg-[#161b22] border border-[#30363d] rounded-xl overflow-hidden">
                <table className="w-full text-right text-sm">
                  <thead className="bg-[#21262d] text-gray-400 border-b border-[#30363d]">
                    <tr>
                      <th className="p-4">{t.deviceName}</th>
                      <th className="p-4">{t.platform}</th>
                      <th className="p-4">{t.status}</th>
                      <th className="p-4">{t.lastSeen}</th>
                      <th className="p-4">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#30363d]">
                    {devices.map(d => {
                      const isOnline = d.last_seen_at && Date.now() - d.last_seen_at < 15 * 60 * 1000;
                      return (
                        <tr key={d.id} className="hover:bg-[#21262d]/50 transition">
                          <td className="p-4 font-medium text-white">{d.name}</td>
                          <td className="p-4 text-gray-300">{d.platform}</td>
                          <td className="p-4">
                            <span className={`px-2 py-1 rounded text-xs ${isOnline ? 'bg-emerald-900/50 text-emerald-300 border border-emerald-500' : 'bg-gray-800 text-gray-400 border border-gray-600'}`}>
                              {isOnline ? t.active : t.inactive}
                            </span>
                          </td>
                          <td className="p-4 text-gray-400">{d.last_seen_at ? new Date(d.last_seen_at).toLocaleString('fa-IR') : 'هرگز'}</td>
                          <td className="p-4 flex items-center gap-3">
                            <button onClick={async () => {
                              const res = await fetch(`/api/devices/${d.id}/regenerate-token`, { method: 'POST' });
                              const data = await res.json();
                              if (res.ok) {
                                alert(`توکن جدید:
${data.identifier}`);
                              }
                            }} title={t.regenerateToken} className="text-blue-400 hover:text-blue-300"><RefreshCw size={16} /></button>
                            <button onClick={() => deleteDevice(d.id)} title={t.delete} className="text-red-400 hover:text-red-300"><Trash2 size={16} /></button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Add Device Modal */}
              {showAddDeviceModal && (
                <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
                  <div className="bg-[#161b22] border border-[#30363d] p-6 rounded-xl w-full max-w-md space-y-4">
                    <h3 className="font-bold text-white text-lg">{t.addDevice}</h3>
                    {!createdDeviceToken ? (
                      <form onSubmit={createDevice} className="space-y-4">
                        <div>
                          <label className="block text-sm text-gray-400 mb-1">{t.deviceName}</label>
                          <input type="text" value={newDeviceName} onChange={e => setNewDeviceName(e.target.value)} required className="w-full bg-[#0d1117] border border-[#30363d] rounded p-2 text-white focus:outline-none focus:border-blue-500" />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => setShowAddDeviceModal(false)} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded text-sm">{t.cancel}</button>
                          <button type="submit" className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded text-sm">{t.save}</button>
                        </div>
                      </form>
                    ) : (
                      <div className="space-y-4">
                        <div className="bg-emerald-950/50 border border-emerald-500 p-4 rounded text-emerald-200 text-xs">
                          {t.tokenWarning}
                        </div>
                        <div className="bg-[#0d1117] p-3 rounded font-mono text-blue-400 text-sm select-all break-all">
                          {createdDeviceToken}
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-gray-300 mb-1">{t.serverUrlInstruction}</div>
                          <div className="bg-[#0d1117] p-3 rounded font-mono text-blue-400 text-xs select-all">
                            {window.location.origin}/api/osmand/
                          </div>
                        </div>
                        <button onClick={() => setShowAddDeviceModal(false)} className="w-full bg-blue-600 hover:bg-blue-500 text-white py-2 rounded text-sm font-medium">بستن</button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* History View */}
          {activeTab === 'history' && (
            <div className="p-8 w-full max-w-5xl mx-auto space-y-6">
              <div className="bg-[#161b22] border border-[#30363d] p-6 rounded-xl flex items-center gap-4">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">انتخاب دستگاه</label>
                  <select value={selectedDevice?.id || ''} onChange={e => setSelectedDevice(devices.find(d => d.id === e.target.value))} className="bg-[#0d1117] border border-[#30363d] text-white text-sm rounded p-2 focus:outline-none">
                    {devices.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <button onClick={loadHistory} className="mt-5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-6 py-2 rounded transition">{t.loadHistory}</button>
              </div>

              <div className="bg-[#161b22] border border-[#30363d] rounded-xl overflow-hidden">
                <table className="w-full text-right text-sm">
                  <thead className="bg-[#21262d] text-gray-400 border-b border-[#30363d]">
                    <tr>
                      <th className="p-4">زمان ثبت</th>
                      <th className="p-4">مختصات</th>
                      <th className="p-4">سرعت</th>
                      <th className="p-4">باتری</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#30363d]">
                    {historyPositions.map(p => (
                      <tr key={p.id} className="hover:bg-[#21262d]/50 transition">
                        <td className="p-4 text-gray-300">{new Date(p.fix_time).toLocaleString('fa-IR')}</td>
                        <td className="p-4 font-mono text-xs text-blue-400">{p.latitude.toFixed(4)}, {p.longitude.toFixed(4)}</td>
                        <td className="p-4 text-gray-300">{p.speed !== null ? `${(p.speed * 1.852).toFixed(1)} km/h` : '-'}</td>
                        <td className="p-4 text-gray-300">{p.battery !== null ? `${p.battery}%` : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Settings View */}
          {activeTab === 'settings' && (
            <div className="p-8 w-full max-w-2xl mx-auto space-y-6">
              <div className="bg-[#161b22] border border-[#30363d] p-6 rounded-xl space-y-4">
                <h3 className="font-bold text-white text-lg">تنظیمات حساب کاربری</h3>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">{t.email}</label>
                  <input type="email" disabled value={user.email} className="w-full bg-[#0d1117] border border-[#30363d] rounded p-2 text-gray-400 cursor-not-allowed" />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
