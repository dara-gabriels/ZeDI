import {
  Injectable,
  NotFoundException,
  Inject,
  Logger,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { VIRTUAL_ACCOUNT_ADAPTER } from '../providers/virtual-account/virtual-account.adapter';
import type { VirtualAccountAdapter } from '../providers/virtual-account/virtual-account.adapter';

export interface WalletView {
  id: string;
  unallocatedKobo: bigint;
  virtualAccount: {
    accountNumber: string;
    bankName: string;
    bankCode: string;
  } | null;
}

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(VIRTUAL_ACCOUNT_ADAPTER)
    private readonly dvaProvider: VirtualAccountAdapter,
  ) {}

  /** Called during signup — provisions a DVA and creates wallet record. */
  async createForUser(
    userId: string,
    email: string,
    phone: string,
    name: string,
  ): Promise<WalletView> {
    // Idempotency: if wallet already exists, return it
    const existing = await this.prisma.wallet.findUnique({
      where: { userId },
      include: { virtualAccount: true },
    });
    if (existing) {
      return this.toView(existing);
    }

    const account = await this.dvaProvider.provision(userId, email, phone, name);

    const wallet = await this.prisma.$transaction(async (tx) => {
      const va = await tx.virtualAccount.create({
        data: {
          userId,
          accountNumber: account.accountNumber,
          bankName: account.bankName,
          bankCode: account.bankCode,
          provider: 'korapay',
          providerRef: account.providerRef,
        },
      });

      const w = await tx.wallet.create({
        data: {
          userId,
          virtualAccountId: va.id,
          unallocatedKobo: BigInt(0),
        },
        include: { virtualAccount: true },
      });

      // Create ledger account for this wallet's unallocated pool
      await tx.ledgerAccount.create({
        data: {
          userId,
          type: 'wallet_unallocated',
          referenceId: w.id,
        },
      });

      return w;
    });

    return this.toView(wallet);
  }

  async getWallet(userId: string): Promise<WalletView> {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId },
      include: { virtualAccount: true },
    });
    if (!wallet) throw new NotFoundException('Wallet not found.');
    return this.toView(wallet);
  }

  /**
   * Credit wallet from an inbound bank transfer.
   * Idempotent via `reference` — duplicate webhooks are silently ignored.
   */
  async creditFromInboundTransfer(
    userId: string,
    amountKobo: bigint,
    reference: string,
    description: string,
  ): Promise<void> {
    // Idempotency check
    const existing = await this.prisma.processedWebhook.findUnique({
      where: { reference },
    });
    if (existing) {
      this.logger.warn(`Duplicate webhook reference ${reference} — skipping`);
      return;
    }

    const wallet = await this.prisma.wallet.findUnique({ where: { userId } });
    if (!wallet) throw new NotFoundException(`Wallet not found for user ${userId}`);

    const walletAccount = await this.prisma.ledgerAccount.findUnique({
      where: { type_referenceId: { type: 'wallet_unallocated', referenceId: wallet.id } },
    });
    if (!walletAccount) throw new NotFoundException('Ledger account not found for wallet');

    const idempotencyKey = `funding:${reference}`;

    await this.prisma.$transaction(async (tx) => {
      // Mark webhook as processed (prevents double-credit on retry)
      await tx.processedWebhook.create({
        data: { provider: 'paystack', reference, eventType: 'charge.success' },
      });

      // Write ledger transaction + entries
      const ledgerTx = await tx.ledgerTransaction.create({
        data: {
          userId,
          type: 'funding',
          idempotencyKey,
          description,
        },
      });

      // External source → wallet_unallocated CREDIT
      // Convention: funding credits the wallet; debit is from an implicit "external" side
      await tx.ledgerEntry.createMany({
        data: [
          {
            ledgerTransactionId: ledgerTx.id,
            accountId: walletAccount.id,
            direction: 'CREDIT',
            amountKobo,
          },
        ],
      });

      // Update wallet balance
      await tx.wallet.update({
        where: { id: wallet.id },
        data: { unallocatedKobo: { increment: amountKobo } },
      });
    });

    this.logger.log(`Credited ₦${Number(amountKobo) / 100} to user ${userId} (ref: ${reference})`);
  }

  /** Compute a SHA-256 idempotency key from any unique inputs */
  static buildIdempotencyKey(...parts: string[]): string {
    return createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 32);
  }

  private toView(
    wallet: {
      id: string;
      unallocatedKobo: bigint;
      virtualAccount?: { accountNumber: string; bankName: string; bankCode: string } | null;
    },
  ): WalletView {
    return {
      id: wallet.id,
      unallocatedKobo: wallet.unallocatedKobo,
      virtualAccount: wallet.virtualAccount
        ? {
            accountNumber: wallet.virtualAccount.accountNumber,
            bankName: wallet.virtualAccount.bankName,
            bankCode: wallet.virtualAccount.bankCode,
          }
        : null,
    };
  }
}
