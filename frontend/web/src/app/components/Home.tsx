import { useState, useEffect } from "react";
import {
  Bell,
  User,
  Copy,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Bot,
  Zap,
  Eye,
  EyeOff,
  Moon,
  Sun,
  X,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { useWallet } from "../context/WalletContext";
import { useAuth } from "../context/AuthContext";
import { AllocateMoneySheet } from "./AllocateMoneySheet";
import { SpendSheet } from "./SpendSheet";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { toast } from "sonner";
import { useTheme } from "../context/ThemeContext";
import {
  apiGetWeeklyBars,
  apiListAgentSuggestions,
  apiListActivity,
  type WeeklyBar,
  type AgentSuggestionData,
  type ActivityItem,
} from "../../lib/api";

export function Home() {
  const navigate = useNavigate();
  const [showSpend, setShowSpend] = useState(false);
  const [showAllocateMoney, setShowAllocateMoney] = useState(false);
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [showKycPrompt, setShowKycPrompt] = useState(true);
  const { theme, toggleTheme } = useTheme();
  const [weeklyBars, setWeeklyBars] = useState<WeeklyBar[]>([]);
  const [agentSuggestions, setAgentSuggestions] = useState<
    AgentSuggestionData[]
  >([]);
  const [recentBillPayments, setRecentBillPayments] = useState<ActivityItem[]>(
    [],
  );

  const { wallet, expenses } = useWallet();
  const { user } = useAuth();

  useEffect(() => {
    apiGetWeeklyBars(8)
      .then(setWeeklyBars)
      .catch(() => {});
    apiListAgentSuggestions()
      .then((s) => setAgentSuggestions(s.filter((x) => x.status === "PENDING")))
      .catch(() => {});
    apiListActivity("BILL_PAYMENT")
      .then((p) => setRecentBillPayments(p.items.slice(0, 2)))
      .catch(() => {});
  }, []);

  const chartData = weeklyBars.map((b, i) => ({
    period: new Date(b.weekStart).toLocaleDateString("en-NG", {
      month: "short",
      day: "numeric",
    }),
    totalSpent: Number(b.totalSpentKobo) / 100,
    isLast: i === weeklyBars.length - 1,
  }));

  const greeting = "Good morning";
  const userName = "Tolu";

  const spendingRate = 68;
  const savingsRate = 12;
  const billsDue = recentBillPayments.length;

  const priorityExpenses = expenses.slice(0, 3);

  const handleCopyAccount = () => {
    navigator.clipboard.writeText(wallet.accountNumber);
    toast.success("Account number copied!");
  };

  const formatBalance = (amount: number) => {
    if (!balanceVisible) return "***,***";
    return amount.toLocaleString();
  };

  return (
    <div
      className="min-h-screen bg-background relative"
      style={{
        backgroundImage:
          "url(https://images.unsplash.com/photo-1635776063328-153b13e3c245?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)",
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      }}
    >
      <div className="absolute inset-0 bg-background/95 backdrop-blur-sm pointer-events-none"></div>
      <div className="relative z-10 min-h-screen">
        {/* Header */}
        <div className="bg-card border-b border-border px-4 py-4">
          <div className="flex items-center justify-between max-w-lg mx-auto">
            <h1 className="text-lg">
              {greeting}, {userName}
            </h1>
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  toggleTheme();
                  toast.success(
                    theme === "light"
                      ? "Dark mode enabled"
                      : "Light mode enabled",
                  );
                }}
                className="p-2 hover:bg-accent rounded-lg transition-colors"
                title={
                  theme === "light"
                    ? "Switch to dark mode"
                    : "Switch to light mode"
                }
              >
                {theme === "light" ? (
                  <Moon className="w-5 h-5" />
                ) : (
                  <Sun className="w-5 h-5" />
                )}
              </button>
              <button
                onClick={() => navigate("/notifications")}
                className="p-2 hover:bg-accent rounded-lg transition-colors relative"
              >
                <Bell className="w-5 h-5" />
                <div className="absolute top-1.5 right-1.5 w-2 h-2 bg-primary rounded-full"></div>
              </button>
              <Link
                to="/settings"
                className="p-2 hover:bg-accent rounded-lg transition-colors"
              >
                <User className="w-5 h-5" />
              </Link>
            </div>
          </div>
        </div>

        {/* KYC prompt banner — shown until user completes Level 1 */}
        {showKycPrompt && (user?.kycLevel ?? 0) === 0 && (
          <div className="bg-yellow-500/10 border-b border-yellow-500/20 px-4 py-3">
            <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-yellow-500/20 rounded-full flex items-center justify-center">
                  <Zap className="w-4 h-4 text-yellow-500" />
                </div>
                <div>
                  <p className="text-sm font-medium text-yellow-700 dark:text-yellow-300">
                    Complete identity verification
                  </p>
                  <p className="text-xs text-yellow-600 dark:text-yellow-400">
                    Unlock ₦50k daily limit
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => navigate("/profile/verification")}
                  className="px-3 py-1 bg-yellow-500 text-yellow-900 rounded-lg text-xs font-medium hover:bg-yellow-400 transition-colors"
                >
                  Verify
                </button>
                <button
                  onClick={() => setShowKycPrompt(false)}
                  className="p-1.5 text-yellow-700 hover:bg-yellow-500/20 rounded-lg transition-colors dark:text-yellow-300"
                  aria-label="Dismiss identity verification prompt"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
          {/* Wallet Balance Card */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
            <Link to="/wallet" className="block">
              {/* Account Number */}
              <div className="flex items-center gap-2 mb-3">
                <p className="text-sm text-muted-foreground font-numeric">
                  {wallet.accountNumber}
                </p>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    handleCopyAccount();
                  }}
                  className="p-1 hover:bg-accent rounded transition-colors"
                >
                  <Copy className="w-4 h-4 text-muted-foreground" />
                </button>
                <span className="text-xs text-muted-foreground ml-auto">
                  {wallet.bankName}
                </span>
              </div>

              <div className="flex items-center justify-between mb-4">
                <p className="text-sm text-muted-foreground">Wallet Balance</p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      setBalanceVisible(!balanceVisible);
                    }}
                    className="p-1 hover:bg-accent rounded transition-colors"
                  >
                    {balanceVisible ? (
                      <Eye className="w-4 h-4 text-muted-foreground" />
                    ) : (
                      <EyeOff className="w-4 h-4 text-muted-foreground" />
                    )}
                  </button>
                  <ArrowRight className="w-4 h-4 text-muted-foreground" />
                </div>
              </div>
              <p className="text-4xl font-numeric mb-4">
                ₦ {formatBalance(wallet.totalBalance)}
              </p>
              <div className="flex items-center justify-between text-sm mb-4">
                <div>
                  <p className="text-muted-foreground">Allocated</p>
                  <p className="font-numeric">
                    ₦ {formatBalance(wallet.allocated)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-muted-foreground">Unallocated</p>
                  <p className="font-numeric">
                    ₦ {formatBalance(wallet.unallocated)}
                  </p>
                </div>
              </div>
            </Link>
            <div className="flex gap-3">
              <button
                onClick={() => setShowSpend(true)}
                className="flex-1 bg-secondary text-secondary-foreground py-3 rounded-xl hover:bg-secondary/80 transition-colors flex items-center justify-center gap-2"
              >
                <Zap className="w-4 h-4" />
                Spend
              </button>
              <button
                onClick={() => setShowAllocateMoney(true)}
                className="flex-1 bg-primary text-primary-foreground py-3 rounded-xl hover:bg-primary/90 transition-colors"
              >
                Allocate Money
              </button>
            </div>
          </div>

          {/* Spending Analytics Chart */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
            <h3 className="mb-4">Spending trends</h3>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart
                data={chartData}
                margin={{ top: 10, right: 0, left: -20, bottom: 0 }}
              >
                <defs>
                  <linearGradient
                    id="homeWeekGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#093BE7" stopOpacity={1} />
                    <stop offset="100%" stopColor="#441FD5" stopOpacity={0.8} />
                  </linearGradient>
                </defs>
                <XAxis
                  key="home-xaxis"
                  dataKey="period"
                  tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis key="home-yaxis" hide />
                <Bar
                  key="home-spending-bar"
                  dataKey="totalSpent"
                  radius={[10, 10, 0, 0]}
                  maxBarSize={45}
                >
                  {chartData.map((entry, index) => (
                    <Cell
                      key={`home-bar-${index}`}
                      fill={
                        entry.isLast ? "url(#homeWeekGradient)" : "var(--muted)"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <div className="text-center mt-4">
              <Link
                to="/activity?view=analytics"
                className="text-sm text-primary hover:underline flex items-center justify-center gap-1"
              >
                View detailed analytics →
              </Link>
            </div>
          </div>

          {/* This Month at a Glance */}
          <div className="bg-card border border-border rounded-2xl p-6">
            <h3 className="mb-4">This month at a glance</h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Spending rate</span>
                <div className="flex items-center gap-2">
                  <span className="font-numeric">{spendingRate}%</span>
                  <TrendingUp
                    className="w-4 h-4"
                    style={{ color: "var(--electric-violet)" }}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Savings rate</span>
                <div className="flex items-center gap-2">
                  <span className="font-numeric">{savingsRate}%</span>
                  <TrendingDown className="w-4 h-4 text-primary" />
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Bills due</span>
                <span className="font-numeric">{billsDue}</span>
              </div>
            </div>
          </div>

          {/* Priority Expenses */}
          <div className="bg-card border border-border rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3>Priority expenses</h3>
              <Link
                to="/expenses"
                className="text-sm text-primary hover:underline"
              >
                View all
              </Link>
            </div>
            <div className="space-y-3">
              {priorityExpenses.map((expense) => (
                <div
                  key={expense.id}
                  className="flex items-center justify-between p-4 bg-secondary rounded-xl"
                >
                  <div className="flex-1">
                    <h4 className="mb-1">{expense.name}</h4>
                    <p className="text-sm text-muted-foreground font-numeric">
                      ₦ {formatBalance(expense.balance)} left
                    </p>
                  </div>
                  <Link
                    to={`/expenses/${expense.id}`}
                    className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm hover:bg-primary/90 transition-colors"
                  >
                    {expense.id === "3" ? "View" : "Spend"}
                  </Link>
                </div>
              ))}
            </div>
          </div>

          {/* Agent Insight */}
          {agentSuggestions.length > 0 && (
            <div className="bg-gradient-to-br from-primary/5 to-primary/10 border border-primary/20 rounded-2xl p-6">
              <div className="flex items-start gap-3 mb-3">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <Bot className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1">
                  <h4 className="mb-1">Agent insight</h4>
                  <p className="text-sm text-muted-foreground">
                    {agentSuggestions[0].title}: {agentSuggestions[0].reason}
                  </p>
                </div>
              </div>
              <div className="flex gap-3">
                <Link
                  to="/agent"
                  className="flex-1 py-2 bg-primary text-primary-foreground rounded-lg text-sm text-center hover:bg-primary/90 transition-colors"
                >
                  Review
                </Link>
                <button className="flex-1 py-2 bg-background border border-border rounded-lg text-sm hover:bg-accent transition-colors">
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* Recent Bill Payments */}
          <div className="bg-card border border-border rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3>Recent bill payments</h3>
              <Link
                to="/plans"
                className="text-sm text-primary hover:underline"
              >
                Pay a bill
              </Link>
            </div>
            <div className="space-y-3">
              {recentBillPayments.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-2">
                  No bill payments yet
                </p>
              ) : (
                recentBillPayments.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-4 bg-secondary rounded-xl"
                  >
                    <div className="flex-1">
                      <h4 className="mb-1">{item.description}</h4>
                      <p className="text-sm text-muted-foreground">
                        {new Date(item.createdAt).toLocaleDateString("en-NG", {
                          day: "numeric",
                          month: "short",
                        })}
                      </p>
                    </div>
                    <span className="font-numeric text-destructive">
                      ₦ {(Number(item.amountKobo) / 100).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Sheets */}
        {showSpend && <SpendSheet onClose={() => setShowSpend(false)} />}
        {showAllocateMoney && (
          <AllocateMoneySheet onClose={() => setShowAllocateMoney(false)} />
        )}
      </div>
    </div>
  );
}
