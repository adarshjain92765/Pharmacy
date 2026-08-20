'use client';
import { useState } from 'react';
import axios from 'axios';
import { Activity, Search, MapPin } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
const getHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

const ORG_LABELS: Record<string, string> = {
  ManufacturerMSP: 'Manufacturer',
  CFAgentMSP: 'C&F Agent',
  DistributorMSP: 'Distributor',
  MedicalStoreMSP: 'Medical Store',
  ORIGIN: 'Origin'
};

export default function TrackPage() {
  const [batchNumber, setBatchNumber] = useState('');
  const [batch, setBatch] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const track = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setBatch(null);
    try {
      const { data } = await axios.get(`${API}/medicines/${batchNumber}`, { headers: getHeaders() });
      setBatch(data);
    } catch {
      setError('Batch not found');
    } finally {
      setLoading(false);
    }
  };

  const steps = ['MANUFACTURER', 'CF_AGENT', 'DISTRIBUTOR', 'MEDICAL_STORE'];
  const stepIdx = batch ? steps.indexOf(batch.currentLocation) : -1;

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2 mb-8">
          <Activity size={24} /> Track Batch
        </h1>

        <form onSubmit={track} className="flex gap-3 mb-8">
          <input required placeholder="Enter Batch Number" value={batchNumber}
            onChange={e => setBatchNumber(e.target.value)}
            className="flex-1 border rounded-lg px-4 py-2 outline-none focus:ring-2 focus:ring-blue-400" />
          <button type="submit" disabled={loading}
            className="bg-blue-700 text-white px-6 py-2 rounded-lg hover:bg-blue-800 disabled:opacity-50 flex items-center gap-2 transition">
            <Search size={16} /> {loading ? 'Tracking...' : 'Track'}
          </button>
        </form>

        {error && <p className="text-red-500 text-center">{error}</p>}

        {batch && (
          <div className="space-y-6">
            {/* Basic Info */}
            <div className="bg-white rounded-xl shadow p-6">
              <h2 className="font-bold text-gray-700 mb-4">{batch.medicineName}</h2>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-gray-500">Batch:</span> <span className="font-medium">{batch.batchNumber}</span></div>
                <div><span className="text-gray-500">Status:</span> <span className="font-medium">{batch.status}</span></div>
                <div><span className="text-gray-500">Quantity:</span> <span className="font-medium">{batch.quantity}</span></div>
                <div><span className="text-gray-500">Expiry:</span> <span className="font-medium">{batch.expiryDate}</span></div>
                <div className="col-span-2"><span className="text-gray-500">Composition:</span> <span className="font-medium">{batch.composition}</span></div>
              </div>
            </div>

            {/* Supply Chain Progress */}
            <div className="bg-white rounded-xl shadow p-6">
              <h3 className="font-bold text-gray-700 mb-4 flex items-center gap-2"><MapPin size={16} /> Supply Chain Progress</h3>
              <div className="flex items-center justify-between relative">
                <div className="absolute top-5 left-0 right-0 h-1 bg-gray-200 z-0" />
                <div className="absolute top-5 left-0 h-1 bg-blue-600 z-0 transition-all"
                  style={{ width: `${stepIdx >= 0 ? (stepIdx / (steps.length - 1)) * 100 : 0}%` }} />
                {steps.map((step, i) => (
                  <div key={step} className="flex flex-col items-center z-10">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm border-2 ${i <= stepIdx ? 'bg-blue-700 border-blue-700 text-white' : 'bg-white border-gray-300 text-gray-400'}`}>
                      {i + 1}
                    </div>
                    <p className={`text-xs mt-2 text-center ${i <= stepIdx ? 'text-blue-700 font-medium' : 'text-gray-400'}`}>
                      {step.replace('_', ' ')}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Transfer History */}
            <div className="bg-white rounded-xl shadow p-6">
              <h3 className="font-bold text-gray-700 mb-4">Transfer History</h3>
              <div className="space-y-3">
                {batch.transferHistory?.map((t: any, i: number) => (
                  <div key={i} className="flex items-start gap-3 text-sm">
                    <div className="w-2 h-2 rounded-full bg-blue-600 mt-1.5 shrink-0" />
                    <div>
                      <p className="font-medium">{ORG_LABELS[t.from] || t.from} → {ORG_LABELS[t.to] || t.to}</p>
                      <p className="text-gray-500 text-xs">{new Date(t.timestamp).toLocaleString()}</p>
                      {t.note && <p className="text-gray-600 text-xs">Note: {t.note}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Alerts on this batch */}
            {batch.alerts?.length > 0 && (
              <div className="bg-red-50 rounded-xl border border-red-200 p-6">
                <h3 className="font-bold text-red-700 mb-3">Alerts on this Batch</h3>
                {batch.alerts.map((a: any, i: number) => (
                  <div key={i} className="text-sm py-2 border-b border-red-100 last:border-0">
                    <span className="font-medium">{a.alertType} [{a.severity}]</span> — {a.description}
                    <p className="text-xs text-gray-500">{a.raisedBy} · {a.raisedAt}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
