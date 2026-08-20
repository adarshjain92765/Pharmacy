import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { useAuth } from '../hooks/useAuth';
import { Eye, EyeOff, Shield } from 'lucide-react';

const ROLES = [
  { value: 'MANUFACTURER',    label: 'Manufacturer (Medicine Company)' },
  { value: 'CF_AGENT',        label: 'C&F Agent' },
  { value: 'DISTRIBUTOR',     label: 'Distributor / Wholesaler' },
  { value: 'MEDICAL_STORE',   label: 'Medical Store (Retailer)' },
  { value: 'DRUG_INSPECTOR',  label: 'Drug Inspector' },
  { value: 'GOVERNMENT_ADMIN',label: 'Government Admin' },
  { value: 'CONSUMER',        label: 'Consumer (QR Verify only)' },
];

export default function RegisterPage() {
  const { register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'MANUFACTURER', organisationName: '', region: '', licenseNo: '' });
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await register(form);
    } catch (err: any) {
      toast.error(err?.data?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-brand-900 via-brand-800 to-indigo-900 py-10">
      <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
        className="w-full max-w-lg mx-4">
        <div className="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl p-10">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-14 h-14 bg-brand-600 rounded-2xl mb-3">
              <Shield className="text-white" size={24} />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Create Account</h1>
            <p className="text-gray-500 text-sm mt-1">Join PharmaTrust network</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <label className="label">Full Name</label>
                <input required placeholder="Your full name" value={form.name} onChange={set('name')} className="input" />
              </div>
              <div className="col-span-2">
                <label className="label">Email</label>
                <input type="email" required placeholder="you@company.com" value={form.email} onChange={set('email')} className="input" />
              </div>
              <div className="col-span-2">
                <label className="label">Password</label>
                <div className="relative">
                  <input type={showPass ? 'text' : 'password'} required minLength={8} value={form.password}
                    placeholder="Min. 8 characters" onChange={set('password')} className="input pr-10" />
                  <button type="button" onClick={() => setShowPass(p => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <div className="col-span-2">
                <label className="label">Role</label>
                <select value={form.role} onChange={set('role')} className="input">
                  {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <label className="label">Organisation Name</label>
                <input placeholder="Company / Hospital name" value={form.organisationName} onChange={set('organisationName')} className="input" />
              </div>
              <div>
                <label className="label">Region</label>
                <input placeholder="e.g. Punjab" value={form.region} onChange={set('region')} className="input" />
              </div>
              <div>
                <label className="label">License No.</label>
                <input placeholder="Drug license no." value={form.licenseNo} onChange={set('licenseNo')} className="input" />
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full py-3 text-base mt-2">
              {loading ? 'Creating account…' : 'Create Account'}
            </button>
          </form>

          <p className="text-center text-sm text-gray-500 dark:text-gray-400 mt-5">
            Already registered? <Link to="/login" className="text-brand-600 font-medium hover:underline">Sign In</Link>
          </p>
        </div>
      </motion.div>
    </div>
  );
}
