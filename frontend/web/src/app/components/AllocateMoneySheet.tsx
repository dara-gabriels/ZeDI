import { useState } from 'react';
import { X, CheckCircle, Percent } from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { useWallet } from '../context/WalletContext';

interface AllocateMoneySheetProps {
  onClose: () => void;
}

export function AllocateMoneySheet({ onClose }: AllocateMoneySheetProps) {
  const [amount, setAmount] = useState('');
  const [selectedExpense, setSelectedExpense] = useState('');
  const [inputMode, setInputMode] = useState<'value' | 'percentage'>('value');
  const [source, setSource] = useState<'wallet' | 'tree'>('wallet');

  const { wallet, expenses, allocate } = useWallet();
  const [isLoading, setIsLoading] = useState(false);

  const expense = expenses.find((e) => e.id === selectedExpense);
  const availableBalance = source === 'wallet' ? wallet.unallocated : 0; // tree balance Phase 7

  const amountNum = inputMode === 'value'
    ? parseFloat(amount) || 0
    : (parseFloat(amount) || 0) * availableBalance / 100;

  const newSourceBalance = availableBalance - amountNum;
  const newExpenseBalance = expense ? expense.balance + amountNum : 0;
  const suggestedDaily = expense?.suggestedDailySpend ?? 0;

  const isValid = amountNum > 0 && amountNum <= availableBalance && !!selectedExpense;

  const handleConfirm = async () => {
    if (!isValid || !expense) return;
    setIsLoading(true);
    try {
      await allocate(expense.id, amountNum);
      toast.success(`₦${amountNum.toLocaleString()} allocated to ${expense.name}!`);
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Allocation failed.';
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50">
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        className="w-full max-w-lg bg-card rounded-t-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-6">
          <h3>Allocate money</h3>
          <button
            onClick={onClose}
            className="p-2 hover:bg-accent rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Source Selection */}
          <div>
            <label className="block mb-2">Allocate from</label>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setSource('wallet');
                  setAmount('');
                }}
                className={`flex-1 py-3 px-4 rounded-xl text-sm transition-colors text-left ${
                  source === 'wallet'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                }`}
              >
                <div className="flex flex-col">
                  <span className="font-medium">Main Wallet</span>
                  <span className="text-xs opacity-80 font-numeric">
                    ₦ {wallet.unallocated.toLocaleString()}
                  </span>
                </div>
              </button>
              <button
                onClick={() => {
                  setSource('tree');
                  setAmount('');
                }}
                className={`flex-1 py-3 px-4 rounded-xl text-sm transition-colors text-left ${
                  source === 'tree'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                }`}
              >
                <div className="flex flex-col">
                  <span className="font-medium">Tree Balance</span>
                  <span className="text-xs opacity-80 font-numeric">
                    Tree — Phase 7
                  </span>
                </div>
              </button>
            </div>
          </div>

          <div className="bg-secondary rounded-xl p-4">
            <p className="text-sm text-muted-foreground mb-1">
              From: {source === 'wallet' ? 'Main Wallet' : 'Tree Balance'}
            </p>
            <p className="text-sm font-numeric">
              Available: ₦ {availableBalance.toLocaleString()}
            </p>
          </div>

          <div>
            <label className="block mb-2">Select expense</label>
            <select
              value={selectedExpense}
              onChange={(e) => setSelectedExpense(e.target.value)}
              className="w-full px-4 py-3 bg-input-background border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">Choose an expense</option>
              {expenses
                .filter((e) => e.status === 'active')
                .map((exp) => (
                  <option key={exp.id} value={exp.id}>
                    {exp.name} (₦ {exp.balance.toLocaleString()})
                  </option>
                ))}
            </select>
          </div>

          {/* Input Mode Toggle */}
          <div>
            <label className="block mb-2">Input method</label>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setInputMode('value');
                  setAmount('');
                }}
                className={`flex-1 py-2 rounded-lg text-sm transition-colors ${
                  inputMode === 'value'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                }`}
              >
                Fixed Amount
              </button>
              <button
                onClick={() => {
                  setInputMode('percentage');
                  setAmount('');
                }}
                className={`flex-1 py-2 rounded-lg text-sm transition-colors flex items-center justify-center gap-2 ${
                  inputMode === 'percentage'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                }`}
              >
                <Percent className="w-4 h-4" />
                Percentage
              </button>
            </div>
          </div>

          <div>
            <label className="block mb-2">
              {inputMode === 'value' ? 'Amount' : 'Percentage of unallocated'}
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">
                {inputMode === 'value' ? '₦' : '%'}
              </span>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                max={inputMode === 'percentage' ? 100 : undefined}
                className="w-full pl-10 pr-4 py-3 bg-input-background border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-ring font-numeric"
              />
            </div>
            {inputMode === 'percentage' && amount && (
              <p className="text-sm text-muted-foreground mt-2">
                = ₦ {amountNum.toLocaleString()}
              </p>
            )}
          </div>

          {/* Quick Percentage Buttons */}
          {inputMode === 'percentage' && (
            <div className="grid grid-cols-4 gap-2">
              {[25, 50, 75, 100].map((percent) => (
                <button
                  key={percent}
                  onClick={() => setAmount(percent.toString())}
                  className="py-2 bg-secondary text-secondary-foreground rounded-lg text-sm hover:bg-secondary/80 transition-colors"
                >
                  {percent}%
                </button>
              ))}
            </div>
          )}

          {isValid && (
            <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 space-y-2">
              <h4 className="flex items-center gap-2 text-sm">
                <CheckCircle className="w-4 h-4 text-primary" />
                Allocation preview
              </h4>
              <div className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Amount to allocate:</span>
                  <span className="font-numeric text-primary">₦ {amountNum.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    {source === 'wallet' ? 'Main Wallet' : 'Tree Balance'} after:
                  </span>
                  <span className="font-numeric">₦ {newSourceBalance.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{expense?.name} after:</span>
                  <span className="font-numeric">₦ {newExpenseBalance.toLocaleString()}</span>
                </div>
                {suggestedDaily > 0 && (
                  <div className="flex justify-between pt-2 border-t border-border">
                    <span className="text-muted-foreground">Suggested daily spend:</span>
                    <span className="font-numeric">₦ {suggestedDaily.toLocaleString()}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          <button
            onClick={() => { void handleConfirm(); }}
            disabled={!isValid || isLoading}
            className="w-full py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? 'Allocating…' : 'Confirm allocation'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}