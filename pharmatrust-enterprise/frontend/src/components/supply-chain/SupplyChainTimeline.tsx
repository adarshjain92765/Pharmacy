import { motion } from 'framer-motion';
import { CheckCircle, Circle, Clock } from 'lucide-react';

const STAGES = [
  { key: 'MANUFACTURER', label: 'Manufacturer', icon: '🏭' },
  { key: 'CF_AGENT',     label: 'C&F Agent',    icon: '🚚' },
  { key: 'DISTRIBUTOR',  label: 'Distributor',  icon: '🏪' },
  { key: 'MEDICAL_STORE',label: 'Medical Store', icon: '🏥' },
];

interface Transfer {
  from: string;
  to: string;
  timestamp: string;
  txId?: string;
  actor?: string;
}

interface Props {
  currentLocation: string;
  transfers: Transfer[];
}

export default function SupplyChainTimeline({ currentLocation, transfers }: Props) {
  const currentIdx = STAGES.findIndex(s =>
    s.key === currentLocation || s.label.toUpperCase().replace(/ /g,'_') === currentLocation
  );

  return (
    <div className="overflow-x-auto pb-2">
      <div className="flex items-start gap-0 min-w-[640px] relative">
        {/* Connecting line */}
        <div className="absolute top-6 left-8 right-8 h-0.5 bg-gray-200 dark:bg-gray-700 z-0" />
        <motion.div className="absolute top-6 left-8 h-0.5 bg-brand-500 z-0"
          initial={{ width: 0 }}
          animate={{ width: `${Math.max(0, currentIdx) / (STAGES.length - 1) * 100}%` }}
          transition={{ duration: 0.8, ease: 'easeOut' }} />

        {STAGES.map((stage, idx) => {
          const done    = idx < currentIdx;
          const current = idx === currentIdx;
          const future  = idx > currentIdx;

          // Find matching transfer
          const tx = transfers.find(t =>
            t.to?.includes(stage.key) || t.to?.toLowerCase().includes(stage.label.toLowerCase())
          );

          return (
            <div key={stage.key} className="flex-1 flex flex-col items-center z-10">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: idx * 0.15, type: 'spring', stiffness: 200 }}
                className={`w-12 h-12 rounded-2xl flex items-center justify-center text-xl mb-3 shadow-sm
                  ${done    ? 'bg-brand-600 ring-2 ring-brand-300' :
                    current ? 'bg-white dark:bg-gray-900 ring-2 ring-brand-500 ring-offset-2' :
                              'bg-gray-100 dark:bg-gray-800'}`}>
                {done ? '✓' : stage.icon}
              </motion.div>

              <p className={`text-xs font-semibold text-center mb-1
                ${done || current ? 'text-gray-800 dark:text-white' : 'text-gray-400'}`}>
                {stage.label}
              </p>

              {tx ? (
                <div className="text-center">
                  <p className="text-xs text-gray-500">{new Date(tx.timestamp).toLocaleDateString()}</p>
                  {tx.txId && (
                    <p className="text-xs text-brand-500 font-mono mt-0.5 truncate max-w-24"
                       title={tx.txId}>
                      {tx.txId.substring(0, 10)}…
                    </p>
                  )}
                </div>
              ) : current ? (
                <span className="text-xs text-brand-500 font-medium flex items-center gap-1">
                  <Clock size={10} /> Current
                </span>
              ) : (
                <span className="text-xs text-gray-300">—</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
