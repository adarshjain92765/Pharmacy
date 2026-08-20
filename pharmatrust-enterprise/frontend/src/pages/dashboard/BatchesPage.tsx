import { motion } from 'framer-motion';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, Send, CheckCircle, AlertTriangle } from 'lucide-react';
import { useGetBatchesQuery, useTransferBatchMutation, useConfirmReceiptMutation } from '../../api/api';
import { RootState } from '../../store';
import StatusBadge from '../../components/ui/StatusBadge';

const COLUMNS = [
  { key: 'ManufacturerMSP', label: 'Manufacturer',  icon: '🏭', color: 'border-blue-200   bg-blue-50   dark:bg-blue-950/30' },
  { key: 'CFAgentMSP',      label: 'C&F Agent',     icon: '🚚', color: 'border-yellow-200 bg-yellow-50 dark:bg-yellow-950/30' },
  { key: 'DistributorMSP',  label: 'Distributor',   icon: '🏪', color: 'border-purple-200 bg-purple-50 dark:bg-purple-950/30' },
  { key: 'MedicalStoreMSP', label: 'Medical Store', icon: '🏥', color: 'border-green-200  bg-green-50  dark:bg-green-950/30' },
];

const NEXT: Record<string, string> = {
  ManufacturerMSP: 'CFAgentMSP',
  CFAgentMSP:      'DistributorMSP',
  DistributorMSP:  'MedicalStoreMSP',
};

export default function BatchesPage() {
  const user = useSelector((s: RootState) => s.auth.user);
  const { data: batches = [], isLoading, refetch } = useGetBatchesQuery(undefined);
  const [transfer] = useTransferBatchMutation();
  const [confirm]  = useConfirmReceiptMutation();

  const handleTransfer = async (batchNumber: string) => {
    const toMsp = NEXT[user?.mspId || ''];
    if (!toMsp) return toast.error('No next stage to transfer to');
    try {
      await transfer({ batchNumber, toMsp }).unwrap();
      toast.success('Batch transferred ✓');
      refetch();
    } catch (e: any) {
      toast.error(e?.data?.message || 'Transfer failed');
    }
  };

  const handleConfirm = async (batchNumber: string) => {
    try {
      await confirm(batchNumber).unwrap();
      toast.success('Receipt confirmed ✓');
      refetch();
    } catch (e: any) {
      toast.error(e?.data?.message || 'Confirm failed');
    }
  };

  const allBatches: any[] = Array.isArray(batches) ? batches : [];

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Medicine Batches</h1>
          <p className="text-gray-500 text-sm mt-1">Complete supply chain overview</p>
        </div>
        {user?.role === 'MANUFACTURER' && (
          <Link to="/dashboard/batches/new" className="btn-primary flex items-center gap-2">
            <Plus size={16} /> Register Batch
          </Link>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="rounded-2xl border bg-gray-100 dark:bg-gray-800 animate-pulse h-48" />
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto pb-2">
          <div className="grid grid-cols-4 gap-4 min-w-[900px]">
            {COLUMNS.map(col => {
              const colBatches = allBatches.filter(b => b.currentOwnerMsp === col.key);
              return (
                <div key={col.key} className={`rounded-2xl border-2 ${col.color} overflow-hidden`}>
                  <div className="px-4 py-3 border-b border-black/5 flex items-center justify-between">
                    <span className="font-semibold text-sm flex items-center gap-2">
                      {col.icon} {col.label}
                    </span>
                    <span className="bg-black/10 text-xs px-2 py-0.5 rounded-full font-medium">
                      {colBatches.length}
                    </span>
                  </div>
                  <div className="p-3 space-y-3 min-h-32">
                    {colBatches.length === 0 && (
                      <p className="text-center text-gray-400 text-xs py-6">No batches</p>
                    )}
                    {colBatches.map((b: any) => (
                      <motion.div key={b.batchNumber}
                        initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                        className="bg-white dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800 p-3 shadow-sm">
                        <div className="flex items-start justify-between gap-1 mb-2">
                          <p className="font-semibold text-sm text-gray-900 dark:text-white truncate">{b.medicineName}</p>
                          <StatusBadge status={b.status} />
                        </div>
                        <p className="text-xs text-gray-400 font-mono mb-1">{b.batchNumber}</p>
                        <p className="text-xs text-gray-500">Expiry: {b.expiryDate}</p>
                        <p className="text-xs text-gray-500">Qty: {b.quantity}</p>
                        {['EXPIRY_WARNING','EXPIRED','RECALLED','FROZEN'].includes(b.status) && (
                          <p className="text-xs text-red-500 font-semibold mt-1">🚫 Sale Blocked</p>
                        )}
                        <div className="flex flex-col gap-1 mt-2">
                          {b.currentOwnerMsp === user?.mspId && NEXT[user?.mspId || ''] &&
                            !['EXPIRY_WARNING','EXPIRED','RECALLED','FROZEN'].includes(b.status) && (
                            <button onClick={() => handleTransfer(b.batchNumber)}
                              className="w-full flex items-center justify-center gap-1 text-xs bg-green-600 text-white py-1 rounded-lg hover:bg-green-700 transition">
                              <Send size={11} /> Transfer
                            </button>
                          )}
                          {b.currentOwnerMsp === user?.mspId && b.status === 'IN_TRANSIT' && (
                            <button onClick={() => handleConfirm(b.batchNumber)}
                              className="w-full flex items-center justify-center gap-1 text-xs bg-brand-600 text-white py-1 rounded-lg hover:bg-brand-700 transition">
                              <CheckCircle size={11} /> Confirm
                            </button>
                          )}
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
