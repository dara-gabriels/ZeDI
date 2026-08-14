import type { Kobo } from './money';

export type ExpenseStatus = 'active' | 'paused' | 'expired';
export type ExpenseHealth = 'healthy' | 'warning' | 'critical';

export interface ExpenseDTO {
  id: string;
  userId: string;
  name: string;
  icon: string;
  balanceKobo: Kobo;
  dailyLimitKobo?: Kobo;
  totalLimitKobo?: Kobo;
  status: ExpenseStatus;
  healthStatus: ExpenseHealth;
  isAutomated: boolean;
  isTree: boolean;
  isBillsUtilities: boolean;
  periodDays: number;
  periodStart: string; // ISO date string
}

export interface CreateExpenseDTO {
  name: string;
  icon: string;
  dailyLimitKobo?: Kobo;
  totalLimitKobo?: Kobo;
  periodDays?: number;
}

export interface AllocateDTO {
  expenseId: string;
  /** Fixed kobo amount OR */
  amountKobo?: Kobo;
  /** Percentage of unallocated balance (0–100) */
  percent?: number;
}
