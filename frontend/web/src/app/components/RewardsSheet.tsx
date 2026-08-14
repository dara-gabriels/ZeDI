import { useState, useEffect } from 'react';
import { X, Gift, TrendingUp, Star, Check, Copy, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { RewardsStats, CashbackEventData } from '../../lib/api';
import { apiGetRewardsStats, apiRedeemCashback, apiGetReferralCode, apiApplyReferralCode } from '../../lib/api';

interface RewardsSheetProps {
  onClose: () => void;
}

function formatKobo(kobo: string): string {
  const naira = Number(BigInt(kobo)) / 100;
  return naira.toLocaleString('en-NG', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function RewardsSheet({ onClose }: RewardsSheetProps) {
  const [stats, setStats] = useState<RewardsStats | null>(null);
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [applyCodeInput, setApplyCodeInput] = useState('');
  const [isApplyingCode, setIsApplyingCode] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setIsLoading(true);
    try {
      const [statsData, codeData] = await Promise.all([
        apiGetRewardsStats(),
        apiGetReferralCode().catch(() => null),
      ]);
      setStats(statsData);
      if (codeData) {
        setReferralCode(codeData.code);
      }
    } catch (err) {
      toast.error('Failed to load rewards data');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleRedeem() {
    if (!stats || BigInt(stats.unredeemedKobo) <= 0) {
      toast.error('No cashback to redeem');
      return;
    }

    setIsRedeeming(true);
    try {
      const result = await apiRedeemCashback();
      toast.success(`₦${formatKobo(result.redeemedKobo)} redeemed successfully! Credited to your wallet.`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to redeem cashback');
    } finally {
      setIsRedeeming(false);
    }
  }

  async function handleApplyCode() {
    if (!applyCodeInput.trim()) {
      toast.error('Please enter a referral code');
      return;
    }

    setIsApplyingCode(true);
    try {
      await apiApplyReferralCode(applyCodeInput.trim().toUpperCase());
      toast.success('Referral code applied successfully!');
      setApplyCodeInput('');
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to apply referral code');
    } finally {
      setIsApplyingCode(false);
    }
  }

  async function handleCopyCode() {
    if (referralCode) {
      await navigator.clipboard.writeText(referralCode);
      toast.success('Referral code copied to clipboard');
    }
  }

  const getTypeIcon = (type: CashbackEventData['type']) => {
    switch (type) {
      case 'REFERRAL_COMMISSION':
        return <TrendingUp className="w-5 h-5" />;
      case 'BILL_CASHBACK':
        return <Gift className="w-5 h-5" />;
      default:
        return <Star className="w-5 h-5" />;
    }
  };

  const getTypeColor = (type: CashbackEventData['type']) => {
    switch (type) {
      case 'REFERRAL_COMMISSION':
        return 'bg-primary/10 text-primary';
      case 'BILL_CASHBACK':
        return 'bg-green-500/10 text-green-600';
      default:
        return 'bg-yellow-500/10 text-yellow-600';
    }
  };

  const getTypeLabel = (type: CashbackEventData['type']) => {
    switch (type) {
      case 'REFERRAL_COMMISSION':
        return 'Referral';
      case 'BILL_CASHBACK':
        return 'Cashback';
      default:
        return 'Bonus';
    }
  };

  const unredeemedEvents = stats?.cashbackEvents.filter((e: CashbackEventData) => !e.redeemed) ?? [];
  const hasReferral = stats?.code !== null;

  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-50" onClick={onClose} />
      <div className="fixed inset-x-0 bottom-0 z-50 bg-card rounded-t-3xl max-h-[90vh] overflow-hidden animate-in slide-in-from-bottom duration-300">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h3>Rewards & Cashback</h3>
          <button onClick={onClose} className="p-2 hover:bg-accent rounded-lg transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto max-h-[80vh] pb-6">
          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : (
            <div className="p-4 space-y-6">
              {/* Summary Card */}
              <div className="bg-brand-gradient text-primary-foreground rounded-2xl p-6">
                <div className="flex items-center gap-2 mb-4">
                  <Gift className="w-5 h-5" />
                  <span className="text-sm opacity-90">Unredeemed Cashback</span>
                </div>
                <p className="text-4xl font-numeric mb-4">
                  ₦ {formatKobo(stats?.unredeemedKobo ?? '0')}
                </p>
                <div className="flex items-center justify-between text-sm opacity-90">
                  <span>{unredeemedEvents.length} events</span>
                  <span>Total earned: ₦ {formatKobo(stats?.totalEarnedKobo ?? '0')}</span>
                </div>
              </div>

              {/* Referral Code Section */}
              <div className="bg-secondary rounded-2xl p-4 space-y-4">
                <h4 className="font-medium">Your Referral Code</h4>
                {referralCode ? (
                  <div className="flex items-center gap-3">
                    <div className="flex-1 bg-card rounded-lg px-4 py-3 font-mono text-lg tracking-wider">
                      {referralCode}
                    </div>
                    <button
                      onClick={handleCopyCode}
                      className="p-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
                      title="Copy referral code"
                    >
                      <Copy className="w-5 h-5" />
                    </button>
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">Generating your unique referral code...</p>
                )}
                <p className="text-sm text-muted-foreground">
                  {stats?.usageCount ? `${stats.usageCount} friend${stats.usageCount > 1 ? 's' : ''} joined` : 'No referrals yet'}. 
                  Earn 0.5% commission on their transactions for 365 days.
                </p>

                {/* Apply Code Input (if no referral applied) */}
                {!hasReferral && (
                  <div className="pt-2 border-t border-border">
                    <p className="text-sm mb-2">Have a referral code?</p>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={applyCodeInput}
                        onChange={(e) => setApplyCodeInput(e.target.value)}
                        placeholder="Enter code"
                        className="flex-1 px-3 py-2 bg-card rounded-lg border border-border focus:outline-none focus:ring-2 focus:ring-primary/50 uppercase"
                        maxLength={8}
                        disabled={isApplyingCode}
                      />
                      <button
                        onClick={handleApplyCode}
                        disabled={isApplyingCode || !applyCodeInput.trim()}
                        className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
                      >
                        {isApplyingCode ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Apply'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Cashback History */}
              <div className="space-y-3">
                <h4 className="text-sm text-muted-foreground">Cashback History</h4>
                {stats?.cashbackEvents.length === 0 ? (
                  <div className="text-center py-8">
                    <div className="w-16 h-16 bg-secondary rounded-full flex items-center justify-center mx-auto mb-3">
                      <Gift className="w-8 h-8 text-muted-foreground" />
                    </div>
                    <p className="text-muted-foreground">No cashback yet</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Make bill payments to earn 5% cashback (up to ₦500/month)
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {stats?.cashbackEvents.map((event: CashbackEventData) => (
                      <div
                        key={event.id}
                        className={`w-full p-4 rounded-xl border transition-all ${
                          event.redeemed
                            ? 'bg-secondary/50 border-transparent opacity-60'
                            : 'bg-secondary border-transparent'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className={`p-2 rounded-lg ${getTypeColor(event.type)}`}>
                            {getTypeIcon(event.type)}
                          </div>
                          <div className="flex-1 text-left">
                            <div className="flex items-start justify-between mb-1">
                              <p className="font-medium">{getTypeLabel(event.type)}</p>
                              {event.redeemed && (
                                <span className="text-xs bg-green-500/20 text-green-600 px-2 py-1 rounded-full">
                                  Redeemed
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground mb-2">
                              {formatDate(event.createdAt)}
                            </p>
                            <div className="flex items-center justify-between">
                              <span className="text-lg font-numeric text-primary">
                                ₦ {formatKobo(event.amountKobo)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Redeem Button */}
              {unredeemedEvents.length > 0 && (
                <div className="bg-secondary rounded-2xl p-4">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-muted-foreground">Available to redeem</span>
                    <span className="text-xl font-numeric text-primary">
                      ₦ {formatKobo(stats?.unredeemedKobo ?? '0')}
                    </span>
                  </div>
                  <button
                    onClick={handleRedeem}
                    disabled={isRedeeming || BigInt(stats?.unredeemedKobo ?? '0') <= 0}
                    className="w-full py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {isRedeeming ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Redeeming...
                      </>
                    ) : (
                      'Redeem All Cashback'
                    )}
                  </button>
                </div>
              )}

              {/* How to Earn */}
              <div className="bg-card border border-border rounded-2xl p-6">
                <h4 className="mb-4">How to earn rewards</h4>
                <div className="space-y-3 text-sm">
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-primary/10 rounded-lg text-primary">
                      <TrendingUp className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-medium">Referrals</p>
                      <p className="text-muted-foreground">
                        Earn 0.5% of referred users&apos; transaction volume for 365 days
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-green-500/10 rounded-lg text-green-600">
                      <Gift className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-medium">Cashback</p>
                      <p className="text-muted-foreground">
                        Get 5% back on bill payments, capped at ₦500/month
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
