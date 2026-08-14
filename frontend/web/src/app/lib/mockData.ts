export interface Expense {
  id: string;
  name: string;
  icon: string;
  balance: number;
  dailyLimit?: number;
  totalLimit?: number;
  status: 'active' | 'paused' | 'expired';
  spentToday: number;
  spentThisMonth: number;
  allocationPeriod?: number; // in days, default 30
  startDate?: Date;
  healthStatus?: 'healthy' | 'warning' | 'critical'; // calculated based on spending
  isAutomated?: boolean; // Automated expenses like Tree cannot be deleted
  isTreeExpense?: boolean; // Specifically for Tree expense category
}

export interface Transaction {
  id: string;
  type: 'funding' | 'allocation' | 'spend' | 'bill-payment' | 'reward-redemption';
  description: string;
  amount: number;
  relatedExpense?: string;
  timestamp: Date;
  category?: string;
}

export interface AgentSuggestion {
  id: string;
  title: string;
  reason: string;
  impact: string;
  reversible: boolean;
  priority?: 'high' | 'medium' | 'low';
}

export interface BillService {
  id: string;
  name: string;
  category: 'streaming' | 'utilities' | 'airtime' | 'data' | 'cable' | 'betting';
  icon: string;
  plans?: { name: string; amount: number }[];
  requiresId: boolean;
  idLabel?: string; // e.g., "Email", "Meter Number", "Phone Number"
  billers?: { name: string; type?: 'prepaid' | 'postpaid' }[]; // For electricity
  networks?: string[]; // For airtime/data
}

export interface TreeMember {
  id: string;
  name: string;
  relationship: string;
  allocatedAmount: number;
  spentAmount: number;
  avatar?: string;
  status: 'active' | 'paused';
}

export interface TreeAllocator {
  id: string;
  name: string;
  relationship: string;
  allocatedToMe: number; // Amount they allocated to this user
  lastAllocation: Date;
  avatar?: string;
}

export interface RewardPoint {
  id: string;
  source: 'referral' | 'cashback' | 'bonus';
  description: string;
  points: number;
  monetaryValue: number;
  earnedDate: Date;
  redeemed: boolean;
}

export interface AnalyticsData {
  id: string;
  period: string; // e.g., "Jan 2026", "Week 1"
  totalSpent: number;
  categoryBreakdown: { category: string; amount: number }[];
}

export const mockWallet = {
  totalBalance: 240000,
  allocated: 180000,
  unallocated: 60000,
  treeBalance: 78000, // Money allocated TO this user by others
  accountNumber: '8034567890',
  bankName: 'ZeDI Wallet',
};

export const mockExpenses: Expense[] = [
  {
    id: 'tree',
    name: 'Tree',
    icon: 'users',
    balance: 52000,
    totalLimit: 52000,
    status: 'active',
    spentToday: 0,
    spentThisMonth: 26000,
    allocationPeriod: 30,
    startDate: new Date('2026-04-01'),
    healthStatus: 'healthy',
    isAutomated: true,
    isTreeExpense: true,
  },
  {
    id: '1',
    name: 'Food',
    icon: 'utensils',
    balance: 32000,
    dailyLimit: 8000,
    totalLimit: 60000,
    status: 'active',
    spentToday: 4500,
    spentThisMonth: 27000,
    allocationPeriod: 30,
    startDate: new Date('2026-04-01'),
    healthStatus: 'healthy',
  },
  {
    id: '2',
    name: 'Transport',
    icon: 'car',
    balance: 12000,
    dailyLimit: 4000,
    totalLimit: 30000,
    status: 'active',
    spentToday: 2500,
    spentThisMonth: 18000,
    allocationPeriod: 30,
    startDate: new Date('2026-04-01'),
    healthStatus: 'critical', // 60% spent (18k/30k) with 20 days left = critical
  },
  {
    id: '3',
    name: 'Rent',
    icon: 'home',
    balance: 80000,
    totalLimit: 80000,
    status: 'active',
    spentToday: 0,
    spentThisMonth: 0,
    allocationPeriod: 30,
    startDate: new Date('2026-04-01'),
    healthStatus: 'healthy',
  },
  {
    id: '4',
    name: 'Entertainment',
    icon: 'film',
    balance: 15000,
    dailyLimit: 5000,
    totalLimit: 25000,
    status: 'active',
    spentToday: 0,
    spentThisMonth: 8000,
    allocationPeriod: 30,
    startDate: new Date('2026-04-01'),
    healthStatus: 'healthy',
  },
  {
    id: '5',
    name: 'Shopping',
    icon: 'shopping-bag',
    balance: 20000,
    totalLimit: 40000,
    status: 'active',
    spentToday: 0,
    spentThisMonth: 15000,
    allocationPeriod: 30,
    startDate: new Date('2026-04-01'),
    healthStatus: 'healthy',
  },
  {
    id: '6',
    name: 'Health',
    icon: 'heart-pulse',
    balance: 21000,
    totalLimit: 30000,
    status: 'active',
    spentToday: 0,
    spentThisMonth: 5000,
    allocationPeriod: 30,
    startDate: new Date('2026-04-01'),
    healthStatus: 'healthy',
  },
  {
    id: '7',
    name: 'Bills & Utilities',
    icon: 'receipt',
    balance: 45000,
    totalLimit: 65000,
    status: 'active',
    spentToday: 0,
    spentThisMonth: 20000,
    allocationPeriod: 30,
    startDate: new Date('2026-04-01'),
    healthStatus: 'warning', // 31% spent
  },
];

export const mockTransactions: Transaction[] = [
  {
    id: '1',
    type: 'funding',
    description: 'Bank transfer',
    amount: 50000,
    timestamp: new Date('2026-04-07T10:45:00'),
  },
  {
    id: '2',
    type: 'allocation',
    description: 'Allocated to Food',
    amount: 5000,
    relatedExpense: 'Food',
    timestamp: new Date('2026-04-07T11:00:00'),
  },
  {
    id: '3',
    type: 'spend',
    description: 'Uber ride',
    amount: -2500,
    relatedExpense: 'Transport',
    category: 'Transport',
    timestamp: new Date('2026-04-07T14:30:00'),
  },
  {
    id: '4',
    type: 'spend',
    description: 'Grocery store',
    amount: -5000,
    relatedExpense: 'Food',
    category: 'Food',
    timestamp: new Date('2026-04-07T16:20:00'),
  },
  {
    id: '5',
    type: 'funding',
    description: 'Card top-up',
    amount: 25000,
    timestamp: new Date('2026-04-06T09:15:00'),
  },
  {
    id: '6',
    type: 'bill-payment',
    description: 'Netflix subscription',
    amount: -4000,
    relatedExpense: 'Entertainment',
    category: 'Entertainment',
    timestamp: new Date('2026-04-06T08:00:00'),
  },
  {
    id: '7',
    type: 'spend',
    description: 'Restaurant dinner',
    amount: -8500,
    relatedExpense: 'Food',
    category: 'Food',
    timestamp: new Date('2026-04-05T19:30:00'),
  },
  {
    id: '8',
    type: 'bill-payment',
    description: 'Electricity bill',
    amount: -12000,
    relatedExpense: 'Bills & Utilities',
    category: 'Bills & Utilities',
    timestamp: new Date('2026-04-03T10:00:00'),
  },
  {
    id: '9',
    type: 'reward-redemption',
    description: 'Referral bonus redeemed',
    amount: 2500,
    timestamp: new Date('2026-04-02T14:20:00'),
  },
];

export const mockAgentSuggestions: AgentSuggestion[] = [
  {
    id: '1',
    title: 'Reallocate ₦5,000 to Transport',
    reason: 'Transport category is in critical zone. You\'ve spent 60% with 20 days remaining in the period.',
    impact: 'Shopping balance will reduce to ₦15,000. Transport will extend to cover the full period.',
    reversible: true,
    priority: 'high',
  },
  {
    id: '2',
    title: 'Enable auto-pay for Netflix',
    reason: 'Netflix bill is due in 3 days. Entertainment expense has sufficient balance.',
    impact: 'Entertainment balance will reduce by ₦4,000 on Apr 10',
    reversible: true,
    priority: 'medium',
  },
  {
    id: '3',
    title: 'Reduce Food daily spend',
    reason: 'Food spending is trending 12% above your daily suggested amount.',
    impact: 'Suggested daily spend: ₦1,800 instead of ₦2,000',
    reversible: true,
    priority: 'low',
  },
];

export const mockBills = [
  {
    id: '1',
    name: 'Internet',
    amount: 8000,
    dueDate: new Date('2026-04-08'),
    status: 'underfunded',
  },
  {
    id: '2',
    name: 'Netflix',
    amount: 4000,
    dueDate: new Date('2026-04-10'),
    status: 'ready',
  },
  {
    id: '3',
    name: 'Electricity',
    amount: 12000,
    dueDate: new Date('2026-04-15'),
    status: 'ready',
  },
];

export interface SavingsPlan {
  id: string;
  name: string;
  type: 'custom' | 'rent' | 'school-fees' | 'household' | 'emergency' | 'travel';
  target: number;
  current: number;
  progress: number;
  linkedExpenseId?: string; // When mature, funds go to this expense
  maturityDate?: Date;
  autoRecurring?: boolean;
  recurringPeriod?: number; // in days, e.g., 365 for yearly
  monthlyContribution?: number;
  status: 'active' | 'matured' | 'paused';
}

export const mockSavings: SavingsPlan[] = [
  {
    id: '1',
    name: 'Travel fund',
    type: 'travel',
    target: 300000,
    current: 126000,
    progress: 42,
    monthlyContribution: 25000,
    status: 'active',
  },
  {
    id: '2',
    name: 'Rent reserve',
    type: 'rent',
    target: 80000,
    current: 80000,
    progress: 100,
    maturityDate: new Date('2026-06-01'),
    linkedExpenseId: '3', // Linked to Rent expense
    autoRecurring: true,
    recurringPeriod: 365,
    monthlyContribution: 20000,
    status: 'active',
  },
  {
    id: '3',
    name: 'School fees',
    type: 'school-fees',
    target: 250000,
    current: 180000,
    progress: 72,
    maturityDate: new Date('2026-09-01'),
    linkedExpenseId: '7', // Could be linked to Bills & Utilities or dedicated education expense
    autoRecurring: true,
    recurringPeriod: 180, // Every 6 months
    monthlyContribution: 30000,
    status: 'active',
  },
];

export const mockBillServices: BillService[] = [
  {
    id: 'netflix',
    name: 'Netflix',
    category: 'streaming',
    icon: 'Tv',
    requiresId: true,
    idLabel: 'Email Address',
    plans: [
      { name: 'Basic', amount: 2900 },
      { name: 'Standard', amount: 4000 },
      { name: 'Premium', amount: 5500 },
    ],
  },
  {
    id: 'dstv',
    name: 'DSTV',
    category: 'cable',
    icon: 'Tv',
    requiresId: true,
    idLabel: 'Smart Card Number',
    plans: [
      { name: 'Compact', amount: 10500 },
      { name: 'Premium', amount: 24500 },
      { name: 'Confam', amount: 6200 },
    ],
  },
  {
    id: 'airtime',
    name: 'Airtime',
    category: 'airtime',
    icon: 'Phone',
    requiresId: true,
    idLabel: 'Phone Number',
    networks: ['MTN', 'Airtel', 'Glo', '9mobile'],
  },
  {
    id: 'data',
    name: 'Mobile Data',
    category: 'data',
    icon: 'Wifi',
    requiresId: true,
    idLabel: 'Phone Number',
    networks: ['MTN', 'Airtel', 'Glo', '9mobile'],
    plans: [
      { name: '1GB', amount: 500 },
      { name: '5GB', amount: 2000 },
      { name: '10GB', amount: 3500 },
      { name: '20GB', amount: 6000 },
    ],
  },
  {
    id: 'electricity',
    name: 'Electricity',
    category: 'utilities',
    icon: 'Zap',
    requiresId: true,
    idLabel: 'Meter Number',
    billers: [
      { name: 'Ikeja Electric - Prepaid', type: 'prepaid' },
      { name: 'Ikeja Electric - Postpaid', type: 'postpaid' },
      { name: 'Eko Electricity (EKEDC) - Prepaid', type: 'prepaid' },
      { name: 'Eko Electricity (EKEDC) - Postpaid', type: 'postpaid' },
      { name: 'Abuja Electricity (AEDC) - Prepaid', type: 'prepaid' },
      { name: 'Abuja Electricity (AEDC) - Postpaid', type: 'postpaid' },
      { name: 'Enugu Electricity (EEDC) - Prepaid', type: 'prepaid' },
      { name: 'Port Harcourt Electric (PHED) - Prepaid', type: 'prepaid' },
      { name: 'Ibadan Electricity (IBEDC) - Prepaid', type: 'prepaid' },
    ],
  },
  {
    id: 'bet9ja',
    name: 'Bet9ja',
    category: 'betting',
    icon: 'TrendingUp',
    requiresId: true,
    idLabel: 'User ID',
  },
  {
    id: 'sportybet',
    name: 'SportyBet',
    category: 'betting',
    icon: 'TrendingUp',
    requiresId: true,
    idLabel: 'User ID',
  },
  {
    id: '1xbet',
    name: '1xBet',
    category: 'betting',
    icon: 'TrendingUp',
    requiresId: true,
    idLabel: 'Account Number',
  },
];

export const mockTreeMembers: TreeMember[] = [
  {
    id: '1',
    name: 'Amaka',
    relationship: 'Daughter',
    allocatedAmount: 15000,
    spentAmount: 8500,
    status: 'active',
  },
  {
    id: '2',
    name: 'Chidi',
    relationship: 'Son',
    allocatedAmount: 12000,
    spentAmount: 5200,
    status: 'active',
  },
  {
    id: '3',
    name: 'Mama Ngozi',
    relationship: 'Mother',
    allocatedAmount: 25000,
    spentAmount: 12000,
    status: 'active',
  },
];

export const mockTreeAllocators: TreeAllocator[] = [
  {
    id: '1',
    name: 'Papa Tunde',
    relationship: 'Father',
    allocatedToMe: 30000,
    lastAllocation: new Date('2026-04-01'),
  },
  {
    id: '2',
    name: 'Sister Ada',
    relationship: 'Sibling',
    allocatedToMe: 25000,
    lastAllocation: new Date('2026-04-05'),
  },
  {
    id: '3',
    name: 'Uncle Emeka',
    relationship: 'Uncle',
    allocatedToMe: 15000,
    lastAllocation: new Date('2026-04-10'),
  },
  {
    id: '4',
    name: 'Aunty Blessing',
    relationship: 'Aunt',
    allocatedToMe: 8000,
    lastAllocation: new Date('2026-04-12'),
  },
];

export const mockRewards: RewardPoint[] = [
  {
    id: '1',
    source: 'referral',
    description: 'Referred John Doe',
    points: 100,
    monetaryValue: 2500,
    earnedDate: new Date('2026-04-01'),
    redeemed: false,
  },
  {
    id: '2',
    source: 'cashback',
    description: 'Cashback on bills payment',
    points: 50,
    monetaryValue: 1250,
    earnedDate: new Date('2026-04-03'),
    redeemed: false,
  },
  {
    id: '3',
    source: 'referral',
    description: 'Referred Jane Smith',
    points: 100,
    monetaryValue: 2500,
    earnedDate: new Date('2026-04-05'),
    redeemed: true,
  },
  {
    id: '4',
    source: 'bonus',
    description: 'Monthly activity bonus',
    points: 75,
    monetaryValue: 1875,
    earnedDate: new Date('2026-04-01'),
    redeemed: false,
  },
];

export const mockAnalyticsData: AnalyticsData[] = [
  {
    id: 'week-1',
    period: 'Week 1',
    totalSpent: 32000,
    categoryBreakdown: [
      { category: 'Food', amount: 12000 },
      { category: 'Transport', amount: 8000 },
      { category: 'Entertainment', amount: 5000 },
      { category: 'Shopping', amount: 7000 },
    ],
  },
  {
    id: 'week-2',
    period: 'Week 2',
    totalSpent: 28000,
    categoryBreakdown: [
      { category: 'Food', amount: 10000 },
      { category: 'Transport', amount: 7000 },
      { category: 'Entertainment', amount: 3000 },
      { category: 'Bills & Utilities', amount: 8000 },
    ],
  },
  {
    id: 'week-3',
    period: 'Week 3',
    totalSpent: 35000,
    categoryBreakdown: [
      { category: 'Food', amount: 5000 },
      { category: 'Transport', amount: 3000 },
      { category: 'Shopping', amount: 8000 },
      { category: 'Bills & Utilities', amount: 12000 },
      { category: 'Health', amount: 5000 },
      { category: 'Entertainment', amount: 2000 },
    ],
  },
  {
    id: 'week-current',
    period: 'This Week',
    totalSpent: 12000,
    categoryBreakdown: [
      { category: 'Food', amount: 9500 },
      { category: 'Transport', amount: 2500 },
    ],
  },
];

// Helper function to calculate expense health status
export function calculateExpenseHealth(expense: Expense): 'healthy' | 'warning' | 'critical' {
  if (!expense.totalLimit || !expense.allocationPeriod || !expense.startDate) {
    return 'healthy';
  }

  const percentSpent = (expense.spentThisMonth / expense.totalLimit) * 100;
  const daysElapsed = Math.floor(
    (Date.now() - new Date(expense.startDate).getTime()) / (1000 * 60 * 60 * 24)
  );
  const percentTimeElapsed = (daysElapsed / expense.allocationPeriod) * 100;

  // Critical: Spent 70%+ of budget
  if (percentSpent >= 70) {
    return 'critical';
  }

  // Warning: Spending faster than time elapsed (e.g., 50% spent in 30% of time)
  if (percentSpent > percentTimeElapsed + 20) {
    return 'warning';
  }

  return 'healthy';
}

// Helper function to calculate suggested daily spend
export function calculateSuggestedDailySpend(expense: Expense): number {
  if (!expense.totalLimit || !expense.allocationPeriod) {
    return 0;
  }

  const remainingBalance = expense.balance;
  const daysElapsed = Math.floor(
    (Date.now() - (expense.startDate ? new Date(expense.startDate).getTime() : Date.now())) / (1000 * 60 * 60 * 24)
  );
  const daysRemaining = expense.allocationPeriod - daysElapsed;

  if (daysRemaining <= 0) {
    return 0;
  }

  return Math.floor(remainingBalance / daysRemaining);
}