import { useState, useEffect, useCallback } from 'react';
import { ArrowUpRight, Wallet, TrendingUp, BarChart3, Loader2 } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import {
  apiListActivity,
  ActivityItem,
  ApiError,
  apiGetSpendingBreakdown,
  apiGetWeeklyBars,
  apiGetPeriodSummary,
  SpendingBreakdownItem,
  WeeklyBar,
  PeriodSummary,
} from '../../lib/api';

type FilterType = 'all' | 'FUNDING' | 'ALLOCATION' | 'SPEND' | 'BILL_PAYMENT';
type PeriodType = '1month' | '3months' | '6months' | '1year';

function koboToNaira(koboStr: string): number {
  return Number(koboStr) / 100;
}

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const todayStr = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const yestStr = yesterday.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  if (dateStr === todayStr) return 'Today';
  if (dateStr === yestStr) return 'Yesterday';
  return dateStr;
}

export function Activity() {
  const [searchParams] = useSearchParams();
  const [filter, setFilter] = useState<FilterType>('all');
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [period, setPeriod] = useState<PeriodType>('1month');
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  // Analytics state
  const [breakdown, setBreakdown] = useState<SpendingBreakdownItem[]>([]);
  const [weeklyBars, setWeeklyBars] = useState<WeeklyBar[]>([]);
  const [summary, setSummary] = useState<PeriodSummary | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  useEffect(() => {
    if (searchParams.get('view') === 'analytics') {
      setShowAnalytics(true);
    }
  }, [searchParams]);

  const loadActivity = useCallback(async (type: FilterType, reset: boolean) => {
    if (reset) setLoading(true);
    try {
      const page = await apiListActivity(type === 'all' ? undefined : type);
      setItems(page.items);
      setNextCursor(page.nextCursor);
    } catch (err) {
      if (err instanceof ApiError) {
        // silently fall through — API may not be running
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadActivity(filter, true);
  }, [filter, loadActivity]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await apiListActivity(filter === 'all' ? undefined : filter, nextCursor);
      setItems((prev: ActivityItem[]) => [...prev, ...page.items]);
      setNextCursor(page.nextCursor);
    } catch {
      // silent
    } finally {
      setLoadingMore(false);
    }
  };

  // Group by date label
  const grouped = items.reduce<Record<string, ActivityItem[]>>((acc: Record<string, ActivityItem[]>, item: ActivityItem) => {
    const label = formatRelativeDate(item.createdAt);
    if (!acc[label]) acc[label] = [];
    acc[label].push(item);
    return acc;
  }, {});

  const getIcon = (type: string) => {
    switch (type) {
      case 'FUNDING':
        return <Wallet className="w-4 h-4 text-primary" />;
      case 'ALLOCATION':
        return <TrendingUp className="w-4 h-4 text-primary" />;
      default:
        return <ArrowUpRight className="w-4 h-4 text-destructive" />;
    }
  };

  const isDebit = (type: string) => type === 'SPEND' || type === 'BILL_PAYMENT';

  const COLORS = ['#093BE7', '#441FD5', '#8523EC', '#4783EF', '#C3B7E2', '#E0E3EF'];

  // Load analytics data when period changes
  useEffect(() => {
    if (!showAnalytics) return;

    const periodDays = period === '1month' ? 30 : period === '3months' ? 90 : period === '6months' ? 180 : 365;

    async function loadAnalytics() {
      setAnalyticsLoading(true);
      try {
        const [bd, wb, sm] = await Promise.all([
          apiGetSpendingBreakdown(periodDays),
          apiGetWeeklyBars(8),
          apiGetPeriodSummary(periodDays),
        ]);
        setBreakdown(bd);
        setWeeklyBars(wb);
        setSummary(sm);
      } catch (err) {
        // silently fail
      } finally {
        setAnalyticsLoading(false);
      }
    }

    void loadAnalytics();
  }, [period, showAnalytics]);

  const renderCustomLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }: {
    cx: number; cy: number; midAngle: number;
    innerRadius: number; outerRadius: number; percent: number;
  }) => {
    if (percent < 0.05) return null;
    const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
    const x = cx + radius * Math.cos(-midAngle * (Math.PI / 180));
    const y = cy + radius * Math.sin(-midAngle * (Math.PI / 180));
    return (
      <text x={x} y={y} fill="white" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" className="text-xs font-medium">
        {`${(percent * 100).toFixed(0)}%`}
      </text>
    );
  };

  return (
    <div
      className="min-h-screen bg-background relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1689005046800-38a1f4f47a51?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}
    >
      <div className="absolute inset-0 bg-background/95 backdrop-blur-sm pointer-events-none" />
      <div className="relative z-10 min-h-screen">
        <div className="bg-card border-b border-border px-4 py-4">
          <div className="max-w-lg mx-auto">
            <h1>Activity</h1>
          </div>
        </div>

        <div className="max-w-lg mx-auto px-4 py-6 space-y-4">
          <div className="flex gap-2">
            <button
              onClick={() => setShowAnalytics(false)}
              className={`flex-1 py-2 rounded-lg text-sm transition-colors ${
                !showAnalytics ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
              }`}
            >
              History
            </button>
            <button
              onClick={() => setShowAnalytics(true)}
              className={`flex-1 py-2 rounded-lg text-sm transition-colors flex items-center justify-center gap-2 ${
                showAnalytics ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              Analytics
            </button>
          </div>

          {!showAnalytics ? (
            <>
              <div className="flex gap-2 overflow-x-auto pb-2">
                {(['all', 'FUNDING', 'ALLOCATION', 'SPEND', 'BILL_PAYMENT'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`px-4 py-2 rounded-lg text-sm whitespace-nowrap transition-colors ${
                      filter === f ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                    }`}
                  >
                    {f === 'all' ? 'All' : f === 'BILL_PAYMENT' ? 'Bill Payment' : f.charAt(0) + f.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>

              {loading ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
              ) : items.length === 0 ? (
                <div className="text-center py-12">
                  <p className="text-muted-foreground">No transactions found</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {(Object.entries(grouped) as [string, ActivityItem[]][]).map(([date, txs]) => (
                    <div key={date}>
                      <h4 className="mb-3 text-muted-foreground">{date}</h4>
                      <div className="space-y-2">
                        {txs.map((tx: ActivityItem) => (
                          <div key={tx.id} className="bg-card border border-border rounded-xl p-4">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <div className={`p-2 rounded-lg ${isDebit(tx.type) ? 'bg-destructive/10' : 'bg-primary/10'}`}>
                                  {getIcon(tx.type)}
                                </div>
                                <div>
                                  <p className="mb-1">{tx.description}</p>
                                  {tx.expenseName && (
                                    <p className="text-xs text-muted-foreground">{tx.expenseName}</p>
                                  )}
                                  <p className="text-xs text-muted-foreground">
                                    {new Date(tx.createdAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                                  </p>
                                </div>
                              </div>
                              <div className="text-right">
                                <p className={`font-numeric ${isDebit(tx.type) ? 'text-destructive' : 'text-primary'}`}>
                                  {isDebit(tx.type) ? '-' : '+'}₦{koboToNaira(tx.amountKobo).toLocaleString()}
                                </p>
                                {tx.status !== 'SUCCESS' && (
                                  <p className="text-xs text-muted-foreground capitalize">{tx.status.toLowerCase()}</p>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}

                  {nextCursor && (
                    <button
                      onClick={loadMore}
                      disabled={loadingMore}
                      className="w-full py-3 bg-secondary text-secondary-foreground rounded-xl hover:bg-secondary/80 transition-colors flex items-center justify-center gap-2"
                    >
                      {loadingMore ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      Load more
                    </button>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-6">
              <div className="flex gap-2 overflow-x-auto pb-2">
                {(['1month', '3months', '6months', '1year'] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => setPeriod(p)}
                    className={`px-4 py-2 rounded-lg text-sm whitespace-nowrap transition-colors ${
                      period === p ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                    }`}
                  >
                    {p === '1month' ? 'Last Month' : p === '3months' ? '3 Months' : p === '6months' ? '6 Months' : '1 Year'}
                  </button>
                ))}
              </div>

              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h3 className="mb-4">Spending Over Time</h3>
                {analyticsLoading ? (
                  <div className="flex justify-center py-12">
                    <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={weeklyBars.map((w: WeeklyBar) => ({ period: w.weekStart.slice(5), totalSpent: koboToNaira(w.totalSpentKobo) }))} margin={{ top: 20, right: 0, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#093BE7" stopOpacity={1} />
                          <stop offset="100%" stopColor="#441FD5" stopOpacity={0.8} />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="period" tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} />
                      <YAxis tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} tickFormatter={(v: number) => `₦${(v / 1000).toFixed(0)}k`} />
                      <Tooltip
                        cursor={{ fill: 'var(--accent)', opacity: 0.1 }}
                        contentStyle={{ backgroundColor: 'var(--card)', border: '1px solid var(--border)', borderRadius: '12px' }}
                        formatter={(v: number) => [`₦${v.toLocaleString()}`, 'Spent']}
                      />
                      <Bar dataKey="totalSpent" fill="url(#barGradient)" radius={[12, 12, 0, 0]} maxBarSize={50} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h3 className="mb-4">Spending by Category</h3>
                {breakdown.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">No spending data for this period</div>
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <defs>
                        {COLORS.map((color: string, index: number) => (
                          <radialGradient key={`gradient-${index}`} id={`pieGradient-${index}`}>
                            <stop offset="0%" stopColor={color} stopOpacity={1} />
                            <stop offset="100%" stopColor={color} stopOpacity={0.85} />
                          </radialGradient>
                        ))}
                      </defs>
                      <Pie
                        data={breakdown.map((b: SpendingBreakdownItem) => ({ category: b.name, amount: koboToNaira(b.totalSpentKobo) }))}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={renderCustomLabel}
                        outerRadius={95}
                        innerRadius={40}
                        dataKey="amount"
                        nameKey="category"
                        paddingAngle={2}
                      >
                        {breakdown.map((entry: SpendingBreakdownItem, index: number) => (
                          <Cell key={`pie-cell-${entry.expenseId}`} fill={`url(#pieGradient-${index % COLORS.length})`} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ backgroundColor: 'var(--card)', border: '1px solid var(--border)', borderRadius: '12px', padding: '12px' }}
                        formatter={(v: number, name: string) => [`₦${v.toLocaleString()}`, name]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="bg-card border border-border rounded-2xl p-6">
                <h3 className="mb-4">Category Breakdown</h3>
                <div className="space-y-3">
                  {breakdown.length === 0 ? (
                    <div className="text-center py-4 text-muted-foreground">No spending data available</div>
                  ) : (
                    breakdown.map((cat: SpendingBreakdownItem, index: number) => {
                      const total = breakdown.reduce((sum: number, c: SpendingBreakdownItem) => sum + koboToNaira(c.totalSpentKobo), 0);
                      const amount = koboToNaira(cat.totalSpentKobo);
                      const percent = total > 0 ? (amount / total) * 100 : 0;
                      return (
                        <div key={cat.expenseId}>
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                              <span className="text-sm">{cat.name}</span>
                            </div>
                            <span className="text-sm font-numeric">₦{amount.toLocaleString()}</span>
                          </div>
                          <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                            <div className="h-full transition-all duration-300" style={{ width: `${percent}%`, backgroundColor: COLORS[index % COLORS.length] }} />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-card border border-border rounded-xl p-4">
                  <p className="text-sm text-muted-foreground mb-1">Total In</p>
                  <p className="text-2xl font-numeric text-primary">₦{summary ? koboToNaira(summary.totalInKobo).toLocaleString() : '0'}</p>
                </div>
                <div className="bg-card border border-border rounded-xl p-4">
                  <p className="text-sm text-muted-foreground mb-1">Total Out</p>
                  <p className="text-2xl font-numeric text-destructive">₦{summary ? koboToNaira(summary.totalOutKobo).toLocaleString() : '0'}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
