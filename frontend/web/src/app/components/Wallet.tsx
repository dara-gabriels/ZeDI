import { useState, useEffect } from 'react';
import { ArrowLeft, Wallet as WalletIcon, Copy, ArrowDownRight, Zap, Network, Gift } from 'lucide-react';
import { Link } from 'react-router';
import { useWallet } from '../context/WalletContext';
import { AllocateMoneySheet } from './AllocateMoneySheet';
import { SpendSheet } from './SpendSheet';
import { TreeSheet } from './TreeSheet';
import { RewardsSheet } from './RewardsSheet';
import { toast } from 'sonner';
import { apiListActivity, type ActivityItem } from '../../lib/api';

export function Wallet() {
  const [showSpend, setShowSpend] = useState(false);
  const [showAllocate, setShowAllocate] = useState(false);
  const [showTree, setShowTree] = useState(false);
  const [showRewards, setShowRewards] = useState(false);
  const [fundingActivity, setFundingActivity] = useState<ActivityItem[]>([]);

  const { wallet } = useWallet();

  useEffect(() => {
    apiListActivity('FUNDING').then((p) => setFundingActivity(p.items)).catch(() => {});
  }, []);

  const handleCopyAccount = () => {
    navigator.clipboard.writeText(wallet.accountNumber);
    toast.success('Account number copied!');
  };

  return (
    <div
      className="min-h-screen bg-background relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1635776062127-d379bfcba9f8?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}
    >
      <div className="absolute inset-0 bg-background/95 backdrop-blur-sm pointer-events-none"></div>
      <div className="relative z-10 min-h-screen">
      {/* Header */}
      <div className="bg-card border-b border-border px-4 py-4">
        <div className="flex items-center justify-between max-w-lg mx-auto">
          <Link to="/" className="p-2 -ml-2 hover:bg-accent rounded-lg transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <h2>Wallet</h2>
          <div className="w-9" />
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
        {/* Balance Card */}
        <div className="bg-brand-gradient text-primary-foreground rounded-2xl p-6 shadow-lg">
          {/* Account Number with Copy */}
          <div className="flex items-center gap-2 mb-4">
            <p className="text-sm opacity-90 font-numeric">{wallet.accountNumber}</p>
            <button
              onClick={handleCopyAccount}
              className="p-1 hover:bg-white/10 rounded transition-colors"
            >
              <Copy className="w-4 h-4" />
            </button>
            <span className="text-xs opacity-75 ml-auto">{wallet.bankName}</span>
          </div>

          <div className="flex items-center gap-2 mb-6">
            <WalletIcon className="w-5 h-5" />
            <span className="text-sm opacity-90">Total balance</span>
          </div>
          <p className="text-4xl font-numeric mb-6">₦ {wallet.totalBalance.toLocaleString()}</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm opacity-75 mb-1">Unallocated</p>
              <p className="text-xl font-numeric">₦ {wallet.unallocated.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-sm opacity-75 mb-1">Allocated</p>
              <p className="text-xl font-numeric">₦ {wallet.allocated.toLocaleString()}</p>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="mb-4">Quick actions</h3>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setShowSpend(true)}
              className="flex flex-col items-center gap-2 p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
            >
              <div className="p-3 bg-primary/10 rounded-lg">
                <Zap className="w-5 h-5 text-primary" />
              </div>
              <span className="text-sm font-medium">Spend</span>
            </button>

            <button
              onClick={() => setShowAllocate(true)}
              className="flex flex-col items-center gap-2 p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
            >
              <div className="p-3 bg-primary/10 rounded-lg">
                <ArrowDownRight className="w-5 h-5 text-primary" />
              </div>
              <span className="text-sm font-medium">Allocate</span>
            </button>

            <button
              onClick={() => setShowTree(true)}
              className="flex flex-col items-center gap-2 p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
            >
              <div className="p-3 bg-primary/10 rounded-lg">
                <Network className="w-5 h-5 text-primary" />
              </div>
              <span className="text-sm font-medium">Tree</span>
            </button>

            <button
              onClick={() => setShowRewards(true)}
              className="flex flex-col items-center gap-2 p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
            >
              <div className="p-3 bg-primary/10 rounded-lg">
                <Gift className="w-5 h-5 text-primary" />
              </div>
              <span className="text-sm font-medium">Rewards</span>
            </button>
          </div>
        </div>

        {/* Funding Info */}
        <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4">
          <h4 className="mb-2">Fund your wallet</h4>
          <p className="text-sm text-muted-foreground mb-3">
            Transfer money from any bank to your ZeDI wallet using the account number above.
          </p>
          <button
            onClick={handleCopyAccount}
            className="w-full py-2 bg-primary text-primary-foreground rounded-xl text-sm hover:bg-primary/90 transition-colors"
          >
            Copy account number
          </button>
        </div>

        {/* History */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3>History</h3>
            <Link to="/activity" className="text-sm text-primary hover:underline">
              View all
            </Link>
          </div>
          <div className="space-y-3">
            {fundingActivity.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-2">No funding history yet</p>
            ) : (
              fundingActivity.slice(0, 5).map((item) => {
                const date = new Date(item.createdAt);
                const isToday = date.toDateString() === new Date().toDateString();
                const timeLabel = isToday
                  ? date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
                  : date.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });

                return (
                  <div key={item.id} className="flex items-center justify-between p-3 bg-secondary rounded-xl">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-primary/10 rounded-lg">
                        <ArrowDownRight className="w-4 h-4 text-primary" />
                      </div>
                      <div>
                        <p className="text-sm">{item.description}</p>
                        <p className="text-xs text-muted-foreground">{timeLabel}</p>
                      </div>
                    </div>
                    <span className="font-numeric text-primary">
                      + ₦ {(Number(item.amountKobo) / 100).toLocaleString()}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Allocation Suggestion */}
        <div className="rounded-2xl p-6 border border-border/20" style={{ backgroundColor: 'var(--soft-lilac)' }}>
          <h4 className="mb-2">Allocation suggestions</h4>
          <p className="text-sm text-muted-foreground mb-4">
            Bills are underfunded by ₦ 8,000
          </p>
          <button
            onClick={() => setShowAllocate(true)}
            className="w-full py-2 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors"
          >
            Allocate now
          </button>
        </div>

        {/* Info */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <h4 className="mb-2">Important</h4>
          <p className="text-sm text-muted-foreground">
            Your wallet is the source of all funds, but you cannot spend directly from it. Money
            must first be allocated to an expense category before it can be used.
          </p>
        </div>
      </div>

      {showSpend && <SpendSheet onClose={() => setShowSpend(false)} />}
      {showAllocate && <AllocateMoneySheet onClose={() => setShowAllocate(false)} />}
      {showTree && <TreeSheet onClose={() => setShowTree(false)} />}
      {showRewards && <RewardsSheet onClose={() => setShowRewards(false)} />}
      </div>
    </div>
  );
}