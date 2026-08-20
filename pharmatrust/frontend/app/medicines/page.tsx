'use client';
import { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { Package, Plus, Send, CheckCircle, AlertCircle } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

const getHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem('token')}`
});

const STATUS_COLORS: Record<string, string> = {
  MANUFACTURED: 'bg-blue-100 text-blue-700',
  IN_TRANSIT: 'bg-yellow-100 text-yellow-700',
  RECEIVED: 'bg-green-100 text-green-700',
  EXPIRY_WARNING: 'bg-orange-100 text-orange-700',
  EXPIRED: 'bg-red-100 text-red-700',
  RECALLED: 'bg-red-200 text-red-800'
};

export default function MedicinesPage() {
  const [batches, setBatches] = useState<any[]>([]);
  const [user, setUser] = useState<any>(null);
  const [showForm, setShowForm] = useState(false);
  const [aiResult, setAiResult] = useState<any>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [form, setForm] = useState({
    batchNumber: '', medicineName: '', composition: '',
    manufacturingDate: '', expiryDate: '', quantity: ''
  });

  useEffect(() => {
    const u = JSON.parse(localStorage.getItem('user') || '{}');
    setUser(u);
    fetchBatches();
  }, []);

  const fetchBatches = async () => {
    try {
      const { data } = await axios.get(`${API}/medicines/my`, { headers: getHeaders() });
      setBatches(Array.isArray(data) ? data : []);
    } catch { setBatches([]); }
  };

  const analyzeComposition = async () => {
    if (!form.composition || !form.medicineName) {
      toast.error('Enter medicine name and composition first');
      return;
    }
    setAiLoading(true);
    try {
      const { data } = await axios.post(`${API}/ai/analyze-composition`, {
        medicineName: form.medicineName,
        composition: form.composition
      }, { headers: getHeaders() });
      setAiResult(data);
    } catch {
      toast.error('AI analysis failed');
    } finally {
      setAiLoading(false);
    }
  };

  const registerBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/medicines/register`, form, { headers: getHeaders() });
      toast.success('Batch registered on blockchain');
      setShowForm(false);
      setAiResult(null);
      setForm({ batchNumber: '', medicineName: '', composition: '', manufacturingDate: '', expiryDate: '', quantity: '' });
      fetchBatches();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Registration failed');
    }
  };

  const transferTargets: Record<string, string> = {
    ManufacturerMSP: 'CFAgentMSP',
    CFAgentMSP: 'DistributorMSP',
    DistributorMSP: 'MedicalStoreMSP'
  };

  const transferBatch = async (batchNumber: string) => {
    const toOrg = transferTargets[user?.organization];
    if (!toOrg) { toast.error('No next party to transfer'); return; }
    try {
      await axios.post(`${API}/medicines/transfer`, { batchNumber, toOrg }, { headers: getHeaders() });
      toast.success(`Transferred to ${toOrg}`);
      fetchBatches();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Transfer failed');
    }
  };

  const safetyColor: Record<string, string> = {
    SAFE: 'text-green-600 bg-green-50',
    WARNING: 'text-yellow-600 bg-yellow-50',
    UNSAFE: 'text-red-600 bg-red-50'
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <Package size={24} /> Medicine Batches
          </h1>
          {user?.organization === 'ManufacturerMSP' && (
            <button onClick={() => setShowForm(!showForm)}
              className="bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-800 transition">
              <Plus size={16} /> Register Batch
            </button>
          )}
        </div>

        {/* Register Form */}
        {showForm && (
          <div className="bg-white rounded-xl shadow p-6 mb-6">
            <h2 className="font-bold text-gray-700 mb-4">New Medicine Batch</h2>
            <form onSubmit={registerBatch} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <input required placeholder="Batch Number" value={form.batchNumber}
                  onChange={e => setForm({ ...form, batchNumber: e.target.value })}
                  className="border rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-400 outline-none" />
                <input required placeholder="Medicine Name" value={form.medicineName}
                  onChange={e => setForm({ ...form, medicineName: e.target.value })}
                  className="border rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-400 outline-none" />
              </div>

              {/* Composition + AI */}
              <div>
                <div className="flex gap-2">
                  <input required placeholder="Composition (e.g. Paracetamol 500mg, Caffeine 65mg)" value={form.composition}
                    onChange={e => { setForm({ ...form, composition: e.target.value }); setAiResult(null); }}
                    className="border rounded-lg px-3 py-2 flex-1 focus:ring-2 focus:ring-blue-400 outline-none" />
                  <button type="button" onClick={analyzeComposition} disabled={aiLoading}
                    className="bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700 disabled:opacity-50 text-sm whitespace-nowrap">
                    {aiLoading ? 'Analyzing...' : '🤖 AI Check'}
                  </button>
                </div>

                {/* AI Result */}
                {aiResult && (
                  <div className={`mt-3 p-4 rounded-lg border ${safetyColor[aiResult.safetyRating] || 'bg-gray-50'}`}>
                    <div className="flex items-center gap-2 font-bold mb-2">
                      {aiResult.safetyRating === 'SAFE' ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
                      AI Assessment: {aiResult.safetyRating}
                    </div>
                    <p className="text-sm">{aiResult.summary}</p>
                    {aiResult.concerns?.length > 0 && (
                      <ul className="mt-2 text-sm list-disc pl-4">
                        {aiResult.concerns.map((c: string, i: number) => <li key={i}>{c}</li>)}
                      </ul>
                    )}
                    <p className="text-sm mt-2 font-medium">Recommendation: {aiResult.recommendation}</p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="text-xs text-gray-500 mb-1 block">Manufacturing Date</label>
                  <input required type="date" value={form.manufacturingDate}
                    onChange={e => setForm({ ...form, manufacturingDate: e.target.value })}
                    className="border rounded-lg px-3 py-2 w-full focus:ring-2 focus:ring-blue-400 outline-none" />
                </div>
                <div>
                  <label className="text-xs text-gray-500 mb-1 block">Expiry Date</label>
                  <input required type="date" value={form.expiryDate}
                    onChange={e => setForm({ ...form, expiryDate: e.target.value })}
                    className="border rounded-lg px-3 py-2 w-full focus:ring-2 focus:ring-blue-400 outline-none" />
                </div>
                <input required type="number" placeholder="Quantity" value={form.quantity}
                  onChange={e => setForm({ ...form, quantity: e.target.value })}
                  className="border rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-400 outline-none" />
              </div>

              <div className="flex gap-3">
                <button type="submit" className="bg-blue-700 text-white px-6 py-2 rounded-lg hover:bg-blue-800 transition">
                  Register on Blockchain
                </button>
                <button type="button" onClick={() => setShowForm(false)}
                  className="border border-gray-300 px-6 py-2 rounded-lg hover:bg-gray-50 transition">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Batches List */}
        <div className="space-y-4">
          {batches.length === 0 && (
            <div className="text-center text-gray-400 py-16">No batches found</div>
          )}
          {batches.map((batch, i) => (
            <div key={i} className="bg-white rounded-xl shadow p-5 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-3 mb-1">
                  <span className="font-bold text-gray-800">{batch.medicineName}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_COLORS[batch.status] || 'bg-gray-100 text-gray-600'}`}>
                    {batch.status}
                  </span>
                </div>
                <p className="text-sm text-gray-500">Batch: {batch.batchNumber}</p>
                <p className="text-sm text-gray-500">Expiry: {batch.expiryDate} | Qty: {batch.quantity}</p>
              </div>
              <div className="flex gap-2">
                {transferTargets[user?.organization] && batch.status !== 'EXPIRY_WARNING' && batch.status !== 'EXPIRED' && batch.status !== 'RECALLED' && (
                  <button onClick={() => transferBatch(batch.batchNumber)}
                    className="flex items-center gap-1 bg-green-600 text-white px-3 py-1.5 rounded-lg text-sm hover:bg-green-700 transition">
                    <Send size={14} /> Transfer
                  </button>
                )}
                {(batch.status === 'EXPIRY_WARNING' || batch.status === 'EXPIRED') && (
                  <span className="text-red-500 text-sm font-medium flex items-center gap-1">
                    <AlertCircle size={14} /> Sale Blocked
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
