import { describe, it, expect } from 'vitest';
import {
  assertBalanced,
  buildAllocationEntries,
  buildSpendEntries,
  buildSuspenseSettlementEntries,
  buildReversalEntries,
  type LedgerTransaction,
} from './index';

describe('assertBalanced', () => {
  it('passes a balanced debit/credit pair', () => {
    const tx: LedgerTransaction = {
      txId: 'tx-1',
      entries: [
        { accountType: 'wallet_unallocated', accountRefId: 'w-1', direction: 'credit', amountKobo: 1000n, currency: 'NGN' },
        { accountType: 'expense', accountRefId: 'e-1', direction: 'debit', amountKobo: 1000n, currency: 'NGN' },
      ],
    };
    expect(() => assertBalanced(tx)).not.toThrow();
  });

  it('throws on an unbalanced transaction', () => {
    const tx: LedgerTransaction = {
      txId: 'tx-bad',
      entries: [
        { accountType: 'wallet_unallocated', accountRefId: 'w-1', direction: 'credit', amountKobo: 1000n, currency: 'NGN' },
        { accountType: 'expense', accountRefId: 'e-1', direction: 'debit', amountKobo: 999n, currency: 'NGN' },
      ],
    };
    expect(() => assertBalanced(tx)).toThrow('unbalanced');
  });
});

describe('buildAllocationEntries', () => {
  it('produces balanced debit/credit pair', () => {
    const tx = buildAllocationEntries('tx-1', 'wallet-1', 'expense-1', 5000n);
    expect(tx.entries).toHaveLength(2);
    expect(tx.entries[0].direction).toBe('credit');
    expect(tx.entries[0].accountType).toBe('wallet_unallocated');
    expect(tx.entries[1].direction).toBe('debit');
    expect(tx.entries[1].accountType).toBe('expense');
    expect(tx.entries[0].amountKobo).toBe(5000n);
    expect(tx.entries[1].amountKobo).toBe(5000n);
  });
});

describe('buildSpendEntries', () => {
  it('debits expense and credits suspense', () => {
    const tx = buildSpendEntries('tx-2', 'expense-1', 'suspense-1', 2500n);
    const expenseEntry = tx.entries.find((e) => e.accountType === 'expense')!;
    const suspenseEntry = tx.entries.find((e) => e.accountType === 'provider_suspense')!;
    expect(expenseEntry.direction).toBe('credit');
    expect(suspenseEntry.direction).toBe('debit');
    expect(expenseEntry.amountKobo).toBe(2500n);
  });
});

describe('buildReversalEntries', () => {
  it('mirrors the original entries with flipped directions', () => {
    const original = buildAllocationEntries('tx-3', 'wallet-1', 'expense-1', 1000n);
    const reversal = buildReversalEntries('tx-3-rev', original);
    expect(reversal.entries[0].direction).toBe('debit');
    expect(reversal.entries[1].direction).toBe('credit');
    expect(() => assertBalanced(reversal)).not.toThrow();
  });
});

describe('buildSuspenseSettlementEntries', () => {
  it('settles suspense to external bank and is balanced', () => {
    const tx = buildSuspenseSettlementEntries('tx-4', 'suspense-1', 'ext-bank-1', 2500n);
    expect(() => assertBalanced(tx)).not.toThrow();
    expect(tx.entries.find((e) => e.accountType === 'provider_suspense')!.direction).toBe('credit');
    expect(tx.entries.find((e) => e.accountType === 'external_bank')!.direction).toBe('debit');
  });
});
