/**
 * WalletContext — fetches wallet + expenses from the real API when the user
 * is authenticated, falls back to mockData when the API is unreachable
 * (for local dev / demo mode without a running backend).
 */
import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import {
  apiGetWallet,
  apiListExpenses,
  apiAllocate,
  apiDeallocate,
  ApiError,
  type WalletData,
  type ExpenseData,
} from '../../lib/api';
import { mockWallet, mockExpenses } from '../lib/mockData';

// ── Kobo helpers ─────────────────────────────────────────────────────────────

export function koboToNaira(kobo: string | bigint | number): number {
  return Number(kobo) / 100;
}

export function nairaToKobo(naira: number): string {
  return Math.round(naira * 100).toString();
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface WalletState {
  totalBalance: number;       // allocated + unallocated, in Naira (display)
  unallocated: number;        // Naira
  allocated: number;          // sum of expense balances, Naira
  accountNumber: string;
  bankName: string;
  isLoading: boolean;
  error: string | null;
}

export interface ExpenseState {
  id: string;
  name: string;
  icon: string;
  balance: number;            // Naira
  spentThisMonth: number;     // Naira
  spentToday: number;         // Naira — Phase 3; defaults to 0
  dailyLimit?: number;        // Naira
  totalLimit?: number;        // Naira
  status: 'active' | 'paused' | 'expired';
  healthStatus: 'healthy' | 'warning' | 'critical';
  isSystem: boolean;
  isDeletable: boolean;
  allocPeriodDays: number;
  cycleStartDate: Date;
  suggestedDailySpend?: number; // Naira
}

interface WalletContextType {
  wallet: WalletState;
  expenses: ExpenseState[];
  refresh: () => Promise<void>;
  allocate: (expenseId: string, amountNaira: number) => Promise<void>;
  deallocate: (expenseId: string, amountNaira: number) => Promise<void>;
}

const WalletContext = createContext<WalletContextType | undefined>(undefined);

// ── Mock fallback ─────────────────────────────────────────────────────────────

function buildMockWalletState(): WalletState {
  return {
    totalBalance: mockWallet.totalBalance,
    unallocated: mockWallet.unallocated,
    allocated: mockWallet.allocated,
    accountNumber: mockWallet.accountNumber,
    bankName: mockWallet.bankName,
    isLoading: false,
    error: null,
  };
}

function buildMockExpenses(): ExpenseState[] {
  return mockExpenses.map((e) => ({
    id: e.id,
    name: e.name,
    icon: e.icon,
    balance: e.balance,
    spentThisMonth: e.spentThisMonth,
    spentToday: (e as { spentToday?: number }).spentToday ?? 0,
    dailyLimit: e.dailyLimit,
    totalLimit: e.totalLimit,
    status: e.status,
    healthStatus: e.healthStatus ?? 'healthy',
    isSystem: e.isAutomated ?? false,
    isDeletable: !(e.isAutomated ?? false),
    allocPeriodDays: e.allocationPeriod ?? 30,
    cycleStartDate: e.startDate ?? new Date(),
  }));
}

// ── API → state mappers ───────────────────────────────────────────────────────

function mapApiExpense(e: ExpenseData): ExpenseState {
  return {
    id: e.id,
    name: e.name,
    icon: e.icon,
    balance: koboToNaira(e.balanceKobo),
    spentThisMonth: koboToNaira(e.spentThisCycleKobo),
    spentToday: 0, // Phase 3: daily spend tracking not yet implemented
    dailyLimit: e.dailyLimitKobo ? koboToNaira(e.dailyLimitKobo) : undefined,
    totalLimit: e.totalLimitKobo ? koboToNaira(e.totalLimitKobo) : undefined,
    status: e.status.toLowerCase() as 'active' | 'paused' | 'expired',
    healthStatus: e.health.health,
    isSystem: e.isSystem,
    isDeletable: e.isDeletable,
    allocPeriodDays: e.allocPeriodDays,
    cycleStartDate: new Date(e.cycleStartDate),
    suggestedDailySpend: e.health.suggestedDailySpendKobo
      ? koboToNaira(e.health.suggestedDailySpendKobo)
      : undefined,
  };
}

// ── Provider ──────────────────────────────────────────────────────────────────

export function WalletProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [walletState, setWalletState] = useState<WalletState>(buildMockWalletState());
  const [expenses, setExpenses] = useState<ExpenseState[]>(buildMockExpenses());

  const refresh = useCallback(async () => {
    if (!isAuthenticated) return;

    setWalletState((prev) => ({ ...prev, isLoading: true, error: null }));

    try {
      const [walletData, expenseList] = await Promise.all([
        apiGetWallet(),
        apiListExpenses(),
      ]);

      const apiExpenses = expenseList.map(mapApiExpense);
      const allocated = apiExpenses.reduce((sum, e) => sum + e.balance, 0);
      const unallocated = koboToNaira(walletData.unallocatedKobo);

      setWalletState({
        totalBalance: allocated + unallocated,
        unallocated,
        allocated,
        accountNumber: walletData.virtualAccount?.accountNumber ?? '—',
        bankName: walletData.virtualAccount?.bankName ?? 'ZeDI Wallet',
        isLoading: false,
        error: null,
      });
      setExpenses(apiExpenses);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        // Not authed — keep mock data silently
        return;
      }
      // API unreachable — fall back to mock data
      console.warn('WalletContext: API unavailable, using mock data', err);
      setWalletState((prev) => ({ ...prev, isLoading: false }));
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const allocate = async (expenseId: string, amountNaira: number) => {
    const kobo = nairaToKobo(amountNaira);
    await apiAllocate(expenseId, kobo);
    await refresh();
  };

  const deallocate = async (expenseId: string, amountNaira: number) => {
    const kobo = nairaToKobo(amountNaira);
    await apiDeallocate(expenseId, kobo);
    await refresh();
  };

  return (
    <WalletContext.Provider value={{ wallet: walletState, expenses, refresh, allocate, deallocate }}>
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used inside WalletProvider');
  return ctx;
}
