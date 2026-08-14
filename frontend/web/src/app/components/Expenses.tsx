import { useState } from 'react';
import { Plus, Search, Utensils, Car, Home, Film, ShoppingBag, HeartPulse, Receipt, AlertTriangle, CheckCircle, Users } from 'lucide-react';
import { Link } from 'react-router';
import { useWallet } from '../context/WalletContext';
import { CreateExpenseSheet } from './CreateExpenseSheet';

const iconMap: Record<string, any> = {
  users: Users,
  utensils: Utensils,
  car: Car,
  home: Home,
  film: Film,
  'shopping-bag': ShoppingBag,
  'heart-pulse': HeartPulse,
  receipt: Receipt,
};

export function Expenses() {
  const [showCreateExpense, setShowCreateExpense] = useState(false);
  const [filter, setFilter] = useState<'all' | 'active' | 'paused' | 'expired'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const { expenses } = useWallet();

  const filteredExpenses = expenses.filter((expense) => {
    const matchesFilter = filter === 'all' || expense.status === filter;
    const matchesSearch = expense.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  const getHealthColor = (health: string) => {
    switch (health) {
      case 'critical':
        return {
          bg: 'bg-red-50',
          border: 'border-red-300',
          icon: 'text-red-600',
          badge: 'bg-red-100 text-red-700',
        };
      case 'warning':
        return {
          bg: 'bg-yellow-50',
          border: 'border-yellow-300',
          icon: 'text-yellow-600',
          badge: 'bg-yellow-100 text-yellow-700',
        };
      default:
        return {
          bg: 'bg-card',
          border: 'border-border',
          icon: 'text-primary',
          badge: 'bg-primary/10 text-primary',
        };
    }
  };

  return (
    <div
      className="min-h-screen bg-background relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1614850523425-eec693b15af5?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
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
          <h1>Expenses</h1>
          <button
            onClick={() => setShowCreateExpense(true)}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span className="text-sm">Create</span>
          </button>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-4">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search expense"
            className="w-full pl-12 pr-4 py-3 bg-card border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        {/* Filter */}
        <div className="flex gap-2 overflow-x-auto pb-2">
          {(['all', 'active', 'paused', 'expired'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2 rounded-lg text-sm whitespace-nowrap transition-colors ${
                filter === f
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
              }`}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>

        {/* Expenses List */}
        <div className="space-y-3">
          {filteredExpenses.map((expense) => {
            const Icon = iconMap[expense.icon] || Utensils;
            const dailyRemaining = expense.dailyLimit ?? null;
            const health = expense.healthStatus;
            const healthColors = getHealthColor(health);
            const suggestedDaily = expense.suggestedDailySpend ?? 0;
            const percentSpent = expense.totalLimit
              ? (expense.spentThisMonth / expense.totalLimit) * 100
              : 0;

            return (
              <Link
                key={expense.id}
                to={`/expenses/${expense.id}`}
                className={`block ${healthColors.bg} border-2 ${healthColors.border} rounded-xl p-4 hover:shadow-md transition-all`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className={`p-3 ${health === 'critical' ? 'bg-red-100' : health === 'warning' ? 'bg-yellow-100' : 'bg-primary/10'} rounded-xl`}>
                      <Icon className={`w-5 h-5 ${healthColors.icon}`} />
                    </div>
                    <div>
                      <h4 className="mb-1">{expense.name}</h4>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-3 py-1 rounded-full text-xs ${
                            expense.status === 'active'
                              ? healthColors.badge
                              : expense.status === 'paused'
                              ? 'text-primary'
                              : 'bg-muted text-muted-foreground'
                          }`}
                          style={
                            expense.status === 'paused'
                              ? { backgroundColor: 'var(--soft-lilac)' }
                              : undefined
                          }
                        >
                          {expense.status.charAt(0).toUpperCase() + expense.status.slice(1)}
                        </span>
                        {health === 'critical' && (
                          <span className="px-3 py-1 rounded-full text-xs bg-red-100 text-red-700 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            Red Zone
                          </span>
                        )}
                        {health === 'warning' && (
                          <span className="px-3 py-1 rounded-full text-xs bg-yellow-100 text-yellow-700">
                            Warning
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                {expense.totalLimit && (
                  <div className="mb-3">
                    <div className="flex justify-between text-xs text-muted-foreground mb-1">
                      <span>Spent this month</span>
                      <span className="font-numeric">{percentSpent.toFixed(0)}%</span>
                    </div>
                    <div className="w-full h-2 bg-muted/50 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          health === 'critical'
                            ? 'bg-red-500'
                            : health === 'warning'
                            ? 'bg-yellow-500'
                            : 'bg-primary'
                        }`}
                        style={{ width: `${Math.min(percentSpent, 100)}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Balance</span>
                    <span className="font-numeric">₦ {expense.balance.toLocaleString()}</span>
                  </div>
                  {suggestedDaily > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Suggested daily</span>
                      <span className="font-numeric">₦ {suggestedDaily.toLocaleString()}</span>
                    </div>
                  )}
                  {expense.dailyLimit && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Daily limit</span>
                      <span className="font-numeric">
                        ₦ {dailyRemaining?.toLocaleString()} remaining
                      </span>
                    </div>
                  )}
                  {expense.totalLimit && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Total limit</span>
                      <span className="font-numeric">₦ {expense.totalLimit.toLocaleString()}</span>
                    </div>
                  )}
                </div>

                <div className="flex gap-2 mt-4">
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                    }}
                    className="flex-1 py-2 bg-primary text-primary-foreground rounded-lg text-sm hover:bg-primary/90 transition-colors"
                  >
                    Spend
                  </button>
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                    }}
                    className="flex-1 py-2 bg-secondary text-secondary-foreground rounded-lg text-sm hover:bg-secondary/80 transition-colors"
                  >
                    Allocate
                  </button>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {showCreateExpense && <CreateExpenseSheet onClose={() => setShowCreateExpense(false)} />}
      </div>
    </div>
  );
}