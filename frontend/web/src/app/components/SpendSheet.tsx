import { useState, useEffect, useRef } from 'react';
import { X, CheckCircle, AlertCircle, Receipt, ScanLine, Loader2, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { BillPaymentSheet } from './BillPaymentSheet';
import { toast } from 'sonner';
import { useWallet } from '../context/WalletContext';
import { apiResolveName, apiInitiateSpend, apiGetTreeSummary, ApiError, type TreeMemberData } from '../../lib/api';
import { NIGERIAN_BANKS } from '../../lib/banks';
import { SpendService } from '../../lib/spendKey';

interface SpendSheetProps {
  expenseId?: string;
  onClose: () => void;
}

export function SpendSheet({ expenseId, onClose }: SpendSheetProps) {
  const { expenses, refresh } = useWallet();

  const [amount, setAmount] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [accountName, setAccountName] = useState('');
  const [resolving, setResolving] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [showPinEntry, setShowPinEntry] = useState(false);
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [selectedExpenseId, setSelectedExpenseId] = useState(expenseId ?? '');
  const [showBillPayment, setShowBillPayment] = useState(false);
  const [showSpendMode, setShowSpendMode] = useState(false);
  // Tree spends require attributing to a specific member — see
  // SpendInput.treeMemberId in the backend. treeExpenseId is fetched once so
  // we can tell whether the selected expense IS the Tree expense.
  const [treeExpenseId, setTreeExpenseId] = useState<string | null>(null);
  const [treeMembers, setTreeMembers] = useState<TreeMemberData[]>([]);
  const [selectedTreeMemberId, setSelectedTreeMemberId] = useState('');

  const resolveDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const expense = expenses.find((e) => e.id === selectedExpenseId);
  const isTreeSpend = !!expense && !!treeExpenseId && expense.id === treeExpenseId;
  /** Amount in Naira (for display and local validation) */
  const amountNaira = parseFloat(amount) || 0;
  /** Amount in kobo (for API calls) */
  const amountKobo = Math.round(amountNaira * 100);

  const activeExpenses = expenses.filter((e) => e.status === 'ACTIVE');

  // Fetch Tree summary once so we know treeExpenseId + members ahead of time
  // (needed the moment an expense is selected, not after).
  useEffect(() => {
    apiGetTreeSummary()
      .then((summary) => {
        setTreeExpenseId(summary.treeExpenseId);
        setTreeMembers(summary.members.filter((m) => m.status === 'ACTIVE'));
      })
      .catch(() => {
        // Tree may not be set up yet for this user — non-Tree spend still
        // works fine either way, so this is a silent no-op.
      });
  }, []);

  // Reset member selection whenever the target expense changes.
  useEffect(() => {
    setSelectedTreeMemberId('');
  }, [selectedExpenseId]);

  // Auto-resolve account name when account + bank are both filled
  useEffect(() => {
    if (resolveDebounceRef.current) clearTimeout(resolveDebounceRef.current);

    if (accountNumber.length === 10 && bankCode) {
      resolveDebounceRef.current = setTimeout(async () => {
        setResolving(true);
        setAccountName('');
        try {
          const result = await apiResolveName(accountNumber, bankCode);
          setAccountName(result.accountName);
        } catch (err) {
          const msg = err instanceof ApiError ? err.message : 'Could not resolve account name';
          toast.error(msg);
        } finally {
          setResolving(false);
        }
      }, 500);
    } else {
      setAccountName('');
    }

    return () => {
      if (resolveDebounceRef.current) clearTimeout(resolveDebounceRef.current);
    };
  }, [accountNumber, bankCode]);

  const handleScan = () => {
    toast.info('Camera will open to scan QR codes or account numbers');
  };

  if (!showSpendMode && !selectedExpenseId) {
    return (
      <>
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50" onClick={onClose}>
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="w-full max-w-lg bg-card rounded-t-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
            style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <h3>How would you like to spend?</h3>
              <button onClick={onClose} className="p-2 hover:bg-accent rounded-lg transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <button
                onClick={() => setShowSpendMode(true)}
                className="w-full flex items-center justify-between p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-primary/10 rounded-lg">
                    <CheckCircle className="w-5 h-5 text-primary" />
                  </div>
                  <div className="text-left">
                    <p className="font-medium">Regular Spend</p>
                    <p className="text-sm text-muted-foreground">Record a payment from an expense category</p>
                  </div>
                </div>
              </button>

              <button
                onClick={() => setShowBillPayment(true)}
                className="w-full flex items-center justify-between p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-primary/10 rounded-lg">
                    <Receipt className="w-5 h-5 text-primary" />
                  </div>
                  <div className="text-left">
                    <p className="font-medium">Pay Bills</p>
                    <p className="text-sm text-muted-foreground">Airtime, data, cable, electricity, etc.</p>
                  </div>
                </div>
              </button>
            </div>
          </motion.div>
        </div>

        {showBillPayment && <BillPaymentSheet onClose={() => { setShowBillPayment(false); onClose(); }} />}
      </>
    );
  }

  if (showSpendMode && !selectedExpenseId) {
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50" onClick={onClose}>
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          transition={{ type: 'spring', damping: 30, stiffness: 300 }}
          className="w-full max-w-lg bg-card rounded-t-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between mb-6">
            <h3>Select expense category</h3>
            <button onClick={onClose} className="p-2 hover:bg-accent rounded-lg transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-2">
            {activeExpenses.map((exp) => (
              <button
                key={exp.id}
                onClick={() => setSelectedExpenseId(exp.id)}
                className="w-full flex items-center justify-between p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
              >
                <div>
                  <p className="font-medium">{exp.name}</p>
                  <p className="text-sm text-muted-foreground font-numeric">
                    ₦{exp.balance.toLocaleString()} available
                  </p>
                </div>
              </button>
            ))}
          </div>
        </motion.div>
      </div>
    );
  }

  if (!expense) return null;

  // WalletContext values are in Naira; compare with amountNaira
  const dailyRemainingNaira = expense.dailyLimit != null
    ? expense.dailyLimit - (expense.spentToday ?? 0)
    : Infinity;

  const validations = {
    balance: amountNaira <= expense.balance,
    status: expense.status === 'ACTIVE',
    dailyLimit: amountNaira <= dailyRemainingNaira,
  };
  const allValid = validations.balance && validations.status && validations.dailyLimit;

  const handleApprove = async () => {
    if (pin.length !== 6) {
      toast.error('Please enter your 6-digit PIN');
      return;
    }
    if (isTreeSpend && !selectedTreeMemberId) {
      toast.error('Please select which family member this spend is for');
      return;
    }
    setSubmitting(true);
    try {
      const idempotencyKey = SpendService.buildKey(
        expense.id,
        String(amountKobo),
        accountNumber,
        bankCode,
        Date.now().toString(),
      );
      await apiInitiateSpend({
        expenseId: expense.id,
        amountKobo: String(amountKobo),
        recipientAccount: accountNumber,
        recipientBank: bankCode,
        recipientName: accountName,
        description: `Transfer to ${accountName}`,
        pin,
        idempotencyKey,
        treeMemberId: isTreeSpend ? selectedTreeMemberId : undefined,
      });
      await refresh();
      toast.success(`₦${amountNaira.toLocaleString()} spent from ${expense.name}`);
      onClose();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Transfer failed. Please try again.';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const selectedBank = NIGERIAN_BANKS.find((b) => b.code === bankCode);

  // PIN Entry Screen
  if (showPinEntry && allValid) {
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50">
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          transition={{ type: 'spring', damping: 30, stiffness: 300 }}
          className="w-full max-w-lg bg-card rounded-t-3xl p-6 shadow-2xl"
        >
          <div className="flex items-center justify-between mb-6">
            <h3>Enter your PIN</h3>
            <button onClick={onClose} className="p-2 hover:bg-accent rounded-lg transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-6">
            <div className="text-center">
              <p className="text-sm text-muted-foreground mb-4">Enter your 6-digit PIN to authorise this payment</p>
              <div className="flex justify-center gap-2 mb-6">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className={`w-10 h-10 rounded-lg border-2 flex items-center justify-center ${
                      pin.length > i ? 'border-primary bg-primary/10' : 'border-border'
                    }`}
                  >
                    {pin.length > i && <div className="w-3 h-3 rounded-full bg-primary" />}
                  </div>
                ))}
              </div>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                autoFocus
                className="w-full px-4 py-3 bg-input-background border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-ring text-center font-numeric text-2xl tracking-widest"
              />
            </div>

            <div className="bg-secondary rounded-xl p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Amount</span>
                <span className="font-numeric">₦{amountNaira.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">To</span>
                <span className="text-sm">{accountName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Bank</span>
                <span className="text-sm">{selectedBank?.name}</span>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => { setShowPinEntry(false); setShowConfirmation(true); }}
                className="flex-1 py-3 bg-secondary text-secondary-foreground rounded-xl hover:bg-secondary/80 transition-colors"
              >
                Back
              </button>
              <button
                onClick={handleApprove}
                disabled={pin.length !== 6 || submitting}
                className="flex-1 py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Confirm Payment
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  // Confirmation Screen
  if (showConfirmation && allValid) {
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50">
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          transition={{ type: 'spring', damping: 30, stiffness: 300 }}
          className="w-full max-w-lg bg-card rounded-t-3xl p-6 shadow-2xl"
        >
          <div className="flex items-center justify-between mb-6">
            <h3>Confirm payment</h3>
            <button onClick={onClose} className="p-2 hover:bg-accent rounded-lg transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-4">
            <div className="bg-secondary rounded-xl p-4">
              <h4 className="text-sm font-medium mb-3">Payee Details</h4>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">Account Name</span>
                  <span className="text-sm font-medium">{accountName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">Account Number</span>
                  <span className="text-sm font-numeric">{accountNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">Bank</span>
                  <span className="text-sm">{selectedBank?.name}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Amount</span>
                <span className="font-numeric">₦{amountNaira.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">From Expense</span>
                <span>{expense.name}</span>
              </div>
              {isTreeSpend && selectedTreeMemberId && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">For</span>
                  <span>{treeMembers.find((m) => m.id === selectedTreeMemberId)?.name}</span>
                </div>
              )}
            </div>

            <div className="bg-primary/5 border border-primary/20 rounded-xl p-4">
              <h4 className="flex items-center gap-2 text-sm mb-3">
                <CheckCircle className="w-4 h-4 text-primary" />
                ZeDI validation
              </h4>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Balance</span>
                  <span className="text-primary">Pass</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Status</span>
                  <span className="text-primary">Pass</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Daily limit</span>
                  <span className="text-primary">Pass</span>
                </div>
              </div>
            </div>

            <div className="bg-secondary rounded-xl p-4">
              <p className="text-sm text-muted-foreground mb-1">After spend</p>
              <p className="font-numeric">
                Expense balance becomes ₦{((expense.balance - amountNaira)).toLocaleString()}
              </p>
            </div>

            <button
              onClick={() => { setShowConfirmation(false); setShowPinEntry(true); }}
              className="w-full py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors"
            >
              Continue to PIN
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // Main input screen
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50">
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        className="w-full max-w-lg bg-card rounded-t-3xl p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between mb-6">
          <h3>Spend from {expense.name}</h3>
          <button onClick={onClose} className="p-2 hover:bg-accent rounded-lg transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          {isTreeSpend && (
            <div>
              <label className="block mb-2 flex items-center gap-2">
                <Users className="w-4 h-4 text-primary" />
                Who is this for?
              </label>
              {treeMembers.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Add a Tree member first before spending from Tree.
                </p>
              ) : (
                <div className="space-y-2">
                  {treeMembers.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedTreeMemberId(m.id)}
                      className={`w-full flex items-center justify-between p-3 rounded-xl border transition-colors text-left ${
                        selectedTreeMemberId === m.id
                          ? 'border-primary bg-primary/5'
                          : 'border-border bg-secondary hover:bg-secondary/80'
                      }`}
                    >
                      <div>
                        <p className="font-medium text-sm">{m.name}</p>
                        <p className="text-xs text-muted-foreground">{m.relationship}</p>
                      </div>
                      <span className="text-sm font-numeric text-muted-foreground">
                        ₦{(Number(m.remainingKobo) / 100).toLocaleString()} left
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block mb-2">Amount</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">₦</span>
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
            <label className="block mb-2">Account Number</label>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={10}
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
                placeholder="0000000000"
                className="flex-1 px-4 py-3 bg-input-background border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-ring font-numeric"
              />
              <button
                onClick={handleScan}
                className="p-3 bg-secondary hover:bg-secondary/80 rounded-xl transition-colors"
                title="Scan QR code or account number"
              >
                <ScanLine className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div>
            <label className="block mb-2">Bank</label>
            <select
              value={bankCode}
              onChange={(e) => setBankCode(e.target.value)}
              className="w-full px-4 py-3 bg-input-background border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">Select bank</option>
              {NIGERIAN_BANKS.map((bank) => (
                <option key={bank.code} value={bank.code}>
                  {bank.name}
                </option>
              ))}
            </select>
          </div>

          {resolving && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />
              Resolving account name…
            </div>
          )}

          {accountName && !resolving && (
            <div className="bg-primary/5 border border-primary/20 rounded-xl p-3">
              <p className="text-sm text-muted-foreground">Account Name</p>
              <p className="font-medium">{accountName}</p>
            </div>
          )}

          {amountNaira > 0 && (
            <div
              className={`rounded-xl p-4 ${
                allValid ? 'bg-primary/5 border border-primary/20' : 'bg-destructive/5 border border-destructive/20'
              }`}
            >
              <h4 className="flex items-center gap-2 text-sm mb-3">
                {allValid ? (
                  <CheckCircle className="w-4 h-4 text-primary" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-destructive" />
                )}
                Validation preview
              </h4>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Expense active</span>
                  <span className={validations.status ? 'text-primary' : 'text-destructive'}>
                    {validations.status ? 'Yes' : 'No'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Balance sufficient</span>
                  <span className={validations.balance ? 'text-primary' : 'text-destructive'}>
                    {validations.balance ? 'Yes' : 'No'}
                  </span>
                </div>
                {expense.dailyLimit != null && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Daily limit remaining</span>
                    <span className={validations.dailyLimit ? 'text-primary' : 'text-destructive'}>
                      ₦{(dailyRemainingNaira).toLocaleString()}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {!allValid && amountNaira > 0 ? (
            <div className="bg-destructive/5 border border-destructive/20 rounded-xl p-4">
              <h4 className="text-destructive mb-2">This action is blocked</h4>
              <p className="text-sm text-muted-foreground mb-4">
                {!validations.status
                  ? 'This action is blocked because the expense is paused.'
                  : !validations.balance
                  ? `This action is blocked because the expense balance is insufficient.`
                  : 'This action is blocked because it exceeds the daily limit.'}
              </p>
              <button
                onClick={() => setSelectedExpenseId('')}
                className="w-full py-2 bg-secondary text-secondary-foreground rounded-lg text-sm hover:bg-secondary/80 transition-colors"
              >
                Choose another expense
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowConfirmation(true)}
              disabled={
                !allValid ||
                !accountNumber ||
                !bankCode ||
                accountNumber.length !== 10 ||
                !accountName ||
                resolving ||
                (isTreeSpend && !selectedTreeMemberId)
              }
              className="w-full py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Continue
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
