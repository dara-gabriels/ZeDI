import { useState } from 'react';
import { X, Calendar, RefreshCw } from 'lucide-react';
import { useWallet } from '../context/WalletContext';
import { toast } from 'sonner';

interface CreateBillSheetProps {
  onClose: () => void;
}

export function CreateBillSheet({ onClose }: CreateBillSheetProps) {
  const [billName, setBillName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [recurring, setRecurring] = useState(true);
  const [recurringPeriod, setRecurringPeriod] = useState<'monthly' | 'weekly' | 'yearly'>('monthly');
  const [autoLink, setAutoLink] = useState(true);

  const { expenses } = useWallet();
  const billsExpense = expenses.find(e => e.name === 'Bills & Utilities');

  const handleCreate = () => {
    if (!billName || !amount || !dueDate) {
      toast.error('Please fill in all required fields');
      return;
    }

    // In a real app, this would create the bill
    toast.success(
      `Bill "${billName}" created${recurring ? ' as recurring' : ''}${
        autoLink && billsExpense ? ' and linked to Bills & Utilities' : ''
      }`
    );
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-50" onClick={onClose} />
      <div className="fixed inset-x-0 bottom-0 z-50 bg-card rounded-t-3xl max-h-[90vh] overflow-hidden animate-in slide-in-from-bottom duration-300">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h3>Create Bill</h3>
          <button onClick={onClose} className="p-2 hover:bg-accent rounded-lg transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto max-h-[80vh] pb-6">
          <div className="p-4 space-y-6">
            {/* Info */}
            <div className="bg-primary/5 border border-primary/20 rounded-xl p-4">
              <p className="text-sm text-muted-foreground">
                Create bills for recurring expenses like subscriptions, utilities, and rent. ZeDI will
                track due dates and help you stay on top of payments.
              </p>
            </div>

            {/* Bill Name */}
            <div>
              <label className="block text-sm text-muted-foreground mb-2">Bill Name*</label>
              <input
                type="text"
                placeholder="e.g., Netflix, Rent, Electricity"
                value={billName}
                onChange={(e) => setBillName(e.target.value)}
                className="w-full px-4 py-3 bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            {/* Amount */}
            <div>
              <label className="block text-sm text-muted-foreground mb-2">Amount*</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">
                  ₦
                </span>
                <input
                  type="number"
                  placeholder="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full pl-8 pr-4 py-3 bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-ring font-numeric"
                />
              </div>
            </div>

            {/* Due Date */}
            <div>
              <label className="block text-sm text-muted-foreground mb-2">First Due Date*</label>
              <div className="relative">
                <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full pl-12 pr-4 py-3 bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            </div>

            {/* Recurring Toggle */}
            <div className="bg-secondary rounded-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-primary" />
                  <h4>Recurring Bill</h4>
                </div>
                <button
                  onClick={() => setRecurring(!recurring)}
                  className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
                    recurring ? 'bg-primary' : 'bg-muted'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                      recurring ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {recurring && (
                <div>
                  <label className="block text-sm text-muted-foreground mb-2">Frequency</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['weekly', 'monthly', 'yearly'] as const).map((period) => (
                      <button
                        key={period}
                        onClick={() => setRecurringPeriod(period)}
                        className={`py-2 rounded-lg text-sm transition-colors ${
                          recurringPeriod === period
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-background border border-border hover:bg-accent'
                        }`}
                      >
                        {period.charAt(0).toUpperCase() + period.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Auto-link to Bills & Utilities */}
            {billsExpense && (
              <div className="bg-secondary rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <h4 className="mb-1">Auto-link to Expense</h4>
                    <p className="text-sm text-muted-foreground">
                      Automatically link to Bills & Utilities expense for tracking
                    </p>
                  </div>
                  <button
                    onClick={() => setAutoLink(!autoLink)}
                    className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ml-4 ${
                      autoLink ? 'bg-primary' : 'bg-muted'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                        autoLink ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
                {autoLink && (
                  <div className="mt-3 p-3 bg-primary/5 border border-primary/20 rounded-lg">
                    <p className="text-sm text-muted-foreground">
                      Will be linked to{' '}
                      <span className="text-foreground font-medium">{billsExpense.name}</span> expense
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Create Button */}
            <div className="flex gap-3 pt-4">
              <button
                onClick={onClose}
                className="flex-1 py-3 bg-secondary text-secondary-foreground rounded-xl hover:bg-secondary/80 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleCreate}
                className="flex-1 py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors"
              >
                Create Bill
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
