import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { useAuth } from '../hooks/useAuth';
import { Eye, EyeOff, Shield } from 'lucide-react';

export default function LoginPage() {
  const { login } = useAuth();
  const [form, setForm] = useState({ email: '', password: '', totpCode: '' });
  const [showPass, setShowPass] = useState(false);
  const [mfaStep, setMfaStep] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await login(form.email, form.password, mfaStep ? form.totpCode : undefined);
      if (res?.mfaRequired) setMfaStep(true);
    } catch (err: any) {
      toast.error(err?.data?.message || 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-brand-900 via-brand-800 to-indigo-900">
      <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
        className="w-full max-w-md mx-4">
        <div className="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl p-10">
          {/* Logo */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-brand-600 rounded-2xl mb-4 shadow-lg">
              <Shield className="text-white" size={28} />
            </div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">PharmaTrust</h1>
            <p className="text-gray-500 dark:text-gray-400 mt-1 text-sm">Blockchain Medicine Supply Chain</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {!mfaStep ? (
              <>
                <div>
                  <label className="label">Email</label>
                  <input type="email" required value={form.email} placeholder="you@company.com"
                    onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                    className="input" />
                </div>
                <div>
                  <label className="label">Password</label>
                  <div className="relative">
                    <input type={showPass ? 'text' : 'password'} required value={form.password}
                      placeholder="Enter password"
                      onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                      className="input pr-10" />
                    <button type="button" onClick={() => setShowPass(p => !p)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                      {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div>
                <label className="label">MFA Code</label>
                <input type="text" required value={form.totpCode} placeholder="6-digit authenticator code"
                  maxLength={6} onChange={e => setForm(f => ({ ...f, totpCode: e.target.value }))}
                  className="input text-center text-2xl tracking-widest" />
                <p className="text-xs text-gray-500 mt-2 text-center">Enter the code from your authenticator app</p>
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full py-3 text-base">
              {loading ? 'Signing in…' : mfaStep ? 'Verify Code' : 'Sign In'}
            </button>
          </form>

          <p className="text-center text-sm text-gray-500 dark:text-gray-400 mt-6">
            No account? <Link to="/register" className="text-brand-600 font-medium hover:underline">Register</Link>
          </p>
        </div>
      </motion.div>
    </div>
  );
}
