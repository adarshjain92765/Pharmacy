import { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '../../store';
import { addNotification, markAllRead } from '../../store/notificationSlice';
import { clearCredentials } from '../../store/authSlice';
import {
  LayoutDashboard, Pill, QrCode, AlertTriangle,
  BarChart2, Search, LogOut, Bell, Sun, Moon, Menu, X
} from 'lucide-react';

const WS_URL = import.meta.env.VITE_WS_URL || 'http://localhost:8080';

const navItems = [
  { to: '/dashboard/batches',   icon: Pill,            label: 'Medicines',      roles: ['MANUFACTURER','CF_AGENT','DISTRIBUTOR','MEDICAL_STORE','DRUG_INSPECTOR','GOVERNMENT_ADMIN'] },
  { to: '/dashboard/batches/new', icon: Pill,           label: 'Register Batch', roles: ['MANUFACTURER'] },
  { to: '/dashboard/qr/split',  icon: QrCode,          label: 'QR Split',       roles: ['CF_AGENT','DISTRIBUTOR','MEDICAL_STORE'] },
  { to: '/dashboard/complaints',icon: AlertTriangle,    label: 'Complaints',     roles: ['MANUFACTURER','CF_AGENT','DISTRIBUTOR','MEDICAL_STORE','DRUG_INSPECTOR','GOVERNMENT_ADMIN'] },
  { to: '/dashboard/analytics', icon: BarChart2,        label: 'Analytics',      roles: ['DRUG_INSPECTOR','GOVERNMENT_ADMIN'] },
  { to: '/dashboard/explorer',  icon: Search,           label: 'Block Explorer', roles: ['GOVERNMENT_ADMIN'] },
];

export default function DashboardLayout() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user   = useSelector((s: RootState) => s.auth.user);
  const unread = useSelector((s: RootState) => s.notifications.unreadCount);
  const [dark, setDark] = useState(localStorage.getItem('theme') === 'dark');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const notifications = useSelector((s: RootState) => s.notifications.list);

  // Dark mode toggle
  useEffect(() => {
    if (dark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [dark]);

  // WebSocket connection
  useEffect(() => {
    if (!user?.mspId) return;
    const socket = io(WS_URL, { transports: ['websocket', 'polling'] });
    socket.emit('join-org', user.mspId);

    const handle = (data: any) => {
      dispatch(addNotification({ type: data.type, title: data.title || data.type, body: data.body || JSON.stringify(data), timestamp: new Date().toISOString() }));
      toast(data.title || 'New alert', { icon: '🔔' });
    };
    socket.on('expiry-warning',   handle);
    socket.on('problem-alert',    handle);
    socket.on('pharma-event',     handle);
    socket.on('COMPLAINT_RAISED', handle);
    socket.on('RECALL_RECOMMENDATION', (d: any) => {
      toast.error('🔴 ' + (d.title || 'Recall Recommendation'), { duration: 8000 });
      dispatch(addNotification({ type: 'RECALL', title: d.title, body: d.body, timestamp: new Date().toISOString() }));
    });
    return () => { socket.disconnect(); };
  }, [user?.mspId]);

  const logout = () => {
    dispatch(clearCredentials());
    navigate('/login');
  };

  const filteredNav = navItems.filter(n => !user?.role || n.roles.includes(user.role));

  return (
    <div className="min-h-screen flex bg-gray-50 dark:bg-gray-950">
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 bg-white dark:bg-gray-900 border-r border-gray-100 dark:border-gray-800 flex flex-col transform transition-transform duration-200
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0 lg:static lg:flex`}>
        <div className="px-6 py-5 border-b border-gray-100 dark:border-gray-800 flex items-center gap-3">
          <div className="w-9 h-9 bg-brand-600 rounded-xl flex items-center justify-center text-white font-bold text-lg">P</div>
          <span className="font-bold text-gray-900 dark:text-white text-lg">PharmaTrust</span>
        </div>

        <div className="px-4 py-4 flex-1">
          <p className="text-xs text-gray-400 uppercase tracking-wider mb-3 px-2">Navigation</p>
          <nav className="space-y-1">
            {filteredNav.map(({ to, icon: Icon, label }) => (
              <NavLink key={to} to={to}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all
                  ${isActive
                    ? 'bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-400'
                    : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'}`}
                onClick={() => setSidebarOpen(false)}>
                <Icon size={18} />
                {label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="px-4 py-4 border-t border-gray-100 dark:border-gray-800">
          <div className="px-3 py-2 mb-2">
            <p className="text-sm font-medium text-gray-900 dark:text-white">{user?.name}</p>
            <p className="text-xs text-gray-500">{user?.role?.replace('_', ' ')}</p>
          </div>
          <button onClick={logout}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl transition">
            <LogOut size={16} /> Logout
          </button>
        </div>
      </aside>

      {/* Mobile overlay */}
      {sidebarOpen && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="sticky top-0 z-20 bg-white/80 dark:bg-gray-900/80 backdrop-blur border-b border-gray-100 dark:border-gray-800 px-4 md:px-6 py-3 flex items-center gap-3">
          <button className="lg:hidden p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800" onClick={() => setSidebarOpen(true)}>
            <Menu size={20} />
          </button>
          <div className="flex-1" />
          {/* Dark toggle */}
          <button onClick={() => setDark(d => !d)} className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition">
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          {/* Notifications */}
          <div className="relative">
            <button onClick={() => { setShowNotifs(s => !s); dispatch(markAllRead()); }}
              className="relative p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition">
              <Bell size={18} />
              {unread > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 text-white text-xs rounded-full flex items-center justify-center">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </button>
            <AnimatePresence>
              {showNotifs && (
                <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
                  className="absolute right-0 mt-2 w-80 card shadow-xl z-50 max-h-96 overflow-y-auto">
                  <div className="p-4 border-b border-gray-100 dark:border-gray-800 font-semibold text-sm flex items-center justify-between">
                    <span>Notifications</span>
                    <button onClick={() => setShowNotifs(false)}><X size={14} /></button>
                  </div>
                  {notifications.length === 0
                    ? <p className="text-center text-gray-400 text-sm py-8">No notifications</p>
                    : notifications.slice(0, 20).map(n => (
                      <div key={n.id} className="p-3 border-b border-gray-50 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800">
                        <p className="font-medium text-sm">{n.title}</p>
                        <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{n.body}</p>
                        <p className="text-xs text-gray-400 mt-1">{new Date(n.timestamp).toLocaleString()}</p>
                      </div>
                    ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 md:p-6 lg:p-8">
          <motion.div key={location.pathname}
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}>
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  );
}
