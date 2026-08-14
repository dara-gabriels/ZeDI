import { useState, useEffect, useCallback } from 'react';
import { Plus, Calendar, Lock, TrendingUp, Link as LinkIcon, RefreshCw, Pause, Play, Wallet } from 'lucide-react';
import { CreateSavingsPlanSheet } from './CreateSavingsPlanSheet';
import { CreateBillSheet } from './CreateBillSheet';
import { apiListSavingsPlans, apiUpdateSavingsPlan, apiListActivity, type SavingsPlanData, type ActivityItem, ApiError } from '../../lib/api';
import { toast } from 'sonner';

type PlanTab = 'savings' | 'bills' | 'credit';

const fmtKobo = (kobo: string) =>
  '₦ ' + (Number(kobo) / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 });

export function Plans() {
  const [activeTab, setActiveTab] = useState<PlanTab>('savings');
  const [showCreateSavings, setShowCreateSavings] = useState(false);
  const [showCreateBill, setShowCreateBill] = useState(false);
  const [plans, setPlans] = useState<SavingsPlanData[]>([]);
  const [loading, setLoading] = useState(true);
  const [billActivity, setBillActivity] = useState<ActivityItem[]>([]);

  const loadPlans = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiListSavingsPlans();
      setPlans(data);
    } catch {
      // silently leave empty — user may not be logged in yet
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadPlans(); }, [loadPlans]);

  useEffect(() => {
    apiListActivity('BILL_PAYMENT').then((p) => setBillActivity(p.items)).catch(() => {});
  }, []);

  const handleTogglePause = async (plan: SavingsPlanData) => {
    const next = plan.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    try {
      const updated = await apiUpdateSavingsPlan(plan.id, { status: next });
      setPlans((prev) => prev.map((p) => (p.id === plan.id ? updated : p)));
      toast.success(`Plan ${next === 'PAUSED' ? 'paused' : 'resumed'}`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Update failed';
      toast.error(msg);
    }
  };

  const activePlans = plans.filter((p) => p.status !== 'CANCELLED' && p.status !== 'MATURED');
  const maturedPlans = plans.filter((p) => p.status === 'MATURED');

  return (
    <div
      className="min-h-screen bg-background relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1689005047173-b43ff68072ed?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}
    >
      <div className="absolute inset-0 bg-background/95 backdrop-blur-sm pointer-events-none"></div>
      <div className="relative z-10 min-h-screen">
        <div className="bg-card border-b border-border px-4 py-4">
          <div className="max-w-lg mx-auto">
            <h1>Plans</h1>
          </div>
        </div>

        <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
          <div className="flex gap-2 border-b border-border">
            {(['savings', 'bills', 'credit'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-3 text-sm transition-colors relative ${
                  activeTab === tab ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
                {activeTab === tab && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
                )}
              </button>
            ))}
          </div>

          {/* Savings Tab */}
          {activeTab === 'savings' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-muted-foreground">Your savings goals</p>
                <button
                  onClick={() => setShowCreateSavings(true)}
                  className="p-2 hover:bg-accent rounded-lg transition-colors"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>

              {loading && (
                <div className="text-center py-8 text-muted-foreground text-sm">Loading…</div>
              )}

              {!loading && activePlans.length === 0 && (
                <div className="bg-card border border-border rounded-2xl p-8 text-center">
                  <TrendingUp className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground">No savings plans yet. Create one to get started.</p>
                </div>
              )}

              {activePlans.map((plan) => (
                <div key={plan.id} className="bg-card border border-border rounded-2xl p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <h4>{plan.name}</h4>
                        {plan.status === 'PAUSED' && (
                          <span className="text-xs bg-yellow-500/15 text-yellow-500 px-2 py-0.5 rounded-full">Paused</span>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">Target {fmtKobo(plan.targetKobo)}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {fmtKobo(plan.contributionAmountKobo)} every {plan.contributionFreqDays} days
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-numeric text-primary">{plan.progressPct}%</p>
                    </div>
                  </div>

                  <div className="mb-4">
                    <div className="w-full bg-secondary rounded-full h-2 mb-2">
                      <div
                        className="bg-primary rounded-full h-2 transition-all"
                        style={{ width: `${plan.progressPct}%` }}
                      />
                    </div>
                    <p className="text-sm text-muted-foreground font-numeric">
                      {fmtKobo(plan.balanceKobo)} of {fmtKobo(plan.targetKobo)}
                    </p>
                  </div>

                  {plan.linkedExpenseName ? (
                    <div className="bg-secondary rounded-lg p-3 mb-3">
                      <div className="flex items-center gap-2 text-sm">
                        <LinkIcon className="w-4 h-4 text-primary" />
                        <span className="text-muted-foreground">
                          Linked to <span className="text-foreground font-medium">{plan.linkedExpenseName}</span>
                        </span>
                      </div>
                    </div>
                  ) : plan.payoutToWallet ? (
                    <div className="bg-secondary rounded-lg p-3 mb-3">
                      <div className="flex items-center gap-2 text-sm">
                        <Wallet className="w-4 h-4 text-primary" />
                        <span className="text-muted-foreground">
                          Matures to <span className="text-foreground font-medium">wallet</span> — you'll allocate it
                        </span>
                      </div>
                    </div>
                  ) : null}

                  <div className="bg-primary/5 border border-primary/20 rounded-xl p-3 mb-3">
                    <div className="flex items-center gap-2 text-sm mb-1">
                      <Calendar className="w-4 h-4 text-primary" />
                      <span className="text-muted-foreground">
                        Matures{' '}
                        {plan.linkedExpenseName ? 'into expense ' : plan.payoutToWallet ? 'to wallet ' : ''}
                        on{' '}
                        {new Date(plan.maturityDate).toLocaleDateString('en-NG', {
                          month: 'short', day: 'numeric', year: 'numeric',
                        })}
                      </span>
                    </div>
                    {plan.autoRenew && (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground mt-2">
                        <RefreshCw className="w-3 h-3 text-primary" />
                        <span>Auto-renews every {plan.contributionFreqDays} days</span>
                      </div>
                    )}
                  </div>

                  <div className="flex gap-3">
                    <button
                      onClick={() => setShowCreateSavings(true)}
                      className="flex-1 py-2 bg-primary text-primary-foreground rounded-lg text-sm hover:bg-primary/90 transition-colors"
                    >
                      Add money
                    </button>
                    <button
                      onClick={() => handleTogglePause(plan)}
                      className="py-2 px-3 bg-secondary text-secondary-foreground rounded-lg text-sm hover:bg-secondary/80 transition-colors flex items-center gap-2"
                    >
                      {plan.status === 'ACTIVE' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              ))}

              {maturedPlans.length > 0 && (
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide mb-2">Matured</p>
                  {maturedPlans.map((plan) => (
                    <div key={plan.id} className="bg-card border border-border rounded-xl p-4 opacity-60">
                      <div className="flex justify-between items-center">
                        <p className="text-sm font-medium">{plan.name}</p>
                        <span className="text-xs bg-green-500/15 text-green-500 px-2 py-0.5 rounded-full">Matured</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Transferred to{' '}
                        {plan.linkedExpenseName ?? (plan.payoutToWallet ? 'your wallet' : 'an auto-created expense')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Bills Tab — still uses mock data (Phase 4 recurring bills list) */}
          {activeTab === 'bills' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-muted-foreground">Recent bill payments</p>
                <button
                  onClick={() => setShowCreateBill(true)}
                  className="p-2 hover:bg-accent rounded-lg transition-colors"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>

              {billActivity.length === 0 ? (
                <div className="bg-card border border-border rounded-2xl p-6 text-center">
                  <p className="text-muted-foreground text-sm">No bill payments yet. Tap + to pay a bill.</p>
                </div>
              ) : (
                billActivity.map((item) => (
                  <div key={item.id} className="bg-card border border-border rounded-2xl p-6">
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="mb-1">{item.description}</h4>
                        <p className="text-sm text-muted-foreground">
                          {new Date(item.createdAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-numeric">₦ {(Number(item.amountKobo) / 100).toLocaleString()}</p>
                        <span className={`inline-block px-2 py-1 rounded-md text-xs mt-1 ${
                          item.status === 'SUCCESS' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'
                        }`}>
                          {item.status === 'SUCCESS' ? 'Paid' : item.status}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Credit Tab */}
          {activeTab === 'credit' && (
            <div className="space-y-4">
              <div className="bg-card border border-border rounded-2xl p-6 text-center">
                <div className="inline-flex p-4 bg-muted rounded-2xl mb-4">
                  <Lock className="w-8 h-8 text-muted-foreground" />
                </div>
                <h3 className="mb-2">Credit</h3>
                <p className="text-lg font-numeric text-muted-foreground mb-4">Available credit: Locked</p>
                <p className="text-sm text-muted-foreground">Eligibility based on discipline score</p>
              </div>
            </div>
          )}
        </div>

        {showCreateSavings && (
          <CreateSavingsPlanSheet
            onClose={() => setShowCreateSavings(false)}
            onCreated={(plan) => {
              setPlans((prev) => [plan, ...prev]);
              setShowCreateSavings(false);
            }}
          />
        )}

        {showCreateBill && <CreateBillSheet onClose={() => setShowCreateBill(false)} />}
      </div>
    </div>
  );
}
