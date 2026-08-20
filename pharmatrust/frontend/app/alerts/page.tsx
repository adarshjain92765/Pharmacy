'use client';
import { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { AlertTriangle, CheckCircle, Clock } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
const getHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

const SEVERITY_COLORS: Record<string, string> = {
  LOW: 'bg-yellow-50 border-yellow-300 text-yellow-700',
  MEDIUM: 'bg-orange-50 border-orange-300 text-orange-700',
  HIGH: 'bg-red-50 border-red-300 text-red-700',
  CRITICAL: 'bg-red-100 border-red-500 text-red-900'
};

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    batchNumber: '', alertType: 'QUALITY', severity: 'MEDIUM', description: ''
  });

  useEffect(() => { fetchAlerts(); }, []);

  const fetchAlerts = async () => {
    try {
      const { data } = await axios.get(`${API}/alerts`, { headers: getHeaders() });
      setAlerts(data);
    } catch { setAlerts([]); }
  };

  const raiseAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/alerts/raise`, form, { headers: getHeaders() });
      toast.success('Alert raised and broadcast to all participants');
      setShowForm(false);
      fetchAlerts();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to raise alert');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <AlertTriangle size={24} className="text-red-500" /> Alerts
          </h1>
          <button onClick={() => setShowForm(!showForm)}
            className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition">
            + Raise Alert
          </button>
        </div>

        {showForm && (
          <div className="bg-white rounded-xl shadow p-6 mb-6">
            <h2 className="font-bold text-gray-700 mb-4">Raise Problem Alert</h2>
            <form onSubmit={raiseAlert} className="space-y-4">
              <input required placeholder="Batch Number" value={form.batchNumber}
                onChange={e => setForm({ ...form, batchNumber: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-red-400" />
              <div className="grid grid-cols-2 gap-4">
                <select value={form.alertType} onChange={e => setForm({ ...form, alertType: e.target.value })}
                  className="border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-red-400">
                  {['QUALITY', 'EXPIRY', 'TAMPERING', 'RECALL', 'OTHER'].map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <select value={form.severity} onChange={e => setForm({ ...form, severity: e.target.value })}
                  className="border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-red-400">
                  {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <textarea required placeholder="Describe the problem..." value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })}
                rows={3}
                className="w-full border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-red-400" />
              <div className="flex gap-3">
                <button type="submit" className="bg-red-600 text-white px-6 py-2 rounded-lg hover:bg-red-700 transition">
                  Submit & Alert All
                </button>
                <button type="button" onClick={() => setShowForm(false)}
                  className="border px-6 py-2 rounded-lg hover:bg-gray-50 transition">Cancel</button>
              </div>
            </form>
          </div>
        )}

        <div className="space-y-4">
          {alerts.length === 0 && <div className="text-center text-gray-400 py-16">No alerts</div>}
          {alerts.map((alert, i) => (
            <div key={i} className={`rounded-xl border p-5 ${SEVERITY_COLORS[alert.severity] || 'bg-gray-50 border-gray-200'}`}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2 font-bold">
                  <AlertTriangle size={16} />
                  {alert.alertType} — {alert.severity}
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full flex items-center gap-1 ${alert.status === 'RESOLVED' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                  {alert.status === 'RESOLVED' ? <CheckCircle size={12} /> : <Clock size={12} />}
                  {alert.status}
                </span>
              </div>
              <p className="text-sm font-medium">Batch: {alert.batchNumber}</p>
              <p className="text-sm mt-1">{alert.description}</p>
              <p className="text-xs mt-2 opacity-70">Raised by: {alert.raisedBy} · {new Date(alert.createdAt).toLocaleString()}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
