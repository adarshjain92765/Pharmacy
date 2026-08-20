const STATUS_STYLES: Record<string, string> = {
  MANUFACTURED:    'bg-blue-100   text-blue-700   dark:bg-blue-900/40  dark:text-blue-300',
  IN_TRANSIT:      'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300',
  RECEIVED:        'bg-green-100  text-green-700  dark:bg-green-900/40  dark:text-green-300',
  EXPIRY_WARNING:  'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
  EXPIRED:         'bg-red-100    text-red-700    dark:bg-red-900/40    dark:text-red-300',
  FROZEN:          'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
  RECALLED:        'bg-rose-100   text-rose-700   dark:bg-rose-900/40   dark:text-rose-300',
  OPEN:            'bg-red-100    text-red-700',
  ACKNOWLEDGED:    'bg-yellow-100 text-yellow-700',
  RESOLVED:        'bg-green-100  text-green-700',
  GENUINE:         'bg-green-100  text-green-700',
  COUNTERFEIT_DETECTED: 'bg-red-100 text-red-700',
  LOW:             'bg-yellow-100 text-yellow-700',
  MEDIUM:          'bg-orange-100 text-orange-700',
  HIGH:            'bg-red-100    text-red-700',
  CRITICAL:        'bg-rose-100   text-rose-700',
};

export default function StatusBadge({ status }: { status: string }) {
  const cls = STATUS_STYLES[status] || 'bg-gray-100 text-gray-600';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${cls}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}
