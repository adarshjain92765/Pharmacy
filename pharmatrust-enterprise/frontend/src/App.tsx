import { Routes, Route, Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { RootState } from './store';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import PublicScanPage from './pages/PublicScanPage';
import DashboardLayout from './components/layout/DashboardLayout';
import BatchesPage from './pages/dashboard/BatchesPage';
import NewBatchPage from './pages/dashboard/NewBatchPage';
import QrSplitPage from './pages/dashboard/QrSplitPage';
import ComplaintsPage from './pages/dashboard/ComplaintsPage';
import AnalyticsPage from './pages/dashboard/AnalyticsPage';
import BlockchainExplorerPage from './pages/dashboard/BlockchainExplorerPage';

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const token = useSelector((s: RootState) => s.auth.token);
  return token ? <>{children}</> : <Navigate to="/login" replace />;
}

export default function App() {
  // Dark mode persistence
  const dark = localStorage.getItem('theme') === 'dark';
  if (dark) document.documentElement.classList.add('dark');

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/scan/:token" element={<PublicScanPage />} />
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/dashboard" element={
        <PrivateRoute><DashboardLayout /></PrivateRoute>
      }>
        <Route index element={<BatchesPage />} />
        <Route path="batches" element={<BatchesPage />} />
        <Route path="batches/new" element={<NewBatchPage />} />
        <Route path="qr/split" element={<QrSplitPage />} />
        <Route path="complaints" element={<ComplaintsPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="explorer" element={<BlockchainExplorerPage />} />
      </Route>
    </Routes>
  );
}
