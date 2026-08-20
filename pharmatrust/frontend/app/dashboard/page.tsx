'use client';
import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';
import Link from 'next/link';
import { Package, AlertTriangle, QrCode, Activity, LogOut, Bell } from 'lucide-react';

const SOCKET_URL = process.env.NEXT_PUBLIC_API_URL?.replace('/api', '') || 'http://localhost:5000';

export default function Dashboard() {
  const [user, setUser] = useState<any>(null);
  const [alerts, setAlerts] = useState<any[]>([]);

  useEffect(() => {
    const stored = localStorage.getItem('user');
    if (!stored) { window.location.href = '/'; return; }
    const u = JSON.parse(stored);
    setUser(u);

    // Connect socket for real-time alerts
    const socket = io(SOCKET_URL);
    socket.emit('join-org', u.organization);

    socket.on('expiry-warning', (data) => {
      toast.error(`⚠️ EXPIRY WARNING: ${data.medicineName} expires in ${data.daysLeft} days!`, { duration: 8000 });
      setAlerts(prev => [{ ...data, type: 'EXPIRY_WARNING' }, ...prev]);
    });

    socket.on('problem-alert', (data) => {
      toast.error(`🚨 Alert: ${data.alertType} on batch ${data.batchNumber}`, { duration: 8000 });
      setAlerts(prev => [{ ...data, type: 'PROBLEM' }, ...prev]);
    });

    return () => { socket.disconnect(); };
  }, []);

  const logout = () => {
    localStorage.clear();
    window.location.href = '/';
  };

  const orgLabel: Record<string, string> = {
    ManufacturerMSP: 'Manufacturer',
    CFAgentMSP: 'C&F Agent',
    DistributorMSP: 'Distributor',
    MedicalStoreMSP: 'Medical Store'
  };

  const navItems = [
    { href: '/medicines', icon: Package, label: 'Medicines', desc: 'Register & track batches' },
    { href: '/alerts', icon: AlertTriangle, label: 'Alerts', desc: 'View & raise problems' },
    { href: '/scan', icon: QrCode, label: 'QR Scanner', desc: 'Scan & verify medicines' },
    { href: '/track', icon: Activity, label: 'Track Batch', desc: 'Full supply chain history' }
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-blue-900 text-white px-6 py-4 flex items-center justify-between shadow">
        <div>
          <h1 className="text-xl font-bold">PharmaTrust</h1>
          <p className="text-blue-300 text-sm">{user && orgLabel[user.organization]}</p>
        </div>
        <div className="flex items-center gap-4">
          {alerts.length > 0 && (
            <span className="bg-red-500 text-white text-xs px-2 py-1 rounded-full flex items-center gap-1">
              <Bell size={12} /> {alerts.length}
            </span>
          )}
          <span className="text-sm">{user?.name}</span>
          <button onClick={logout} className="hover:text-red-300 transition">
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-10">
        <h2 className="text-2xl font-bold text-gray-800 mb-2">Dashboard</h2>
        <p className="text-gray-500 mb-8">Welcome back, {user?.name}</p>

        {/* Active Alerts Banner */}
        {alerts.length > 0 && (
          <div className="mb-6 bg-red-50 border border-red-300 rounded-xl p-4">
            <h3 className="font-bold text-red-700 mb-2 flex items-center gap-2">
              <AlertTriangle size={16} /> Recent Alerts ({alerts.length})
            </h3>
            {alerts.slice(0, 3).map((a, i) => (
              <div key={i} className="text-sm text-red-600 py-1 border-b border-red-100">
                {a.message || `${a.alertType} — Batch: ${a.batchNumber}`}
              </div>
            ))}
          </div>
        )}

        {/* Nav Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {navItems.map(({ href, icon: Icon, label, desc }) => (
            <Link key={href} href={href}
              className="bg-white rounded-xl shadow hover:shadow-md transition p-6 flex items-center gap-4 group">
              <div className="bg-blue-100 rounded-lg p-3 group-hover:bg-blue-700 transition">
                <Icon className="text-blue-700 group-hover:text-white transition" size={24} />
              </div>
              <div>
                <p className="font-semibold text-gray-800">{label}</p>
                <p className="text-sm text-gray-500">{desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
