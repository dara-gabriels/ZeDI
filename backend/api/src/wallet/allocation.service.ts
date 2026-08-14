import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AllocationService {
  private readonly logger = new Logger(AllocationService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Allocate funds from wallet's unallocated pool → expense envelope.
   * §2.1: the only path from wallet to expense.
   * §2.15: balance writes are always accompanied by ledger entries in the same transaction.
   */
  async allocate(
    userId: string,
    expenseId: string,
    amountKobo: bigint,
    idempotencyKey: string,
  ): Promise<void> {
    if (amountKobo <= BigInt(0)) {
      throw new BadRequestException('Allocation amount must be greater than zero.');
    }

    const [wallet, expense] = await Promise.all([
      this.prisma.wallet.findUnique({ where: { userId } }),
      this.prisma.expense.findFirst({ where: { id: expenseId, userId } }),
    ]);

    if (!wallet) throw new NotFoundException('Wallet not found.');
    if (!expense) throw new NotFoundException('Expense not found.');
    if (expense.status === 'PAUSED') {
      throw new BadRequestException('Cannot allocate to a paused expense.');
    }

    // NOTE: we intentionally do NOT gate on `wallet.unallocatedKobo` here.
    // That read is stale the instant another request runs concurrently.
    // The real check happens inside the transaction below as a single
    // conditional UPDATE, so the check and the write can never race.

    const [walletAccount, expenseAccount] = await Promise.all([
      this.prisma.ledgerAccount.findUnique({
        where: { type_referenceId: { type: 'wallet_unallocated', referenceId: wallet.id } },
      }),
      this.prisma.ledgerAccount.findUnique({
        where: { type_referenceId: { type: 'expense', referenceId: expenseId } },
      }),
    ]);

    if (!walletAccount) throw new NotFoundException('Wallet ledger account not found.');
    if (!expenseAccount) throw new NotFoundException('Expense ledger account not found.');

    await this.prisma.$transaction(async (tx) => {
      // Idempotency: check if this key has already been processed
      const existing = await tx.ledgerTransaction.findUnique({
        where: { idempotencyKey },
      });
      if (existing) {
        this.logger.warn(`Duplicate allocation key ${idempotencyKey} — skipping`);
        return;
      }

      // ── Atomic check-and-decrement ──────────────────────────────────────
      // A plain `decrement` here would race: two concurrent allocations can
      // both read a sufficient balance, both pass a separate `if` check, and
      // both decrement — driving unallocatedKobo negative. Folding the
      // sufficiency check into the WHERE clause makes it one atomic
      // operation at the database level: only one concurrent caller can
      // ever see rowCount === 1 for a given balance.
      const updated: number = await tx.$executeRaw`
        UPDATE wallets
        SET unallocated_kobo = unallocated_kobo - ${amountKobo}
        WHERE id = ${wallet.id} AND unallocated_kobo >= ${amountKobo}
      `;
      if (updated === 0) {
        throw new BadRequestException(
          `Insufficient unallocated balance for this allocation.`,
        );
      }

      const ledgerTx = await tx.ledgerTransaction.create({
        data: {
          userId,
          type: 'allocation',
          idempotencyKey,
          description: `Allocate to ${expense.name}`,
        },
      });

      // Wallet unallocated DEBIT, Expense CREDIT
      await tx.ledgerEntry.createMany({
        data: [
          {
            ledgerTransactionId: ledgerTx.id,
            accountId: walletAccount.id,
            direction: 'DEBIT',
            amountKobo,
          },
          {
            ledgerTransactionId: ledgerTx.id,
            accountId: expenseAccount.id,
            direction: 'CREDIT',
            amountKobo,
          },
        ],
      });

      // Expense is only ever credited here, never debited, so a plain
      // increment is safe — there's no "insufficient balance" direction
      // to race on.
      await tx.expense.update({
        where: { id: expenseId },
        data: { balanceKobo: { increment: amountKobo } },
      });
    });

    this.logger.log(
      `Allocated ₦${Number(amountKobo) / 100} from wallet to expense ${expenseId} for user ${userId}`,
    );
  }

  /**
   * Return funds from an expense envelope back to wallet's unallocated pool.
   * Only the remaining balance (not already spent) can be deallocated.
   */
  async deallocate(
    userId: string,
    expenseId: string,
    amountKobo: bigint,
    idempotencyKey: string,
  ): Promise<void> {
    if (amountKobo <= BigInt(0)) {
      throw new BadRequestException('Deallocation amount must be greater than zero.');
    }

    const [wallet, expense] = await Promise.all([
      this.prisma.wallet.findUnique({ where: { userId } }),
      this.prisma.expense.findFirst({ where: { id: expenseId, userId } }),
    ]);

    if (!wallet) throw new NotFoundException('Wallet not found.');
    if (!expense) throw new NotFoundException('Expense not found.');

    // Same rationale as allocate(): no pre-check here. The sufficiency
    // check is folded into the atomic UPDATE inside the transaction below.

    const [walletAccount, expenseAccount] = await Promise.all([
      this.prisma.ledgerAccount.findUnique({
        where: { type_referenceId: { type: 'wallet_unallocated', referenceId: wallet.id } },
      }),
      this.prisma.ledgerAccount.findUnique({
        where: { type_referenceId: { type: 'expense', referenceId: expenseId } },
      }),
    ]);

    if (!walletAccount) throw new NotFoundException('Wallet ledger account not found.');
    if (!expenseAccount) throw new NotFoundException('Expense ledger account not found.');

    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.ledgerTransaction.findUnique({ where: { idempotencyKey } });
      if (existing) {
        this.logger.warn(`Duplicate deallocation key ${idempotencyKey} — skipping`);
        return;
      }

      // ── Atomic check-and-decrement (see allocate() for full rationale) ──
      const updated: number = await tx.$executeRaw`
        UPDATE expenses
        SET balance_kobo = balance_kobo - ${amountKobo}
        WHERE id = ${expenseId} AND balance_kobo >= ${amountKobo}
      `;
      if (updated === 0) {
        throw new BadRequestException(
          `Expense has insufficient balance to deallocate ₦${(Number(amountKobo) / 100).toFixed(2)}.`,
        );
      }

      const ledgerTx = await tx.ledgerTransaction.create({
        data: {
          userId,
          type: 'allocation',
          idempotencyKey,
          description: `Deallocate from ${expense.name}`,
        },
      });

      // Expense DEBIT, Wallet unallocated CREDIT
      await tx.ledgerEntry.createMany({
        data: [
          {
            ledgerTransactionId: ledgerTx.id,
            accountId: expenseAccount.id,
            direction: 'DEBIT',
            amountKobo,
          },
          {
            ledgerTransactionId: ledgerTx.id,
            accountId: walletAccount.id,
            direction: 'CREDIT',
            amountKobo,
          },
        ],
      });

      // Wallet is only ever credited here — safe as a plain increment.
      await tx.wallet.update({
        where: { id: wallet.id },
        data: { unallocatedKobo: { increment: amountKobo } },
      });
    });
  }
}
