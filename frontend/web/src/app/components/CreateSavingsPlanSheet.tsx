import { useState } from 'react';
import { X } from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { apiCreateSavingsPlan, apiListExpenses, type SavingsPlanData, type ExpenseData, ApiError } from '../../lib/api';
import { useEffect } from 'react';

interface CreateSavingsPlanSheetProps {
  onClose: () => void;
  onCreated: (plan: SavingsPlanData) => void;
}

const SAVINGS_TYPES = [
  { id: 'rent', name: 'Rent', description: 'Save for monthly/yearly rent payments' },
  { id: 'school-fees', name: 'School Fees', description: 'Education expenses for family' },
  { id: 'household', name: 'Household', description: 'General household savings' },
  { id: 'emergency', name: 'Emergency Fund', description: 'Unexpected expenses' },
  { id: 'travel', name: 'Travel', description: 'Vacation and travel savings' },
  { id: 'custom', name: 'Custom', description: 'Create your own savings goal' },
];

const FREQ_OPTIONS = [
  { value: 30, label: 'Monthly (30 days)' },
  { value: 90, label: 'Quarterly (90 days)' },
  { value: 180, label: 'Bi-annually (180 days)' },
  { value: 365, label: 'Yearly (365 days)' },
];

const MIN_DATE = new Date();
MIN_DATE.setDate(MIN_DATE.getDate() + 1);

export function CreateSavingsPlanSheet({ onClose, onCreated }: CreateSavingsPlanSheetProps) {
  const [step, setStep] = useState<'select-type' | 'details'>('select-type');
  const [planName, setPlanName] = useState('');
  const [targetNaira, setTargetNaira] = useState('');
  const [contribNaira, setContribNaira] = useState('');
  const [freqDays, setFreqDays] = useState(30);
  // Single selector driving maturity routing — mirrors the backend's
  // priority order (linkedExpenseId wins if set, else payoutToWallet,
  // else auto-create). '' = auto-create, '__wallet__' = payoutToWallet,
  // anything else = an expense id.
  const [maturityDestination, setMaturityDestination] = useState('');
  const [maturityDate, setMaturityDate] = useState('');
  const [autoRenew, setAutoRenew] = useState(false);
  const [expenses, setExpenses] = useState<ExpenseData[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiListExpenses().then(setExpenses).catch(() => {});
  }, []);

  const handleTypeSelect = (typeId: string) => {
    const type = SAVINGS_TYPES.find((t) => t.id === typeId);
    if (type && type.id !== 'custom') setPlanName(type.name);
    setStep('details');
  };

  const handleCreate = async () => {
    if (!planName || !targetNaira || !contribNaira || !maturityDate) {
      toast.error('Please fill in all required fields');
      return;
    }
    const targetKobo = Math.round(Number(targetNaira) * 100);
    const contribKobo = Math.round(Number(contribNaira) * 100);
    if (targetKobo <= 0 || contribKobo <= 0) {
      toast.error('Amounts must be greater than zero');
      return;
    }

    setSubmitting(true);
    toast.loading('Creating savings plan…', { id: 'create-plan' });

    try {
      const plan = await apiCreateSavingsPlan({
        name: planName,
        targetKobo: targetKobo.toString(),
        contributionAmountKobo: contribKobo.toString(),
        contributionFreqDays: freqDays,
        linkedExpenseId:
          maturityDestination && maturityDestination !== '__wallet__' ? maturityDestination : undefined,
        payoutToWallet: maturityDestination === '__wallet__',
        maturityDate: new Date(maturityDate).toISOString(),
        autoRenew,
      });
      toast.success(`${planName} created!`, { id: 'create-plan' });
      onCreated(plan);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to create plan. Please try again.';
      toast.error(msg, { id: 'create-plan' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-50" onClick={onClose} />
      <div className="fixed inset-x-0 bottom-0 z-50 bg-card rounded-t-3xl max-h-[90vh] overflow-hidden">
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        >
          <div className="flex items-center justify-between p-4 border-b border-border">
            <h3>Create Savings Plan</h3>
            <button onClick={onClose} className="p-2 hover:bg-accent rounded-lg transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="overflow-y-auto max-h-[80vh] pb-6">
            {step === 'select-type' && (
              <div className="p-4 space-y-4">
                <p className="text-sm text-muted-foreground">Choose a savings plan type</p>
                <div className="space-y-2">
                  {SAVINGS_TYPES.map((type) => (
                    <button
                      key={type.id}
                      onClick={() => handleTypeSelect(type.id)}
                      className="w-full flex items-center justify-between p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors text-left"
                    >
                      <div>
                        <p className="font-medium mb-1">{type.name}</p>
                        <p className="text-sm text-muted-foreground">{type.description}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step === 'details' && (
              <div className="p-4 space-y-5">
                <div>
                  <label className="block text-sm text-muted-foreground mb-2">Plan Name <span className="text-red-400">*</span></label>
                  <input
                    type="text"
                    value={planName}
                    onChange={(e) => setPlanName(e.target.value)}
                    placeholder="e.g., Rent Reserve"
                    className="w-full px-4 py-3 bg-secondary border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                <div>
                  <label className="block text-sm text-muted-foreground mb-2">Target Amount (₦) <span className="text-red-400">*</span></label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">₦</span>
                    <input
                      type="number"
                      value={targetNaira}
                      onChange={(e) => setTargetNaira(e.target.value)}
                      placeholder="0"
                      min="1"
                      className="w-full pl-10 pr-4 py-3 bg-secondary border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-ring font-numeric"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm text-muted-foreground mb-2">Contribution Amount (₦) <span className="text-red-400">*</span></label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">₦</span>
                    <input
                      type="number"
                      value={contribNaira}
                      onChange={(e) => setContribNaira(e.target.value)}
                      placeholder="0"
                      min="1"
                      className="w-full pl-10 pr-4 py-3 bg-secondary border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-ring font-numeric"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm text-muted-foreground mb-2">Contribution Frequency</label>
                  <select
                    value={freqDays}
                    onChange={(e) => setFreqDays(Number(e.target.value))}
                    className="w-full px-4 py-3 bg-secondary border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    {FREQ_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm text-muted-foreground mb-2">Maturity Date <span className="text-red-400">*</span></label>
                  <input
                    type="date"
                    value={maturityDate}
                    onChange={(e) => setMaturityDate(e.target.value)}
                    min={MIN_DATE.toISOString().split('T')[0]}
                    className="w-full px-4 py-3 bg-secondary border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                <div>
                  <label className="block text-sm text-muted-foreground mb-2">What happens at maturity?</label>
                  <p className="text-xs text-muted-foreground mb-2">
                    {maturityDestination === '__wallet__'
                      ? 'Funds will land in your wallet for you to allocate manually.'
                      : maturityDestination
                        ? 'Funds will flow directly into this expense.'
                        : 'A new expense will be created automatically to hold the funds.'}
                  </p>
                  <select
                    value={maturityDestination}
                    onChange={(e) => setMaturityDestination(e.target.value)}
                    className="w-full px-4 py-3 bg-secondary border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="">Auto-create a savings destination</option>
                    <option value="__wallet__">Add to wallet (I'll allocate manually)</option>
                    {expenses.map((exp) => (
                      <option key={exp.id} value={exp.id}>Link to: {exp.name}</option>
                    ))}
                  </select>
                </div>

                <div className="border border-border rounded-xl p-4">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <p className="font-medium mb-1">Auto-renew</p>
                      <p className="text-sm text-muted-foreground">Restart cycle after maturity</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoRenew}
                      onChange={(e) => setAutoRenew(e.target.checked)}
                      className="w-5 h-5 rounded border-border"
                    />
                  </label>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={() => setStep('select-type')}
                    className="flex-1 py-3 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
                  >
                    Back
                  </button>
                  <button
                    onClick={handleCreate}
                    disabled={submitting}
                    className="flex-1 py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50"
                  >
                    {submitting ? 'Creating…' : 'Create Plan'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </>
  );
}
