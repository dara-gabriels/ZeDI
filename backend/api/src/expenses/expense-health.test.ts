import { describe, it, expect } from 'vitest';
import { computeExpenseHealth } from './expense-health';

const DAY = 1000 * 60 * 60 * 24;

function make(params: {
  balanceKobo: number;
  spentKobo: number;
  daysElapsed: number;
  periodDays?: number;
}) {
  const periodDays = params.periodDays ?? 30;
  const cycleStartDate = new Date(Date.now() - params.daysElapsed * DAY);
  const now = new Date();
  return computeExpenseHealth({
    balanceKobo: BigInt(params.balanceKobo),
    spentThisCycleKobo: BigInt(params.spentKobo),
    cycleStartDate,
    allocPeriodDays: periodDays,
    now,
  });
}

describe('computeExpenseHealth — §2.6', () => {
  it('healthy when spending pace matches time elapsed', () => {
    // 30% spent, 30% of period elapsed → healthy
    const result = make({ balanceKobo: 70_000, spentKobo: 30_000, daysElapsed: 9, periodDays: 30 });
    expect(result.health).toBe('healthy');
    expect(result.pctSpent).toBeCloseTo(0.3, 2);
  });

  it('warning when spending 20%+ faster than time', () => {
    // 50% spent, only 10% of period elapsed → pctSpent - pctElapsed = 0.40 ≥ 0.20
    const result = make({ balanceKobo: 50_000, spentKobo: 50_000, daysElapsed: 3, periodDays: 30 });
    expect(result.health).toBe('warning');
  });

  it('critical when 70%+ of budget spent', () => {
    // 75% spent
    const result = make({ balanceKobo: 25_000, spentKobo: 75_000, daysElapsed: 15, periodDays: 30 });
    expect(result.health).toBe('critical');
    expect(result.pctSpent).toBeCloseTo(0.75, 2);
  });

  it('critical takes priority over warning', () => {
    // 80% spent, 5% elapsed → both critical AND warning conditions true → critical wins
    const result = make({ balanceKobo: 20_000, spentKobo: 80_000, daysElapsed: 1, periodDays: 30 });
    expect(result.health).toBe('critical');
  });

  it('healthy when balance is zero and nothing spent', () => {
    const result = make({ balanceKobo: 0, spentKobo: 0, daysElapsed: 0 });
    expect(result.health).toBe('healthy');
    expect(result.pctSpent).toBe(0);
  });

  it('suggestedDailySpendKobo is set for warning expenses', () => {
    const result = make({ balanceKobo: 30_000, spentKobo: 40_000, daysElapsed: 3, periodDays: 30 });
    expect(result.health).toBe('warning');
    expect(result.suggestedDailySpendKobo).not.toBeNull();
    expect(result.suggestedDailySpendKobo! > BigInt(0)).toBe(true);
  });

  it('suggestedDailySpendKobo is null for healthy and critical expenses', () => {
    const healthy = make({ balanceKobo: 70_000, spentKobo: 30_000, daysElapsed: 9 });
    expect(healthy.suggestedDailySpendKobo).toBeNull();

    const critical = make({ balanceKobo: 25_000, spentKobo: 75_000, daysElapsed: 15 });
    expect(critical.suggestedDailySpendKobo).toBeNull();
  });

  it('pctElapsed clamps to 1.0 when past period end', () => {
    // 40 days into a 30-day period
    const result = make({ balanceKobo: 50_000, spentKobo: 10_000, daysElapsed: 40, periodDays: 30 });
    expect(result.pctElapsed).toBe(1);
  });
});
