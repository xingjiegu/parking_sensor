/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Settings,
  Terminal,
  Network,
  Smartphone,
  Info,
  ChevronLeft,
  ChevronRight,
  Pencil,
  CheckCircle,
  Bluetooth,
  Signal,
  Battery,
  RefreshCw,
  Send,
  Trash2,
  Share2,
  Search,
  Zap,
  Clock,
  Activity,
  Shield,
  Wifi,
  MoreHorizontal,
  ArrowLeft,
  ArrowRight,
  Download,
  AlertTriangle,
  Cpu,
  LayoutDashboard,
  Database,
  Home,
  Cloud,
  History
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { bleService } from './services/bleService';
import { supabase } from './lib/supabase';

// --- Types ---

type Tab = 'welcome' | 'discovery' | 'logs' | 'config' | 'protocol' | 'dfu' | 'about' | 'database';
type ConfigTab = 'device' | 'lorawan' | 'sensors';
type LoraMode = 'ABP' | 'OTAA';

interface Device {
  id: string;
  name: string;
  mac: string;
  rssi: number;
  status: 'connected' | 'disconnected' | 'connecting';
}

interface LogEntry {
  id: string;
  timestamp: string;
  source: 'host' | 'device';
  type: 'info' | 'error' | 'success' | 'warning' | 'tx' | 'rx';
  message: string;
  color?: string;
}

// --- Mock Data ---

const MOCK_DEVICE: Device = {
  id: '1',
  name: 'Parking_Sensor_01',
  mac: 'CC:CC:5A:A8:E3:67',
  rssi: -38,
  status: 'connected'
};

const INITIAL_LOGS: LogEntry[] = [
  { id: '1', timestamp: '14:32:01', source: 'host', type: 'info', message: 'Scanning for peripherals...' },
  { id: '2', timestamp: '14:32:04', source: 'host', type: 'success', message: 'Connection established: PS-9921' },
  { id: '3', timestamp: '14:32:05', source: 'host', type: 'info', message: 'Service discovery complete (0x180F, 0xFF01)' },
  { id: '4', timestamp: '14:32:06', source: 'host', type: 'tx', message: 'Write Command: 0x01 (Reboot)' },
  { id: '5', timestamp: '14:32:10', source: 'host', type: 'info', message: 'MTU updated to 247 bytes' },
  { id: '6', timestamp: '14:31:58', source: 'device', type: 'success', message: '[BOOT] System initialized v1.0.4' },
  { id: '7', timestamp: '14:32:00', source: 'device', type: 'info', message: '[RADAR] Background noise calibration: 12dB' },
  { id: '8', timestamp: '14:32:04', source: 'device', type: 'success', message: '[BLE] Peer connected (Central: iPhone)' },
  { id: '9', timestamp: '14:32:06', source: 'device', type: 'rx', message: '[PROTO] RX CMD: 0x01, LEN: 0' },
  { id: '10', timestamp: '14:32:06', source: 'device', type: 'warning', message: '[SYS] Warm reboot initiated by host...' },
  { id: '11', timestamp: '14:32:08', source: 'device', type: 'info', message: '[BATT] 3.82V, Temp: 24°C' },
];

// --- Components ---

const StatusBar = () => (
  <div className="flex justify-between items-center px-6 py-3 w-full shrink-0 z-50">
    <span className="text-sm font-bold text-slate-900 dark:text-white">9:41</span>
    <div className="flex gap-1.5 items-center text-slate-900 dark:text-white">
      <Signal size={14} strokeWidth={2.5} />
      <Wifi size={14} strokeWidth={2.5} />
      <Battery size={18} strokeWidth={2.5} className="rotate-0" />
    </div>
  </div>
);

const BottomNav = ({ activeTab, onTabChange }: { activeTab: Tab, onTabChange: (tab: Tab) => void }) => {
  const navItems = [
    { id: 'welcome', label: 'Home', icon: Home },
    { id: 'discovery', label: 'BLE', icon: Bluetooth },
    { id: 'database', label: 'Cloud', icon: Cloud },
    { id: 'logs', label: 'Logs', icon: Terminal },
    { id: 'config', label: 'Config', icon: Settings },
  ];

  if (activeTab === 'welcome') return null; // Hide on welcome screen

  return (
    <nav className="w-full bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border-t border-slate-200 dark:border-slate-800 px-2 pb-8 pt-2 flex justify-around items-center z-50 shrink-0">
      {navItems.map((item) => (
        <button
          key={item.id}
          onClick={() => onTabChange(item.id as Tab)}
          className={`flex flex-col items-center justify-center flex-1 gap-1 py-1 transition-all ${activeTab === item.id ? 'text-blue-500 scale-110' : 'text-slate-400 dark:text-slate-500'
            }`}
        >
          <item.icon size={22} strokeWidth={activeTab === item.id ? 2.5 : 2} />
          <span className="text-[9px] font-bold uppercase tracking-wider">{item.label}</span>
          {activeTab === item.id && (
            <motion.div layoutId="nav-dot" className="w-1 h-1 bg-blue-500 rounded-full mt-0.5" />
          )}
        </button>
      ))}
    </nav>
  );
};

const Header = ({ title, leftAction, rightAction }: { title: string, leftAction?: React.ReactNode, rightAction?: React.ReactNode }) => (
  <header className="sticky top-0 z-40 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
    <div className="px-4 h-14 flex items-center justify-between">
      <div className="w-20 flex justify-start">{leftAction}</div>
      <h1 className="text-lg font-bold text-slate-900 dark:text-white truncate">{title}</h1>
      <div className="w-20 flex justify-end">{rightAction}</div>
    </div>
  </header>
);

const StatusBadge = ({ connected, deviceName }: { connected: boolean, deviceName?: string }) => (
  <div className="absolute bottom-24 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-[#1C1C1E]/95 dark:bg-slate-100/95 backdrop-blur-sm text-white dark:text-black px-5 py-2.5 rounded-full text-[13px] font-medium shadow-2xl z-40 min-w-[220px] justify-center pointer-events-none">
    <div className={`w-2 h-2 rounded-full ${connected ? 'bg-green-500 animate-pulse' : 'bg-slate-400'}`}></div>
    <span className="tracking-wide">{connected ? `Connected : ${deviceName || 'Parking_Sensor_01'}` : 'Status : Disconnected'}</span>
  </div>
);

// --- Screens ---

const WelcomeScreen = ({ onSelect }: { onSelect: (tab: Tab) => void }) => {
  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950 p-8">
      <div className="mt-12 mb-12">
        <h1 className="text-4xl font-black text-slate-900 dark:text-white mb-2 tracking-tight">Nordic</h1>
        <h2 className="text-2xl font-bold text-blue-500">Sensor Assistant</h2>
        <p className="text-slate-500 mt-4 font-medium">Remote configuration and cloud data management for RF54 series devices.</p>
      </div>

      <div className="space-y-6">
        <motion.div
          whileHover={{ y: -5 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => onSelect('discovery')}
          className="bg-white dark:bg-slate-900 p-8 rounded-[40px] border border-slate-200 dark:border-slate-800 shadow-xl shadow-blue-500/5 cursor-pointer group"
        >
          <div className="w-16 h-16 bg-blue-500 rounded-3xl flex items-center justify-center text-white mb-6 shadow-lg shadow-blue-500/30">
            <Bluetooth size={32} />
          </div>
          <h3 className="text-xl font-black text-slate-900 dark:text-white mb-2 group-hover:text-blue-500 transition-colors">Real-time Config</h3>
          <p className="text-sm text-slate-500 font-medium font-bold">Connect directly to a sensor via BLE to modify parameters and view live logs.</p>
        </motion.div>

        <motion.div
          whileHover={{ y: -5 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => onSelect('database')}
          className="bg-white dark:bg-slate-900 p-8 rounded-[40px] border border-slate-200 dark:border-slate-800 shadow-xl shadow-slate-500/5 cursor-pointer group"
        >
          <div className="w-16 h-16 bg-slate-900 dark:bg-slate-100 rounded-3xl flex items-center justify-center text-white dark:text-slate-900 mb-6">
            <Cloud size={32} />
          </div>
          <h3 className="text-xl font-black text-slate-900 dark:text-white mb-2 group-hover:text-blue-500 transition-colors">Cloud Database</h3>
          <p className="text-sm text-slate-500 font-medium font-bold">Query stored configuration history and device registry from the cloud.</p>
        </motion.div>
      </div>

      <div className="mt-auto text-center opacity-30">
        <Smartphone size={32} className="mx-auto mb-2" />
        <p className="text-[10px] font-black tracking-widest uppercase italic">Version 2.5.0 Enterprise-Core</p>
      </div>
    </div>
  );
};

const DatabaseScreen = () => {
  const [devices, setDevices] = useState<any[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<any | null>(null);
  const [configs, setConfigs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchDevices();
  }, []);

  const fetchDevices = async () => {
    setLoading(true);
    const { data, error } = await supabase.from('devices').select('*').order('last_seen', { ascending: false });
    if (!error) setDevices(data || []);
    setLoading(false);
  };

  const fetchConfigs = async (ble_mac: string) => {
    setLoading(true);
    const { data, error } = await supabase.from('configurations').select('*').eq('ble_mac', ble_mac);
    if (!error) setConfigs(data || []);
    setLoading(false);
  };

  if (selectedDevice) {
    return (
      <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950">
        <Header
          title={selectedDevice.name || 'Device Detail'}
          leftAction={
            <button onClick={() => setSelectedDevice(null)} className="text-blue-500 flex items-center gap-1 font-black">
              <ChevronLeft size={20} />
              <span className="text-sm">LIST</span>
            </button>
          }
        />

        <div className="p-6 overflow-y-auto pb-32">
          <div className="bg-white dark:bg-slate-900 rounded-[32px] p-6 border border-slate-200 dark:border-slate-800 shadow-sm mb-6">
            <div className="flex items-center gap-4 mb-4">
              <div className="w-12 h-12 bg-blue-500/10 rounded-2xl flex items-center justify-center text-blue-500">
                <Bluetooth size={24} />
              </div>
              <div>
                <h3 className="font-black text-slate-900 dark:text-white uppercase tracking-tight">{selectedDevice.name}</h3>
                <p className="text-xs font-mono text-slate-500 tracking-tighter">{selectedDevice.ble_mac}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 border-t border-slate-100 dark:border-slate-800 pt-4">
              <div>
                <p className="text-[10px] font-black text-slate-400 uppercase mb-1 tracking-widest">LoRa DevEUI</p>
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">{selectedDevice.dev_eui || 'N/A'}</p>
              </div>
              <div>
                <p className="text-[10px] font-black text-slate-400 uppercase mb-1 tracking-widest">LoRa DevAddr</p>
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">{selectedDevice.dev_addr || 'N/A'}</p>
              </div>
              <div>
                <p className="text-[10px] font-black text-slate-400 uppercase mb-1 tracking-widest">Firmware</p>
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">{selectedDevice.fw_version || 'N/A'}</p>
              </div>
              <div>
                <p className="text-[10px] font-black text-slate-400 uppercase mb-1 tracking-widest">Hardware</p>
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">{selectedDevice.hw_version || 'N/A'}</p>
              </div>
              <div className="col-span-2">
                <p className="text-[10px] font-black text-slate-400 uppercase mb-1 tracking-widest">Last Sync</p>
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {new Date(selectedDevice.last_seen).toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          <h3 className="px-3 mb-4 text-[11px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-2">
            <History size={14} />
            Stored Cloud Configuration
          </h3>

          {loading ? (
            <div className="p-12 text-center text-slate-400 font-bold animate-pulse">Fetching Cloud Registry...</div>
          ) : (
            <div className="space-y-3">
              {configs.length === 0 ? (
                <div className="p-10 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-[32px] text-center text-slate-400 text-sm font-medium">
                  No parameters stored for this device in the cloud.
                </div>
              ) : (
                configs.map((c: any) => (
                  <div key={c.id} className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex justify-between items-center shadow-sm hover:border-blue-500/30 transition-colors">
                    <span className="font-black text-slate-700 dark:text-slate-300 text-xs tracking-wide">{c.key}</span>
                    <span className="font-mono text-blue-500 font-black text-sm">{c.value}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950">
      <Header title="Cloud Registry" />

      <div className="p-6 overflow-y-auto pb-32">
        <div className="flex items-center justify-between mb-6 px-1">
          <div>
            <h2 className="text-2xl font-black text-slate-900 dark:text-white">Devices</h2>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Global Device Index</p>
          </div>
          <button onClick={fetchDevices} className="p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-blue-500 hover:rotate-180 transition-transform duration-500 shadow-sm">
            <RefreshCw size={20} />
          </button>
        </div>

        {loading && devices.length === 0 ? (
          <div className="p-12 text-center text-slate-400 font-bold animate-pulse tracking-widest uppercase text-xs">Syncing Shared Registry...</div>
        ) : (
          <div className="space-y-4">
            {devices.length === 0 ? (
              <div className="p-10 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-[40px] text-center opacity-40">
                <Cloud size={48} className="mx-auto mb-4 text-slate-300" />
                <p className="text-sm font-bold">No devices found in cloud database</p>
              </div>
            ) : (
              devices.map(d => (
                <motion.div
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    setSelectedDevice(d);
                    fetchConfigs(d.ble_mac);
                  }}
                  key={d.ble_mac}
                  className="bg-white dark:bg-slate-900 p-5 rounded-[28px] border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between group cursor-pointer active:border-blue-500/50 hover:shadow-lg hover:shadow-blue-500/5 transition-all"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center text-slate-400 group-hover:bg-blue-500/10 group-hover:text-blue-500 transition-colors">
                      <Cpu size={24} />
                    </div>
                    <div>
                      <h4 className="font-black text-slate-900 dark:text-white tracking-tight">{d.name || 'Unknown Device'}</h4>
                      <p className="text-[10px] font-mono text-slate-400 tracking-tighter uppercase">{d.ble_mac}</p>
                    </div>
                  </div>
                  <ChevronRight size={20} className="text-slate-200 group-hover:text-blue-500 transition-colors" />
                </motion.div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const DiscoveryScreen = ({ onConnect }: { onConnect: () => void }) => {
  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950">
      <div className="px-6 py-8 flex flex-col gap-1">
        <h1 className="text-3xl font-black tracking-tight text-blue-500">Discovery</h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">Searching for RF54 Sensors</p>
      </div>

      <div className="px-6 mb-8">
        <button
          onClick={onConnect}
          className="w-full bg-blue-500 hover:bg-blue-600 active:scale-95 transition-all text-white font-bold py-4 rounded-2xl flex items-center justify-center gap-3 shadow-lg shadow-blue-500/20"
        >
          <Zap size={20} />
          Scan for Devices
        </button>
      </div>

      <div className="px-6 flex-1 overflow-y-auto pb-32">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            Status
          </h2>
        </div>

        <div className="space-y-4">
          <div className="p-10 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-3xl flex flex-col items-center text-center opacity-40">
            <Bluetooth size={48} className="mb-3 text-slate-300 dark:text-slate-700" />
            <p className="text-sm text-slate-400 font-medium max-w-[200px]">Click scan to find Nordic RF54 series sensors nearby</p>
          </div>
        </div>
      </div>
    </div>
  );
};

const LogsScreen = ({ logs, onClear }: { logs: LogEntry[], onClear: () => void }) => {
  const getTypeColor = (type: string) => {
    switch (type) {
      case 'success': return 'text-emerald-500';
      case 'error': return 'text-rose-500';
      case 'warning': return 'text-amber-500';
      case 'tx': return 'text-blue-500';
      case 'rx': return 'text-purple-500';
      default: return 'text-slate-500';
    }
  };

  const handleExport = async () => {
    const json = JSON.stringify(logs, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nordic_logs_${Date.now()}.json`;
    a.click();
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950">
      <Header
        title="Console Logs"
        leftAction={
          <button className="text-blue-500 flex items-center font-bold">
            <ChevronLeft size={24} />
            <span>Devices</span>
          </button>
        }
      />

      <div className="p-4 flex gap-3">
        <button
          onClick={onClear}
          className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 py-3 rounded-xl flex items-center justify-center gap-2 transition-all active:scale-95 shadow-sm"
        >
          <Trash2 size={16} className="text-slate-400" />
          <span className="text-sm font-bold text-slate-700 dark:text-slate-200">Clear Log</span>
        </button>
        <button
          onClick={handleExport}
          className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 py-3 rounded-xl flex items-center justify-center gap-2 transition-all active:scale-95 shadow-sm"
        >
          <Share2 size={16} className="text-slate-400" />
          <span className="text-sm font-bold text-slate-700 dark:text-slate-200">Export Log</span>
        </button>
      </div>

      <main className="flex-1 flex flex-col overflow-hidden px-4 gap-6 mb-32">
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-[11px] font-black uppercase tracking-widest text-slate-500">Host (App) History</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 font-bold uppercase tracking-wider">System</span>
          </div>
          <div className="flex-1 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 font-mono text-[11px] leading-relaxed overflow-y-auto shadow-inner">
            <div className="space-y-1.5">
              {logs.filter(l => l.source === 'host').map(log => (
                <p key={log.id}>
                  <span className="text-slate-400 dark:text-slate-600">[{log.timestamp}]</span>{' '}
                  <span className={getTypeColor(log.type)}>{log.message}</span>
                </p>
              ))}
            </div>
          </div>
        </div>

        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-[11px] font-black uppercase tracking-widest text-slate-500">Device UART (NUS) Stream</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 font-bold uppercase tracking-wider">Remote</span>
          </div>
          <div className="flex-1 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 font-mono text-[11px] leading-relaxed overflow-y-auto shadow-inner">
            <div className="space-y-1.5">
              {logs.filter(l => l.source === 'device').map(log => (
                <p key={log.id}>
                  <span className="text-slate-400 dark:text-slate-600">[{log.timestamp}]</span>{' '}
                  <span className={getTypeColor(log.color || log.type)}>{log.message}</span>
                </p>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

const ConfigScreen = ({ params, onGet, onSet, onReboot, onTest }: {
  params: Record<string, string>,
  onGet: (p: string) => void,
  onSet: (p: string, v: string) => void,
  onReboot: () => void,
  onTest: () => void
}) => {
  const [activeTab, setActiveTab] = useState<ConfigTab>('device');

  const tabs: { id: ConfigTab, label: string }[] = [
    { id: 'device', label: 'Device' },
    { id: 'lorawan', label: 'LoRaWAN' },
    { id: 'sensors', label: 'Sensors' },
  ];

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950">
      <Header
        title="Sensor Config"
        leftAction={
          <button className="text-blue-500 flex items-center font-bold">
            <ChevronLeft size={24} />
            <span>Devices</span>
          </button>
        }
        rightAction={<button className="text-blue-500 font-bold text-lg" onClick={() => onGet('CFG')}>Refresh</button>}
      />

      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="flex px-4">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 py-3 text-[13px] font-black uppercase tracking-tight transition-all border-b-2 ${activeTab === tab.id
                ? 'text-blue-500 border-blue-500'
                : 'text-slate-400 border-transparent'
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <main className="flex-1 overflow-y-auto p-4 pb-40">
        <AnimatePresence mode="wait">
          {activeTab === 'device' && (
            <motion.div
              key="device"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="space-y-6"
            >
              <section className="space-y-3">
                <h2 className="px-1 text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest">Identification</h2>
                <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                  <div className="flex items-center justify-between p-4">
                    <div className="flex-1">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Bluetooth MAC</label>
                      <div className="text-[15px] font-bold text-slate-900 dark:text-white font-mono">{params['BLE_MAC'] || 'N/A'}</div>
                    </div>
                    <button onClick={() => onGet('BLE_MAC')} className="px-4 py-1.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-[12px] font-black text-blue-500">GET</button>
                  </div>
                  <div className="flex items-center justify-between p-4">
                    <div className="flex-1">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider">DevEUI (OTAA ID)</label>
                      <div className="text-[15px] font-bold text-slate-900 dark:text-white font-mono">{params['DEVEUI'] || 'N/A'}</div>
                    </div>
                    <button onClick={() => onGet('DEVEUI')} className="px-4 py-1.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-[12px] font-black text-blue-500">GET</button>
                  </div>
                  <div className="flex items-center justify-between p-4">
                    <div className="flex-1">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Device Time</label>
                      <div className="text-[15px] font-bold text-slate-900 dark:text-white font-mono">{params['HHMM'] || '00:00:00'}</div>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => onGet('HHMM')} className="px-4 py-1.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-[12px] font-black text-blue-500">GET</button>
                      <button onClick={() => onSet('HHMM', new Date().toLocaleTimeString('en-GB', { hour12: false }))} className="px-4 py-1.5 bg-blue-500 rounded-xl text-[12px] font-black text-white">SYNC</button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between p-4">
                    <div className="flex-1">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Firmware / Hardware</label>
                      <div className="text-[13px] font-bold text-slate-900 dark:text-white">
                        {params['FW_VER'] || 'v?.?.?'} / {params['HW_VER'] || 'REV?'}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => onGet('FW_VER')} className="px-4 py-1.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-[12px] font-black text-blue-500">VER</button>
                    </div>
                  </div>
                </div>
              </section>

              <div className="grid grid-cols-2 gap-4">
                <button onClick={onReboot} className="flex flex-col items-center justify-center gap-2 bg-slate-200 dark:bg-slate-800/50 py-5 rounded-2xl font-bold text-slate-700 dark:text-slate-300 active:scale-95 transition-all">
                  <RefreshCw size={20} />
                  <span className="text-[11px] uppercase tracking-widest">Reboot</span>
                </button>
                <button onClick={onTest} className="flex flex-col items-center justify-center gap-2 bg-blue-500/10 py-5 rounded-2xl font-bold text-blue-500 active:scale-95 transition-all">
                  <Activity size={20} />
                  <span className="text-[11px] uppercase tracking-widest">Test Detection</span>
                </button>
              </div>
            </motion.div>
          )}

          {activeTab === 'lorawan' && (
            <motion.div
              key="lorawan"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="space-y-6"
            >
              <section className="space-y-3">
                <h2 className="px-1 text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest">LoRaWAN Settings</h2>
                <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-5">
                  <div className="mb-6">
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-3">LoRaWAN Mode</label>
                    <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl h-12">
                      <button
                        onClick={() => onSet('LORAMODE', '0')}
                        className={`flex-1 flex items-center justify-center text-xs font-black rounded-xl transition-all ${params['LORAMODE'] === '0' ? 'bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white' : 'text-slate-400'
                          }`}
                      >
                        ABP
                      </button>
                      <button
                        onClick={() => onSet('LORAMODE', '1')}
                        className={`flex-1 flex items-center justify-center text-xs font-black rounded-xl transition-all ${params['LORAMODE'] === '1' ? 'bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white' : 'text-slate-400'
                          }`}
                      >
                        OTAA
                      </button>
                    </div>
                  </div>

                  <div className="space-y-6">
                    {params['LORAMODE'] === '0' ? (
                      <>
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex-1">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">DevAddr</label>
                            <div className="text-base font-mono font-bold text-slate-900 dark:text-white">{params['DEVADDR'] || 'N/A'}</div>
                          </div>
                          <button onClick={() => onGet('DEVADDR')} className="px-4 py-1.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-[12px] font-black text-blue-500">GET</button>
                        </div>
                        <div className="h-px bg-slate-100 dark:bg-slate-800"></div>
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex-1">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">NwkSKey</label>
                            <div className="text-xs font-mono font-bold text-slate-900 dark:text-white truncate">{params['NWKSKEY'] ? '••••' + params['NWKSKEY'].slice(-4) : 'N/A'}</div>
                          </div>
                          <div className="flex gap-2">
                            <button onClick={() => onGet('NWKSKEY')} className="px-4 py-1.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-[12px] font-black text-blue-500">GET</button>
                            <button onClick={() => {
                              const val = prompt('New NwkSKey (32 hex)?');
                              if (val) onSet('NWKSKEY', val);
                            }} className="px-4 py-1.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-[12px] font-black text-blue-500">SET</button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex-1">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">AppSKey</label>
                            <div className="text-xs font-mono font-bold text-slate-900 dark:text-white truncate">{params['APPSKEY'] ? '••••' + params['APPSKEY'].slice(-4) : 'N/A'}</div>
                          </div>
                          <div className="flex gap-2">
                            <button onClick={() => onGet('APPSKEY')} className="px-4 py-1.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-[12px] font-black text-blue-500">GET</button>
                            <button onClick={() => {
                              const val = prompt('New AppSKey?');
                              if (val) onSet('APPSKEY', val);
                            }} className="px-4 py-1.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-[12px] font-black text-blue-500">SET</button>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex-1">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">AppEUI (JoinEUI)</label>
                            <div className="text-xs font-mono font-bold text-slate-900 dark:text-white truncate">{params['APPEUI'] || '0000000000000000'}</div>
                          </div>
                          <div className="flex gap-2">
                            <button onClick={() => onGet('APPEUI')} className="px-4 py-1.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-[12px] font-black text-blue-500">GET</button>
                            <button onClick={() => {
                              const val = prompt('New AppEUI (16 hex)?');
                              if (val) onSet('APPEUI', val);
                            }} className="px-4 py-1.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-[12px] font-black text-blue-500">SET</button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex-1">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">AppKey</label>
                            <div className="text-xs font-mono font-bold text-slate-900 dark:text-white truncate">{params['APPKEY'] ? '••••' + params['APPKEY'].slice(-4) : 'N/A'}</div>
                          </div>
                          <div className="flex gap-2">
                            <button onClick={() => onGet('APPKEY')} className="px-4 py-1.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-[12px] font-black text-blue-500">GET</button>
                            <button onClick={() => {
                              const val = prompt('New AppKey (32 hex)?');
                              if (val) onSet('APPKEY', val);
                            }} className="px-4 py-1.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-[12px] font-black text-blue-500">SET</button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </section>
            </motion.div>
          )}

          {activeTab === 'sensors' && (
            <motion.div
              key="sensors"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="space-y-4"
            >
              <h2 className="px-1 text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest">Operational Parameters</h2>

              {[
                { label: 'Upload Cycle', key: 'UPLOAD_CYCLE', unit: 'hours' },
                { label: 'Detect Interval', key: 'DETECT_INTERVAL', unit: 'min' },
                { label: 'Radar Detect Time', key: 'RADAR_DETECT_TIME', unit: 's' },
                { label: 'Detect Min Dist', key: 'DETECT_MIN_DIST', unit: 'cm' },
                { label: 'Detect Max Dist', key: 'DETECT_MAX_DIST', unit: 'cm' },
                { label: 'Magnetic Threshold', key: 'MAG_THRESHOLD', unit: 'mG' },
                { label: 'Battery Threshold', key: 'BATTERY_THRESHOLD', unit: '%' },
                { label: 'Variance Threshold', key: 'VARIANCE_THRESHOLD', unit: 'cm' },
              ].map((param, i) => (
                <div key={i} className="bg-white dark:bg-slate-900 rounded-2xl p-4 flex items-center justify-between gap-4 shadow-sm border border-slate-200 dark:border-slate-800">
                  <div className="flex-1 min-w-0">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider truncate block mb-1">{param.label}</label>
                    <div className="flex items-baseline gap-1">
                      <span className="text-lg font-bold text-slate-900 dark:text-white">{params[param.key] || '??'}</span>
                      <span className="text-[14px] text-slate-500 font-bold">{param.unit}</span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => onGet(param.key)} className="w-12 h-9 flex items-center justify-center bg-slate-50 dark:bg-slate-800 rounded-xl text-[12px] font-black text-blue-500">GET</button>
                    <button onClick={() => {
                      const val = prompt(`New value for ${param.label}?`);
                      if (val) onSet(param.key, val);
                    }} className="w-12 h-9 flex items-center justify-center bg-slate-50 dark:bg-slate-800 rounded-xl text-[12px] font-black text-blue-500">SET</button>
                  </div>
                </div>
              ))}

              <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm mt-4">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-blue-500/10 rounded-xl flex items-center justify-center text-blue-500">
                      <Bluetooth size={20} />
                    </div>
                    <span className="font-black text-slate-900 dark:text-white uppercase tracking-tight text-sm">Connectivity & Debug</span>
                  </div>
                </div>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-600 dark:text-slate-400">Bluetooth Switch</span>
                    <button
                      onClick={() => onSet('BLE_SWITCH', params['BLE_SWITCH'] === '1' ? '0' : '1')}
                      className={`px-4 py-2 rounded-xl text-xs font-black uppercase transition-all ${params['BLE_SWITCH'] === '1' ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/20' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}
                    >
                      {params['BLE_SWITCH'] === '1' ? 'ALWAYS ON' : '3M TIMEOUT'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-600 dark:text-slate-400">LoRa JSON Debug</span>
                    <button
                      onClick={() => onSet('LORADEBUG', params['LORADEBUG'] === '1' ? '0' : '1')}
                      className={`px-4 py-2 rounded-xl text-xs font-black uppercase transition-all ${params['LORADEBUG'] === '1' ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/20' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}
                    >
                      {params['LORADEBUG'] === '1' ? 'ENABLED' : 'DISABLED'}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};

const ProtocolScreen = () => {
  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950">
      <Header
        title="Protocol Test"
        leftAction={
          <button className="text-blue-500 flex items-center font-bold">
            <ChevronLeft size={24} />
          </button>
        }
      />

      <main className="flex-1 overflow-y-auto pb-40">
        <section className="mt-6">
          <div className="px-5 flex items-center justify-between mb-2">
            <h3 className="text-slate-500 text-[13px] font-black uppercase tracking-widest">Downlink Commands</h3>
            <span className="text-slate-400 text-[12px] font-bold">Device: PS-9921</span>
          </div>
          <div className="grid grid-cols-2 gap-3 px-4">
            <button className="flex items-center justify-center gap-2 rounded-2xl h-14 px-4 bg-blue-500 text-white text-[15px] font-black transition-all active:scale-95 shadow-lg shadow-blue-500/20">
              <RefreshCw size={20} />
              <span className="truncate">Reboot</span>
            </button>
            <button className="flex items-center justify-center gap-2 rounded-2xl h-14 px-4 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-[15px] font-black transition-all active:bg-slate-50 border border-slate-200 dark:border-slate-800 shadow-sm">
              <Clock size={20} className="text-blue-500" />
              <span className="truncate">Upload 1h</span>
            </button>
            <button className="flex items-center justify-center gap-2 rounded-2xl h-14 px-4 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-[15px] font-black transition-all active:bg-slate-50 border border-slate-200 dark:border-slate-800 shadow-sm">
              <Battery size={20} className="text-blue-500" />
              <span className="truncate">Battery 50%</span>
            </button>
            <button className="flex items-center justify-center gap-2 rounded-2xl h-14 px-4 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-[15px] font-black transition-all active:bg-slate-50 border border-slate-200 dark:border-slate-800 shadow-sm">
              <Activity size={20} className="text-blue-500" />
              <span className="truncate">Detect 5m</span>
            </button>
          </div>
          <div className="px-4 mt-4">
            <div className="flex items-center justify-between rounded-2xl bg-white dark:bg-slate-900 p-5 shadow-sm border border-slate-200 dark:border-slate-800">
              <div className="flex flex-col gap-0.5">
                <p className="text-slate-900 dark:text-white text-[15px] font-black">Wait for Response</p>
                <p className="text-slate-500 text-[12px] font-medium">Require ACK (Flag=1) for downlink</p>
              </div>
              <div className="w-12 h-7 bg-emerald-500 rounded-full p-1 flex justify-end">
                <div className="w-5 h-5 bg-white rounded-full shadow-md"></div>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-8">
          <div className="px-5 mb-2">
            <h3 className="text-slate-500 text-[13px] font-black uppercase tracking-widest">Uplink Reports</h3>
          </div>
          <div className="flex flex-col gap-3 px-4">
            {[
              { label: 'Parking Status', value: 'Occupied • 2 mins ago', icon: Zap, color: 'text-emerald-500', bg: 'bg-emerald-50', hex: '0x01' },
              { label: 'Radar Sync', value: 'Distance: 124cm • 5 mins ago', icon: Activity, color: 'text-blue-500', bg: 'bg-blue-50', hex: '0x0F' },
              { label: 'Battery Report', value: '84% • 3.7V • 12 mins ago', icon: Battery, color: 'text-amber-500', bg: 'bg-amber-50', hex: '0x0B' },
            ].map((report, i) => (
              <div key={i} className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-2xl ${report.bg} dark:bg-slate-800 flex items-center justify-center ${report.color}`}>
                    <report.icon size={24} />
                  </div>
                  <div>
                    <p className="text-[15px] font-black text-slate-900 dark:text-white">{report.label}</p>
                    <p className="text-[12px] text-slate-500 font-medium">{report.value}</p>
                  </div>
                </div>
                <span className="text-[11px] font-mono font-bold bg-slate-50 dark:bg-slate-800 px-2 py-1 rounded-lg border border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-400">{report.hex}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-8">
          <div className="px-5 mb-3 flex items-center justify-between">
            <h3 className="text-slate-500 text-[13px] font-black uppercase tracking-widest">Raw Packet Activity</h3>
            <div className="flex items-center gap-2">
              <button className="flex items-center gap-1 px-2 py-1 text-blue-500 font-black text-[11px] uppercase">
                <Trash2 size={14} />
                <span>Clear</span>
              </button>
              <button className="flex items-center gap-1 px-2 py-1 text-blue-500 font-black text-[11px] uppercase">
                <Share2 size={14} />
                <span>Export</span>
              </button>
            </div>
          </div>
          <div className="mx-4 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
            <div className="max-h-[300px] overflow-y-auto font-mono text-[11px] leading-relaxed">
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-blue-500/5 border-l-[4px] border-l-blue-500">
                <div className="flex justify-between mb-1.5">
                  <span className="text-blue-500 font-black">UPLINK</span>
                  <span className="text-slate-400 font-medium">14:22:31.402</span>
                </div>
                <p className="text-slate-800 dark:text-slate-200 break-all tracking-widest font-bold uppercase">40 50 01 02 00 12 FA 00 00 01 8C 42 10 33 22 55 AA FF CC 11 00 24</p>
              </div>
              <div className="p-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex justify-between mb-1.5">
                  <span className="text-slate-400 font-black uppercase">Downlink</span>
                  <span className="text-slate-400 font-medium">14:21:05.110</span>
                </div>
                <p className="text-slate-400 break-all tracking-widest font-bold uppercase">80 10 01 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 01 00 00</p>
              </div>
            </div>
            <div className="p-5 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800">
              <p className="text-[10px] font-black text-slate-400 uppercase mb-4 tracking-widest">Packet Detail (Selected)</p>
              <div className="grid grid-cols-2 gap-y-4 text-[13px]">
                <div className="flex flex-col">
                  <span className="text-slate-400 text-[10px] uppercase font-black tracking-wider">Header</span>
                  <span className="font-mono text-slate-900 dark:text-white font-bold">0x40 (Unconfirmed)</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-slate-400 text-[10px] uppercase font-black tracking-wider">Command</span>
                  <span className="font-mono text-slate-900 dark:text-white font-bold">0x50 (Parking)</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-slate-400 text-[10px] uppercase font-black tracking-wider">Payload</span>
                  <span className="font-mono text-slate-900 dark:text-white font-bold">18 bytes</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-slate-400 text-[10px] uppercase font-black tracking-wider">CRC16</span>
                  <span className="font-mono text-slate-900 dark:text-white font-bold">0x2400 (OK)</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

const DFUScreen = () => {
  const [dfuStep, setDfuStep] = useState<'select' | 'confirm' | 'uploading' | 'complete'>('select');
  const [selectedFile, setSelectedFile] = useState<{ name: string; size: string; version: string } | null>(null);
  const [progress, setProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (dfuStep === 'uploading') {
      if (progress < 100) {
        const timer = setTimeout(() => setProgress(p => p + 1), 50);
        return () => clearTimeout(timer);
      } else {
        setDfuStep('complete');
      }
    }
  }, [progress, dfuStep]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile({
        name: file.name,
        size: `${(file.size / 1024).toFixed(1)} KB`,
        version: '2.4.1 (Stable)' // Mock version
      });
      setDfuStep('confirm');
    }
  };

  const startUpdate = () => {
    setProgress(0);
    setDfuStep('uploading');
  };

  const resetDfu = () => {
    setDfuStep('select');
    setSelectedFile(null);
    setProgress(0);
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950 relative overflow-hidden">
      <Header
        title="Firmware Update"
        leftAction={
          <button onClick={resetDfu} className="text-blue-500 flex items-center font-bold">
            <ChevronLeft size={24} />
          </button>
        }
      />

      <div className="flex flex-col flex-1 items-center justify-center px-6 pb-40">
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileSelect}
          className="hidden"
          accept=".zip,.bin"
        />

        <AnimatePresence mode="wait">
          {dfuStep === 'select' && (
            <motion.div
              key="select"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex flex-col items-center text-center"
            >
              <div className="mb-10 p-8 rounded-full bg-blue-500/10 dark:bg-blue-500/20">
                <Download size={64} className="text-blue-500" />
              </div>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white mb-4">Select Firmware</h3>
              <p className="text-slate-500 dark:text-slate-400 mb-10 max-w-[280px] font-medium">
                Choose a Nordic DFU package (.zip) or binary file (.bin) to begin the update.
              </p>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-w-[240px] bg-blue-500 text-white font-black py-4 rounded-2xl shadow-lg shadow-blue-500/20 active:scale-95 transition-all"
              >
                Choose File
              </button>
            </motion.div>
          )}

          {dfuStep === 'confirm' && selectedFile && (
            <motion.div
              key="confirm"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.05 }}
              className="w-full flex flex-col items-center"
            >
              <div className="mb-8 p-6 rounded-3xl bg-blue-500/5 border border-blue-500/10">
                <Smartphone size={48} className="text-blue-500" />
              </div>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white mb-2 text-center">{selectedFile.name}</h3>
              <p className="text-slate-500 dark:text-slate-400 text-sm font-bold mb-10 uppercase tracking-widest">
                {selectedFile.version} • {selectedFile.size}
              </p>

              <div className="w-full bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm mb-10">
                <div className="flex items-center gap-4 text-left">
                  <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center text-amber-600 shrink-0">
                    <AlertTriangle size={20} />
                  </div>
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-400 leading-relaxed">
                    Ensure the device has at least 50% battery before starting the update process.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3 w-full">
                <button
                  onClick={startUpdate}
                  className="w-full bg-blue-500 text-white font-black py-4 rounded-2xl shadow-lg shadow-blue-500/20 active:scale-95 transition-all"
                >
                  Start Update
                </button>
                <button
                  onClick={resetDfu}
                  className="w-full py-4 text-slate-400 font-bold text-sm"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          )}

          {dfuStep === 'uploading' && selectedFile && (
            <motion.div
              key="uploading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="w-full flex flex-col items-center"
            >
              <div className="mb-10 p-8 rounded-full bg-blue-500/10 dark:bg-blue-500/20">
                <Smartphone size={64} className="text-blue-500" />
              </div>
              <h3 className="text-slate-900 dark:text-white tracking-tight text-3xl font-black leading-tight text-center pb-2">{selectedFile.name}</h3>
              <p className="text-slate-500 dark:text-slate-400 text-sm font-bold mb-12 uppercase tracking-widest">{selectedFile.version}</p>

              <div className="w-full bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-sm border border-blue-500/10">
                <div className="flex flex-col gap-5">
                  <div className="flex justify-between items-end">
                    <p className="text-slate-900 dark:text-white text-xl font-black">DFU Uploading</p>
                    <p className="text-blue-500 text-3xl font-black leading-none">{progress}%</p>
                  </div>
                  <div className="h-4 w-full rounded-full bg-blue-500/10 dark:bg-blue-500/20 overflow-hidden">
                    <motion.div
                      className="h-full rounded-full bg-blue-500"
                      initial={{ width: '0%' }}
                      animate={{ width: `${progress}%` }}
                      transition={{ duration: 0.1 }}
                    />
                  </div>
                  <div className="flex items-center gap-3 mt-2">
                    <RefreshCw size={16} className="text-blue-500 animate-spin" />
                    <p className="text-slate-600 dark:text-slate-400 text-sm font-bold">Uploading firmware image to device...</p>
                  </div>
                </div>
              </div>

              <div className="mt-12 px-4">
                <div className="flex flex-col items-center gap-6 text-center">
                  <div className="flex gap-8">
                    <div className="flex flex-col items-center gap-2">
                      <Bluetooth size={24} className="text-blue-500/50" />
                      <span className="text-[10px] uppercase tracking-widest font-black text-slate-400">Keep Near</span>
                    </div>
                    <div className="w-px h-10 bg-slate-200 dark:bg-slate-800"></div>
                    <div className="flex flex-col items-center gap-2">
                      <Battery size={24} className="text-blue-500/50" />
                      <span className="text-[10px] uppercase tracking-widest font-black text-slate-400">Power On</span>
                    </div>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed max-w-[280px] font-medium">
                    Please keep your phone near the sensor. Do not close the app or turn off Bluetooth during this process.
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {dfuStep === 'complete' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm px-6"
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="w-full max-w-[380px] bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl overflow-hidden flex flex-col items-center p-8 text-center"
            >
              <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/30">
                <CheckCircle size={56} className="text-emerald-500" />
              </div>
              <h3 className="text-slate-900 dark:text-white text-2xl font-black mb-3">DFU Complete</h3>
              <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed mb-8 font-medium">
                Firmware update complete. Device is rebooting. Please reconnect and check firmware version.
              </p>
              <div className="w-full pt-6 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-center gap-2 text-slate-400">
                  <Clock size={14} />
                  <p className="text-[12px] font-bold">This dialog will close automatically in 8 seconds</p>
                </div>
                <div className="mt-4 h-1 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: '100%' }}
                    animate={{ width: '0%' }}
                    transition={{ duration: 8, ease: 'linear' }}
                    className="h-full bg-blue-500 rounded-full"
                  />
                </div>
              </div>
              <button
                onClick={resetDfu}
                className="mt-8 w-full py-3.5 bg-blue-500 text-white font-black rounded-2xl shadow-lg shadow-blue-500/20 active:scale-95 transition-all"
              >
                Done
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const AboutScreen = () => {
  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950">
      <Header
        title="About"
        leftAction={
          <button className="text-blue-500 flex items-center font-bold">
            <ChevronLeft size={24} />
            <span>Settings</span>
          </button>
        }
      />

      <main className="flex-1 overflow-y-auto pb-40">
        <div className="flex flex-col items-center py-10 px-4">
          <div className="mb-6 shadow-2xl rounded-[2rem] overflow-hidden bg-blue-500 p-6 text-white">
            <Wifi size={64} strokeWidth={2.5} />
          </div>
          <h2 className="text-3xl font-black tracking-tight text-slate-900 dark:text-white">ParkingSensorAssistant</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-2 uppercase tracking-[0.2em] font-black">Nordic RF54 Series BLE</p>
        </div>

        <div className="px-4 mb-8">
          <div className="bg-white dark:bg-slate-900 rounded-[2rem] overflow-hidden border border-slate-200 dark:border-slate-800 shadow-xl divide-y divide-slate-100 dark:divide-slate-800">
            <div className="flex items-center justify-between p-6">
              <span className="font-bold text-slate-700 dark:text-slate-200">Version</span>
              <span className="text-slate-500 font-bold">v1.2.0</span>
            </div>
            <div className="flex items-center justify-between p-6">
              <span className="font-bold text-slate-700 dark:text-slate-200">Release Date</span>
              <span className="text-slate-500 font-bold">Oct 24, 2023</span>
            </div>
            <div className="flex items-center justify-between p-6">
              <span className="font-bold text-slate-700 dark:text-slate-200">Device Connection Time</span>
              <span className="text-blue-500 font-black">12m 45s</span>
            </div>
          </div>
        </div>

        <div className="px-4 mb-8">
          <h3 className="px-3 mb-3 text-[11px] font-black text-slate-500 uppercase tracking-widest">Technical Support</h3>
          <div className="bg-white dark:bg-slate-900 rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm divide-y divide-slate-100 dark:divide-slate-800">
            <button className="w-full flex items-center justify-between p-5 active:bg-slate-50 dark:active:bg-slate-800 transition-colors">
              <div className="flex items-center gap-4">
                <Send size={20} className="text-blue-500" />
                <span className="font-bold text-slate-700 dark:text-slate-200">Email Support</span>
              </div>
              <ChevronRight size={20} className="text-slate-300" />
            </button>
            <button className="w-full flex items-center justify-between p-5 active:bg-slate-50 dark:active:bg-slate-800 transition-colors">
              <div className="flex items-center gap-4">
                <Network size={20} className="text-blue-500" />
                <span className="font-bold text-slate-700 dark:text-slate-200">Documentation Website</span>
              </div>
              <ChevronRight size={20} className="text-slate-300" />
            </button>
          </div>
        </div>

        <div className="px-4 mb-12">
          <h3 className="px-3 mb-3 text-[11px] font-black text-slate-500 uppercase tracking-widest">System Architecture</h3>
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm">
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400 font-medium">
              This assistant operates over the <span className="text-slate-900 dark:text-white font-black">Nordic UART Service (NUS)</span> for bidirectional data streaming. Real-time diagnostic data is captured via integrated <span className="text-slate-900 dark:text-white font-black">Log Services</span>, ensuring full compliance with the RF54 technical manual.
            </p>
          </div>
        </div>

        <div className="text-center mb-10">
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">© 2023 Nordic Semiconductor Assistant Tools</p>
        </div>
      </main>
    </div>
  );
};

// --- Main App ---

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('welcome');
  const [isConnected, setIsConnected] = useState(false);
  const [connectedDevice, setConnectedDevice] = useState<BluetoothDevice | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [deviceParams, setDeviceParams] = useState<Record<string, string>>({});

  const addLog = async (message: string, source: 'host' | 'device', type: LogEntry['type'] = 'info') => {
    const timestamp = new Date().toLocaleTimeString('en-GB', { hour12: false });
    const newEntry: LogEntry = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp,
      source,
      type,
      message
    };
    setLogs(prev => [newEntry, ...prev].slice(0, 300));

    // Local display only as requested
    setLogs(prev => [{
      id: Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toLocaleTimeString(),
      message,
      source,
      type,
      color: type === 'tx' ? 'text-blue-500' : type === 'rx' ? 'text-purple-500' : undefined
    }, ...prev].slice(0, 1000));
  };

  useEffect(() => {
    bleService.onLog = (msg, src) => {
      // Parse incoming key-value pairs
      if (msg.includes('=')) {
        const [key, val] = msg.split('=');
        const k = key.trim();
        const v = val.trim();
        setDeviceParams(prev => ({ ...prev, [k]: v }));

        // Sync config to Supabase
        if (isConnected && connectedDevice) {
          // Sync device identity columns if key matches
          const identityMap: Record<string, string> = {
            'DEVEUI': 'dev_eui',
            'DEVADDR': 'dev_addr',
            'FW_VER': 'fw_version',
            'HW_VER': 'hw_version'
          };

          if (identityMap[k]) {
            supabase.from('devices').upsert({
              ble_mac: connectedDevice.id,
              last_seen: new Date(),
              [identityMap[k]]: v
            }, { onConflict: 'ble_mac' }).then(({ error }) => {
              if (error) console.error('Failed to sync device identity:', error);
            });
          }

          // Sync any key-value configuration pair
          supabase.from('configurations').upsert([
            { ble_mac: connectedDevice.id, key: k, value: v, updated_at: new Date() }
          ], { onConflict: 'ble_mac,key' }).then(({ error }) => {
            if (error) console.error(`Failed to sync configuration ${k}:`, error);
          });
        }
      }
      addLog(msg, src, msg.startsWith('ERR:') ? 'error' : msg.startsWith('OK:') ? 'success' : 'info');
    };

    bleService.onProtocol = (data) => {
      addLog(`Binary Protocol RX: ${Array.from(data).map(b => b.toString(16).padStart(2, '0')).join(' ')}`, 'device', 'rx');
    };

    return () => {
      bleService.disconnect();
    };
  }, [isConnected, connectedDevice]);

  const handleConnect = async () => {
    try {
      addLog('Requesting Bluetooth device...', 'host', 'info');
      const device = await bleService.requestDevice();

      if (!device) {
        addLog('No device selected or Bluetooth cancelled.', 'host', 'warning');
        return;
      }

      addLog(`Found device: ${device.name || 'Unnamed Device'}`, 'host', 'info');
      const success = await bleService.connect();

      if (success) {
        setIsConnected(true);
        setConnectedDevice(device);
        setActiveTab('config');
        addLog(`Connected to ${device.name}`, 'host', 'success');

        try {
          await supabase.from('devices').upsert({
            ble_mac: device.id,
            name: device.name,
            last_seen: new Date()
          }, { onConflict: 'ble_mac' });

          addLog('Device registered in Cloud Database', 'host', 'success');
          bleService.sendCommand('GET CFG');
        } catch (e) {
          console.error('Sync device failed', e);
        }
      } else {
        addLog('Connection failed. Please check device status.', 'host', 'error');
      }
    } catch (err: any) {
      addLog(`Error: ${err.message || 'Unknown BLE error'}`, 'host', 'error');
      alert(`Bluetooth Error: ${err.message}`);
    }
  };

  const renderScreen = () => {
    switch (activeTab) {
      case 'welcome': return <WelcomeScreen onSelect={setActiveTab} />;
      case 'database': return <DatabaseScreen />;
      case 'discovery': return <DiscoveryScreen onConnect={handleConnect} />;
      case 'logs': return <LogsScreen logs={logs} onClear={() => setLogs([])} />;
      case 'config': return (
        <ConfigScreen
          params={deviceParams}
          onGet={(p) => bleService.sendCommand(`GET ${p}`)}
          onSet={(p, v) => bleService.sendCommand(`SET ${p}=${v}`)}
          onReboot={() => bleService.sendCommand('REBOOT')}
          onTest={() => bleService.sendCommand('START')}
        />
      );
      case 'protocol': return <ProtocolScreen />;
      case 'dfu': return <DFUScreen />;
      case 'about': return <AboutScreen />;
      default: return <WelcomeScreen onSelect={setActiveTab} />;
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-900 flex items-center justify-center p-0 sm:p-4">
      <div className="h-[100dvh] sm:h-[850px] w-full max-w-[430px] bg-slate-50 dark:bg-slate-950 shadow-2xl sm:rounded-[3rem] overflow-hidden relative font-sans selection:bg-blue-500/30 flex flex-col border-[8px] border-slate-800 dark:border-slate-900">
        <StatusBar />
        <div className="flex-1 relative overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="h-full w-full"
            >
              {renderScreen()}
            </motion.div>
          </AnimatePresence>
        </div>

        <StatusBadge connected={isConnected} deviceName={connectedDevice?.name} />
        <BottomNav activeTab={activeTab} onTabChange={setActiveTab} />
      </div>
    </div>
  );
}
