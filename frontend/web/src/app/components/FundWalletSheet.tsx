import { useState } from 'react';
import { X } from 'lucide-react';
import { motion } from 'motion/react';

interface FundWalletSheetProps {
  onClose: () => void;
}

export function FundWalletSheet({ onClose }: FundWalletSheetProps) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('bank-transfer');

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50">
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        className="w-full max-w-lg bg-card rounded-t-3xl p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between mb-6">
          <h3>Fund wallet</h3>
          <button
            onClick={onClose}
            className="p-2 hover:bg-accent rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block mb-2">Amount</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">
                ₦
              </span>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                className="w-full pl-10 pr-4 py-3 bg-input-background border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-ring font-numeric"
              />
            </div>
          </div>

          <div>
            <label className="block mb-2">Method</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="w-full px-4 py-3 bg-input-background border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="bank-transfer">Bank transfer</option>
              <option value="card">Card</option>
              <option value="bank-link">Bank link</option>
            </select>
          </div>

          <div className="border border-border/20 rounded-xl p-4" style={{ backgroundColor: 'var(--soft-lilac)', borderColor: 'var(--soft-lilac)' }}>
            <p className="text-sm text-muted-foreground">
              Wallet money must be allocated before it can be spent.
            </p>
          </div>

          <button
            onClick={onClose}
            className="w-full py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors"
          >
            Continue
          </button>
        </div>
      </motion.div>
    </div>
  );
}