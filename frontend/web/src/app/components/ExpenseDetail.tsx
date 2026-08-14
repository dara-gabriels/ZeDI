import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router';
import { ArrowLeft, MoreVertical, Pause, Play, Utensils, Car, Home, Film, ShoppingBag, HeartPulse, TrendingUp, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { useWallet } from '../context/WalletContext';
import { AllocateMoneySheet } from './AllocateMoneySheet';
import { SpendSheet } from './SpendSheet';
import { apiListActivity, type ActivityItem } from '../../lib/api';

const iconMap: Record<string, any> = {
  utensils: Utensils,
  car: Car,
  home: Home,
  film: Film,
  'shopping-bag': ShoppingBag,
  'heart-pulse': HeartPulse,
};

export function ExpenseDetail() {
  const { id } = useParams<{ id: string }>();
  const [showAllocate, setShowAllocate] = useState(false);
  const [showSpend, setShowSpend] = useState(false);
  const [activity, setActivity] = useState<ActivityItem[]>([]);

  const { expenses } = useWallet();
  const expense = expenses.find((e) => e.id === id);

  useEffect(() => {
    if (!id) return;
    apiListActivity().then((p) => {
      setActivity(p.items.filter((item) => item.expenseId === id));
    }).catch(() => {});
  }, [id]);

  if (!expense) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h3 className="mb-2">Expense not found</h3>
          <Link to="/expenses" className="text-primary hover:underline">
            Go back to expenses
          </Link>
        </div>
      </div>
    );
  }

  const Icon = iconMap[expense.icon] || Utensils;
  
  const dailyRemaining = expense.dailyLimit
    ? expense.dailyLimit - expense.spentToday
    : null;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-card border-b border-border px-4 py-4">
        <div className="flex items-center justify-between max-w-lg mx-auto">
          <Link to="/expenses" className="p-2 -ml-2 hover:bg-accent rounded-lg transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <h2>{expense.name}</h2>
          <button className="p-2 hover:bg-accent rounded-lg transition-colors">
            <MoreVertical className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
        {/* Status Card */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <div className="flex items-center justify-center mb-6">
            <div className="p-4 bg-primary/10 rounded-2xl">
              <Icon className="w-8 h-8 text-primary" />
            </div>
          </div>

          <div className="text-center mb-6">
            <span
              className={`inline-block px-3 py-1 rounded-lg text-sm ${
                expense.status === 'active'
                  ? 'bg-primary/10 text-primary'
                  : expense.status === 'paused'
                  ? 'text-primary'
                  : 'bg-muted text-muted-foreground'
              }`}
              style={expense.status === 'paused' ? { backgroundColor: 'var(--soft-lilac)' } : undefined}
            >
              {expense.status.charAt(0).toUpperCase() + expense.status.slice(1)}
            </span>
          </div>

          <div className="space-y-3 mb-6">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Balance</span>
              <span className="font-numeric text-xl">₦ {expense.balance.toLocaleString()}</span>
            </div>
            {expense.dailyLimit && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Daily limit</span>
                <span className="font-numeric">₦ {expense.dailyLimit.toLocaleString()}</span>
              </div>
            )}
            {expense.totalLimit && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total limit</span>
                <span className="font-numeric">₦ {expense.totalLimit.toLocaleString()}</span>
              </div>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <h4 className="mb-4">Actions</h4>
          <div className="flex gap-3">
            <button
              onClick={() => setShowSpend(true)}
              className="flex-1 py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors"
            >
              Spend
            </button>
            <button
              onClick={() => setShowAllocate(true)}
              className="flex-1 py-3 bg-secondary text-secondary-foreground rounded-xl hover:bg-secondary/80 transition-colors"
            >
              Allocate
            </button>
            <button className="px-4 py-3 bg-secondary text-secondary-foreground rounded-xl hover:bg-secondary/80 transition-colors">
              {expense.status === 'active' ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* This Week */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <h4 className="mb-4">This week</h4>
          <div className="space-y-3">
            {dailyRemaining !== null && (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Spent today</span>
                <span className="font-numeric">
                  ₦ {expense.spentToday.toLocaleString()} / ₦ {expense.dailyLimit?.toLocaleString()}
                </span>
              </div>
            )}
            {dailyRemaining !== null && (
              <div className="w-full bg-secondary rounded-full h-2">
                <div
                  className="bg-primary rounded-full h-2 transition-all"
                  style={{
                    width: `${Math.min(
                      (expense.spentToday / (expense.dailyLimit || 1)) * 100,
                      100
                    )}%`,
                  }}
                />
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Spent this month</span>
              <span className="font-numeric">₦ {expense.spentThisMonth.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Transactions */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <h4 className="mb-4">Transactions</h4>
          <div className="space-y-3">
            {activity.length === 0 ? (
              <p className="text-center text-muted-foreground py-4">No transactions yet</p>
            ) : (
              activity.map((item) => {
                const isCredit = item.type === 'ALLOCATION';
                const amount = Number(item.amountKobo) / 100;
                return (
                  <div key={item.id} className="flex items-center justify-between p-3 bg-secondary rounded-xl">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${isCredit ? 'bg-primary/10' : 'bg-destructive/10'}`}>
                        {isCredit ? (
                          <ArrowDownRight className="w-4 h-4 text-primary" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4 text-destructive" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm">{item.description}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(item.createdAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                    </div>
                    <span className={`font-numeric ${isCredit ? 'text-primary' : 'text-destructive'}`}>
                      {isCredit ? '+' : '-'}₦ {amount.toLocaleString()}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {showAllocate && <AllocateMoneySheet onClose={() => setShowAllocate(false)} />}
      {showSpend && <SpendSheet expenseId={id!} onClose={() => setShowSpend(false)} />}
    </div>
  );
}