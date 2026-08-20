'use client';
import { useState } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { QrCode, CheckCircle, XCircle } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
const getHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

export default function ScanPage() {
  const [qrToken, setQrToken] = useState('');
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [generateBatch, setGenerateBatch] = useState('');
  const [generatedQR, setGeneratedQR] = useState<any>(null);

  const scanQR = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setResult(null);
    try {
      const { data } = await axios.post(`${API}/qr/scan`, { qrToken }, { headers: getHeaders() });
      setResult({ success: true, data });
      toast.success('QR verified successfully');
    } catch (err: any) {
      const msg = err.response?.data?.message || err.response?.data?.error || 'Scan failed';
      setResult({ success: false, message: msg });
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const generateQR = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { data } = await axios.post(`${API}/qr/generate`, { batchNumber: generateBatch }, { headers: getHeaders() });
      setGeneratedQR(data);
      toast.success('QR generated');
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Generation failed');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2 mb-8">
          <QrCode size={24} /> QR Code Management
        </h1>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Generate QR */}
          <div className="bg-white rounded-xl shadow p-6">
            <h2 className="font-bold text-gray-700 mb-4">Generate QR (Manufacturer)</h2>
            <form onSubmit={generateQR} className="space-y-3">
              <input required placeholder="Batch Number" value={generateBatch}
                onChange={e => setGenerateBatch(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-400" />
              <button type="submit" className="w-full bg-blue-700 text-white py-2 rounded-lg hover:bg-blue-800 transition">
                Generate QR
              </button>
            </form>
            {generatedQR && (
              <div className="mt-4 text-center">
                <img src={generatedQR.qrImage} alt="QR Code" className="mx-auto w-48 h-48" />
                <p className="text-xs text-gray-500 mt-2">Token: {generatedQR.qrToken}</p>
                <p className="text-xs text-red-500 font-medium mt-1">⚠️ This QR is valid for ONE scan only</p>
              </div>
            )}
          </div>

          {/* Scan QR */}
          <div className="bg-white rounded-xl shadow p-6">
            <h2 className="font-bold text-gray-700 mb-4">Scan / Verify QR</h2>
            <form onSubmit={scanQR} className="space-y-3">
              <input required placeholder="Enter QR Token" value={qrToken}
                onChange={e => setQrToken(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-green-400" />
              <button type="submit" disabled={loading}
                className="w-full bg-green-600 text-white py-2 rounded-lg hover:bg-green-700 disabled:opacity-50 transition">
                {loading ? 'Verifying...' : 'Verify QR'}
              </button>
            </form>

            {result && (
              <div className={`mt-4 p-4 rounded-lg border ${result.success ? 'bg-green-50 border-green-300' : 'bg-red-50 border-red-300'}`}>
                <div className="flex items-center gap-2 font-bold mb-2">
                  {result.success ? <CheckCircle size={18} className="text-green-600" /> : <XCircle size={18} className="text-red-600" />}
                  {result.success ? 'Valid Medicine' : 'Invalid / Counterfeit'}
                </div>
                {result.success ? (
                  <div className="text-sm space-y-1">
                    <p><span className="font-medium">Medicine:</span> {result.data?.batch?.medicineName}</p>
                    <p><span className="font-medium">Batch:</span> {result.data?.batch?.batchNumber}</p>
                    <p><span className="font-medium">Expiry:</span> {result.data?.batch?.expiryDate}</p>
                    <p><span className="font-medium">Status:</span> {result.data?.batch?.status}</p>
                    <p className="text-green-600 font-medium mt-2">✓ QR now expired (one-time use)</p>
                  </div>
                ) : (
                  <p className="text-sm text-red-700">{result.message}</p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
