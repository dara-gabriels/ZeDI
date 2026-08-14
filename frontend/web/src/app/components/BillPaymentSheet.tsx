import { useState, useEffect, useRef } from 'react';
import { X, ChevronRight, Check, Loader2 } from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { toast } from 'sonner';
import { useWallet } from '../context/WalletContext';
import {
  apiValidateBillCustomer,
  apiPayBill,
  ApiError,
} from '../../lib/api';
import {
  BILL_SERVICES,
  NETWORKS,
  detectNetwork,
  type BillServiceDef,
  type BillBiller,
  type Network,
} from '../../lib/bill-services';
import { SpendService } from '../../lib/spendKey';

interface BillPaymentSheetProps {
  onClose: () => void;
}

type Step = 'select-service' | 'select-biller' | 'enter-details' | 'pin';

function getIcon(iconName: string) {
  const Icon = (LucideIcons as Record<string, React.ComponentType<{ className?: string }>>)[iconName] ?? LucideIcons.Receipt;
  return <Icon className="w-5 h-5" />;
}

export function BillPaymentSheet({ onClose }: BillPaymentSheetProps) {
  const { expenses, refresh } = useWallet();

  const [step, setStep] = useState<Step>('select-service');
  const [service, setService] = useState<BillServiceDef | null>(null);
  const [biller, setBiller] = useState<BillBiller | null>(null);
  const [customerId, setCustomerId] = useState('');
  const [network, setNetwork] = useState<Network | null>(null);
  const [selectedPlanCode, setSelectedPlanCode] = useState('');
  const [customAmountNaira, setCustomAmountNaira] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [validating, setValidating] = useState(false);
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const validateDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Bills & Utilities expense — hard-coded per §2.4
  const billsExpense = expenses.find((e) => e.name === 'Bills & Utilities');

  // Auto-detect network for airtime/data
  useEffect(() => {
    if (service?.hasNetworkPicker && customerId.length >= 4) {
      const detected = detectNetwork(customerId);
      if (detected) setNetwork(detected);
    }
  }, [customerId, service]);

  // Auto-validate customer for services that require it (§2.10 equivalent)
  useEffect(() => {
    if (validateDebounceRef.current) clearTimeout(validateDebounceRef.current);

    const needsValidation =
      service?.requiresCustomerValidation &&
      !service.hasNetworkPicker &&
      customerId.length >= 5 &&
      (biller ?? service);

    if (!needsValidation) {
      setCustomerName('');
      return;
    }

    validateDebounceRef.current = setTimeout(async () => {
      setValidating(true);
      setCustomerName('');
      try {
        const billerCode = biller?.code ?? service!.id;
        const result = await apiValidateBillCustomer(service!.category, billerCode, customerId);
        setCustomerName(result.customerName);
      } catch (err) {
        const msg = err instanceof ApiError ? err.message : 'Could not verify customer ID';
        toast.error(msg);
      } finally {
        setValidating(false);
      }
    }, 600);

    return () => { if (validateDebounceRef.current) clearTimeout(validateDebounceRef.current); };
  }, [customerId, biller, service]);

  const resolvedAmountKobo = (() => {
    if (!service) return 0;
    if (selectedPlanCode) {
      const plan = service.plans?.find((p) => p.code === selectedPlanCode);
      return plan?.amountKobo ?? 0;
    }
    return Math.round((parseFloat(customAmountNaira) || 0) * 100);
  })();

  const canProceed = (() => {
    if (!service || !customerId) return false;
    if (service.hasNetworkPicker && !network) return false;
    if (service.requiresCustomerValidation && !customerName) return false;
    if (service.billers && !biller) return false;
    if (!selectedPlanCode && !customAmountNaira) return false;
    if (resolvedAmountKobo <= 0) return false;
    if (billsExpense && resolvedAmountKobo / 100 > billsExpense.balance) return false;
    return true;
  })();

  const handlePayment = async () => {
    if (pin.length !== 6) {
      toast.error('Please enter your 6-digit PIN');
      return;
    }
    if (!service || !billsExpense) return;

    setSubmitting(true);
    try {
      const billerCode = biller?.code ?? service.id;
      const description = service.name; // §2.4: service name = description
      const idempotencyKey = SpendService.buildKey(service.id, customerId, String(resolvedAmountKobo));

      await apiPayBill({
        category: service.category,
        billerCode,
        customerId,
        customerName: customerName || customerId,
        amountKobo: String(resolvedAmountKobo),
        planCode: selectedPlanCode || undefined,
        description,
        pin,
        idempotencyKey,
      });

      await refresh();
      toast.success(`${description} payment successful!`);
      onClose();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Payment failed. Please try again.';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  // ── Step: select service ───────────────────────────────────────────────────
  if (step === 'select-service') {
    return (
      <>
        <div className="fixed inset-0 bg-black/50 z-50" onClick={onClose} />
        <div className="fixed inset-x-0 bottom-0 z-50 bg-card rounded-t-3xl max-h-[90vh] overflow-hidden animate-in slide-in-from-bottom duration-300">
          <div className="flex items-center justify-between p-4 border-b border-border">
            <h3>Pay Bills</h3>
            <button onClick={onClose} className="p-2 hover:bg-accent rounded-lg transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="overflow-y-auto max-h-[80vh] pb-6 p-4 space-y-2">
            <p className="text-sm text-muted-foreground mb-4">
              Payment settles automatically from your Bills & Utilities expense
              {billsExpense ? ` (₦${billsExpense.balance.toLocaleString()} available)` : ''}.
            </p>
            {BILL_SERVICES.map((svc) => (
              <button
                key={svc.id}
                onClick={() => {
                  setService(svc);
                  setBiller(null);
                  setCustomerId('');
                  setNetwork(null);
                  setSelectedPlanCode('');
                  setCustomAmountNaira('');
                  setCustomerName('');
                  setStep(svc.billers ? 'select-biller' : 'enter-details');
                }}
                className="w-full flex items-center justify-between p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary/10 rounded-lg text-primary">{getIcon(svc.icon)}</div>
                  <div className="text-left">
                    <p className="font-medium">{svc.name}</p>
                    <p className="text-sm text-muted-foreground capitalize">{svc.category}</p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-muted-foreground" />
              </button>
            ))}
          </div>
        </div>
      </>
    );
  }

  // ── Step: select biller (electricity DisCo — §2.12: biller first) ────────
  if (step === 'select-biller' && service?.billers) {
    return (
      <>
        <div className="fixed inset-0 bg-black/50 z-50" onClick={onClose} />
        <div className="fixed inset-x-0 bottom-0 z-50 bg-card rounded-t-3xl max-h-[90vh] overflow-hidden animate-in slide-in-from-bottom duration-300">
          <div className="flex items-center justify-between p-4 border-b border-border">
            <div>
              <button onClick={() => setStep('select-service')} className="text-sm text-primary hover:underline mb-1 block">
                ← Back
              </button>
              <h3>Select provider</h3>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-accent rounded-lg transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="overflow-y-auto max-h-[80vh] pb-6 p-4 space-y-2">
            {service.billers.map((b) => (
              <button
                key={b.code}
                onClick={() => { setBiller(b); setStep('enter-details'); }}
                className="w-full flex items-center justify-between p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors text-left"
              >
                <div>
                  <p className="font-medium">{b.name}</p>
                  {b.type && <p className="text-sm text-muted-foreground capitalize">{b.type}</p>}
                </div>
                <ChevronRight className="w-5 h-5 text-muted-foreground" />
              </button>
            ))}
          </div>
        </div>
      </>
    );
  }

  if (!service) return null;

  // ── Step: enter details ────────────────────────────────────────────────────
  if (step === 'enter-details') {
    return (
      <>
        <div className="fixed inset-0 bg-black/50 z-50" onClick={onClose} />
        <div className="fixed inset-x-0 bottom-0 z-50 bg-card rounded-t-3xl max-h-[90vh] overflow-hidden animate-in slide-in-from-bottom duration-300">
          <div className="flex items-center justify-between p-4 border-b border-border">
            <div>
              <button
                onClick={() => setStep(service.billers ? 'select-biller' : 'select-service')}
                className="text-sm text-primary hover:underline mb-1 block"
              >
                ← Back
              </button>
              <h3>{service.name}{biller ? ` — ${biller.name}` : ''}</h3>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-accent rounded-lg transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="overflow-y-auto max-h-[80vh] pb-6 p-4 space-y-5">
            {/* Customer ID input */}
            <div>
              <label className="block text-sm text-muted-foreground mb-2">{service.idLabel}</label>
              <input
                type={service.inputMode === 'email' ? 'email' : 'text'}
                inputMode={service.inputMode === 'email' ? 'email' : (service.inputMode ?? 'text')}
                maxLength={service.maxLength}
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                placeholder={`Enter your ${service.idLabel.toLowerCase()}`}
                className="w-full px-4 py-3 bg-secondary border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            {/* Network picker for airtime/data — auto-detect + manual fallback §2.11 */}
            {service.hasNetworkPicker && (
              <div>
                <label className="block text-sm text-muted-foreground mb-2">
                  Network
                  {network && customerId.length >= 4 && detectNetwork(customerId) === network && (
                    <span className="text-primary ml-2 text-xs">✓ Auto-detected</span>
                  )}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {NETWORKS.map((n) => (
                    <button
                      key={n}
                      onClick={() => setNetwork(n)}
                      className={`p-3 rounded-xl border-2 transition-colors flex items-center justify-between ${
                        network === n ? 'bg-primary/5 border-primary' : 'bg-secondary border-transparent hover:border-border'
                      }`}
                    >
                      <span className="font-medium">{n}</span>
                      {network === n && <Check className="w-4 h-4 text-primary" />}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Customer name resolved — §2.10 equivalent */}
            {validating && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                Verifying customer ID…
              </div>
            )}
            {customerName && !validating && (
              <div className="bg-primary/5 border border-primary/20 rounded-xl p-3">
                <p className="text-sm text-muted-foreground">Customer Name</p>
                <p className="font-medium">{customerName}</p>
              </div>
            )}

            {/* Plan picker */}
            {service.plans && (
              <div>
                <label className="block text-sm text-muted-foreground mb-2">Select Plan</label>
                <div className="space-y-2">
                  {service.plans.map((plan) => (
                    <button
                      key={plan.code}
                      onClick={() => { setSelectedPlanCode(plan.code); setCustomAmountNaira(''); }}
                      className={`w-full flex items-center justify-between p-4 rounded-xl border-2 transition-colors ${
                        selectedPlanCode === plan.code ? 'bg-primary/5 border-primary' : 'bg-secondary border-transparent hover:border-border'
                      }`}
                    >
                      <span>{plan.name}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-numeric">₦{(plan.amountKobo / 100).toLocaleString()}</span>
                        {selectedPlanCode === plan.code && <Check className="w-4 h-4 text-primary" />}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Custom amount for services without fixed plans (airtime, electricity tokens) */}
            {!service.plans && (
              <div>
                <label className="block text-sm text-muted-foreground mb-2">Amount</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">₦</span>
                  <input
                    type="number"
                    value={customAmountNaira}
                    onChange={(e) => { setCustomAmountNaira(e.target.value); setSelectedPlanCode(''); }}
                    placeholder="0"
                    className="w-full pl-8 pr-4 py-3 bg-secondary border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-ring font-numeric"
                  />
                </div>
              </div>
            )}

            {/* Bills & Utilities balance status */}
            {billsExpense && resolvedAmountKobo > 0 && (
              <div className={`rounded-xl p-4 ${
                resolvedAmountKobo / 100 <= billsExpense.balance
                  ? 'bg-primary/5 border border-primary/20'
                  : 'bg-destructive/5 border border-destructive/20'
              }`}>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Bills & Utilities balance</span>
                  <span className="font-numeric">₦{billsExpense.balance.toLocaleString()}</span>
                </div>
                {resolvedAmountKobo / 100 > billsExpense.balance && (
                  <p className="text-xs text-destructive mt-2">
                    This action is blocked because the Bills & Utilities balance is insufficient.
                  </p>
                )}
              </div>
            )}

            <button
              onClick={() => setStep('pin')}
              disabled={!canProceed || validating}
              className="w-full py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Continue to PIN
            </button>
          </div>
        </div>
      </>
    );
  }

  // ── Step: PIN entry ────────────────────────────────────────────────────────
  const planName = service.plans?.find((p) => p.code === selectedPlanCode)?.name;
  const displayAmount = (resolvedAmountKobo / 100).toLocaleString();

  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-50" />
      <div className="fixed inset-x-0 bottom-0 z-50 bg-card rounded-t-3xl max-h-[90vh] overflow-hidden animate-in slide-in-from-bottom duration-300">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div>
            <button onClick={() => setStep('enter-details')} className="text-sm text-primary hover:underline mb-1 block">
              ← Back
            </button>
            <h3>Confirm payment</h3>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-accent rounded-lg transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto max-h-[80vh] pb-6 p-4 space-y-5">
          {/* Summary */}
          <div className="bg-secondary rounded-2xl p-5 space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Service</span>
              <span className="font-medium">{service.name}</span>
            </div>
            {biller && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Provider</span>
                <span className="font-medium text-right max-w-[60%]">{biller.name}</span>
              </div>
            )}
            {network && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Network</span>
                <span className="font-medium">{network}</span>
              </div>
            )}
            {customerName && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Customer</span>
                <span className="font-medium text-right max-w-[60%]">{customerName}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">{service.idLabel}</span>
              <span className="font-medium">{customerId}</span>
            </div>
            {planName && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Plan</span>
                <span className="font-medium">{planName}</span>
              </div>
            )}
            <div className="flex justify-between pt-3 border-t border-border">
              <span className="text-muted-foreground">Amount</span>
              <span className="text-xl font-numeric text-primary">₦{displayAmount}</span>
            </div>
            {(service.category === 'airtime' || service.category === 'data') && (
              <div className="bg-primary/10 rounded-lg p-2 text-center">
                <p className="text-xs text-primary">+ 5% cashback on this transaction</p>
              </div>
            )}
          </div>

          {/* PIN */}
          <div className="text-center">
            <p className="text-sm text-muted-foreground mb-4">Enter your 6-digit PIN to authorise payment</p>
            <div className="flex justify-center gap-2 mb-4">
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

          <button
            onClick={handlePayment}
            disabled={pin.length !== 6 || submitting}
            className="w-full py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Pay ₦{displayAmount}
          </button>
        </div>
      </div>
    </>
  );
}
