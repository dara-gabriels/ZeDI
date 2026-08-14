/**
 * @zedi/ledger
 *
 * Pure double-entry ledger primitives. No I/O, no DB calls.
 * These types and functions describe WHAT to write; the API layer
 * (apps/api) is responsible for writing them inside a DB transaction.
 *
 * Double-entry rule:
 *   Every transaction has ≥ 2 entries whose amounts sum to zero.
 *   debit entries are positive; credit entries are negative.
 *   sum(entries.amount) === 0n for every transaction.
 */

export type AccountType =
  | 'wallet_unallocated'
  | 'expense'
  | 'external_bank'
  | 'provider_suspense'
  | 'rewards_pool';

export type EntryDirection = 'debit' | 'credit';

export interface LedgerEntry {
  accountType: AccountType;
  /** The ID of the specific wallet, expense, etc. */
  accountRefId: string;
  direction: EntryDirection;
  /** Always positive kobo */
  amountKobo: bigint;
  currency: 'NGN';
}

export interface LedgerTransaction {
  txId: string;
  entries: [LedgerEntry, LedgerEntry, ...LedgerEntry[]];
}

/**
 * Validate that a ledger transaction is balanced.
 * Debits are positive, credits are negative in the sum.
 * Throws if unbalanced.
 */
export function assertBalanced(tx: LedgerTransaction): void {
  const sum = tx.entries.reduce((acc, entry) => {
    return acc + (entry.direction === 'debit' ? entry.amountKobo : -entry.amountKobo);
  }, 0n);

  if (sum !== 0n) {
    throw new Error(
      `Ledger transaction ${tx.txId} is unbalanced: net = ${sum} kobo. ` +
        `Every transaction must have entries that sum to zero.`,
    );
  }
}

/**
 * Build the two ledger entries for a wallet→expense allocation.
 * Caller must write these inside a single DB transaction.
 */
export function buildAllocationEntries(
  txId: string,
  walletId: string,
  expenseId: string,
  amountKobo: bigint,
): LedgerTransaction {
  const tx: LedgerTransaction = {
    txId,
    entries: [
      {
        accountType: 'wallet_unallocated',
        accountRefId: walletId,
        direction: 'credit',
        amountKobo,
        currency: 'NGN',
      },
      {
        accountType: 'expense',
        accountRefId: expenseId,
        direction: 'debit',
        amountKobo,
        currency: 'NGN',
      },
    ],
  };
  assertBalanced(tx);
  return tx;
}

/**
 * Build ledger entries for an outbound spend (expense → external bank via provider suspense).
 * Two-step: expense is debited immediately; suspense is settled on webhook.
 */
export function buildSpendEntries(
  txId: string,
  expenseId: string,
  providerSuspenseId: string,
  amountKobo: bigint,
): LedgerTransaction {
  const tx: LedgerTransaction = {
    txId,
    entries: [
      {
        accountType: 'expense',
        accountRefId: expenseId,
        direction: 'credit',
        amountKobo,
        currency: 'NGN',
      },
      {
        accountType: 'provider_suspense',
        accountRefId: providerSuspenseId,
        direction: 'debit',
        amountKobo,
        currency: 'NGN',
      },
    ],
  };
  assertBalanced(tx);
  return tx;
}

/**
 * Build ledger entries to settle a suspense account on successful webhook.
 */
export function buildSuspenseSettlementEntries(
  txId: string,
  providerSuspenseId: string,
  externalBankId: string,
  amountKobo: bigint,
): LedgerTransaction {
  const tx: LedgerTransaction = {
    txId,
    entries: [
      {
        accountType: 'provider_suspense',
        accountRefId: providerSuspenseId,
        direction: 'credit',
        amountKobo,
        currency: 'NGN',
      },
      {
        accountType: 'external_bank',
        accountRefId: externalBankId,
        direction: 'debit',
        amountKobo,
        currency: 'NGN',
      },
    ],
  };
  assertBalanced(tx);
  return tx;
}

/**
 * Build reversal entries (mirror of original, swapping debit/credit).
 */
export function buildReversalEntries(
  reversalTxId: string,
  originalTx: LedgerTransaction,
): LedgerTransaction {
  const tx: LedgerTransaction = {
    txId: reversalTxId,
    entries: originalTx.entries.map((entry) => ({
      ...entry,
      direction: entry.direction === 'debit' ? 'credit' : 'debit',
    })) as [LedgerEntry, LedgerEntry, ...LedgerEntry[]],
  };
  assertBalanced(tx);
  return tx;
}
