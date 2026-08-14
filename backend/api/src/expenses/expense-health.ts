/**
 * Expense health computation — §2.6.
 *
 * pct_spent   = spent_this_period / (spent_this_period + balance)  [0..1]
 * pct_elapsed = days_since_start / alloc_period_days               [0..1, clamped]
 *
 * critical : pct_spent >= 0.70
 * warning  : pct_spent - pct_elapsed >= 0.20  (spending 20%+ faster than time)
 * healthy  : otherwise
 */

export type ExpenseHealth = 'healthy' | 'warning' | 'critical';

export interface HealthResult {
  health: ExpenseHealth;
  pctSpent: number;
  pctElapsed: number;
  /** Suggested daily spend for warning expenses. Null otherwise. */
  suggestedDailySpendKobo: bigint | null;
}

export function computeExpenseHealth(params: {
  balanceKobo: bigint;
  spentThisCycleKobo: bigint;
  cycleStartDate: Date;
  allocPeriodDays: number;
  now?: Date;
}): HealthResult {
  const {
    balanceKobo,
    spentThisCycleKobo,
    cycleStartDate,
    allocPeriodDays,
    now = new Date(),
  } = params;

  const total = balanceKobo + spentThisCycleKobo;
  const pctSpent = total === BigInt(0) ? 0 : Number(spentThisCycleKobo) / Number(total);

  const daysSinceStart =
    Math.max(0, (now.getTime() - cycleStartDate.getTime()) / (1000 * 60 * 60 * 24));
  const pctElapsed = Math.min(1, daysSinceStart / Math.max(1, allocPeriodDays));

  let health: ExpenseHealth;
  if (pctSpent >= 0.7) {
    health = 'critical';
  } else if (pctSpent - pctElapsed >= 0.2) {
    health = 'warning';
  } else {
    health = 'healthy';
  }

  const daysRemaining = Math.max(
    1,
    allocPeriodDays - Math.floor(daysSinceStart),
  );

  const suggestedDailySpendKobo =
    health === 'warning'
      ? balanceKobo / BigInt(daysRemaining)
      : null;

  return { health, pctSpent, pctElapsed, suggestedDailySpendKobo };
}
