import type { Kobo } from './money';

export type TransactionKind =
  | 'funding'
  | 'allocation'
  | 'spend'
  | 'bill_payment'
  | 'savings_contribution'
  | 'maturity_payout'
  | 'reversal'
  | 'reward_redemption'
  | 'tree_allocation'
  | 'referral_commission';

export type TransactionStatus = 'pending' | 'success' | 'failed' | 'reversed';

export interface TransactionDTO {
  id: string;
  txId: string;
  kind: TransactionKind;
  status: TransactionStatus;
  amountKobo: Kobo;
  expenseId?: string;
  expenseName?: string;
  description: string;
  idempotencyKey: string;
  createdAt: string;
  completedAt?: string;
}
