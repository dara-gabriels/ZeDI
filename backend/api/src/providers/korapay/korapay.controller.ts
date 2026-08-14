import {
  Controller,
  Post,
  Req,
  Res,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'crypto';
import type { FastifyRequest, FastifyReply } from 'fastify';
import { WalletService } from '../../wallet/wallet.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AgentAutomationQueue } from '../../agent/agent-automation-queue.service';

interface KorapayVirtualAccountCredit {
  event: 'virtual_account.credit';
  data: {
    reference: string;
    amount: number; // in naira
    currency: string;
    virtual_account: {
      account_number: string;
      account_name: string;
      bank_code: string;
      bank_name: string;
    };
    customer: {
      email?: string;
      name?: string;
    };
    status: string;
  };
}

@Controller('webhooks')
export class KorapayWebhookController {
  private readonly logger = new Logger(KorapayWebhookController.name);
  private readonly korapaySecret: string;

  constructor(
    private readonly config: ConfigService,
    private readonly walletService: WalletService,
    private readonly prisma: PrismaService,
    private readonly agentAutomation: AgentAutomationQueue,
  ) {
    this.korapaySecret = this.config.get<string>('KORAPAY_SECRET_KEY') ?? '';
  }

  @Post('korapay')
  @HttpCode(HttpStatus.OK)
  async handleKorapay(
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    // Verify HMAC-SHA256 signature
    const signature = (req.headers as Record<string, string>)['x-korapay-signature'];
    const rawBody = JSON.stringify(req.body);

    if (!this.verifySignature(rawBody, signature)) {
      this.logger.warn('Korapay webhook: invalid signature');
      reply.status(HttpStatus.UNAUTHORIZED).send({ message: 'Invalid signature.' });
      return;
    }

    const payload = req.body as { event: string; data: unknown };

    if (payload.event === 'virtual_account.credit') {
      await this.handleVirtualAccountCredit(payload as KorapayVirtualAccountCredit);
    }
    
    // Acknowledge other events
    reply.send({ status: 'received' });
  }

  private async handleVirtualAccountCredit(payload: KorapayVirtualAccountCredit): Promise<void> {
    const { reference, amount, currency, virtual_account } = payload.data;

    if (currency !== 'NGN') {
      this.logger.warn(`Non-NGN deposit ignored: ${currency}`);
      return;
    }

    // Convert amount to kobo
    const amountKobo = Math.round(amount * 100);

    // Find user by virtual account number
    const virtualAccount = await this.prisma.virtualAccount.findFirst({
      where: {
        accountNumber: virtual_account.account_number,
        active: true,
      },
      include: { user: { select: { id: true, email: true } } },
    });

    const user = virtualAccount?.user;

    if (!user) {
      this.logger.warn(`VA credit for unknown account: ${virtual_account.account_number}`);
      return;
    }

    // Credit user's wallet
    await this.walletService.creditFromInboundTransfer(
      user.id,
      BigInt(amountKobo),
      reference,
      `Bank transfer to ${virtual_account.bank_name} — ref ${reference}`,
    );

    // Trigger agent automation — enqueued, not called directly (see
    // AgentAutomationQueue / docs/rebuild-plan/13-PHASE-3-WORKER-API-SPLIT.md).
    try {
      await this.agentAutomation.enqueueInboundDeposit(user.id, BigInt(amountKobo));
    } catch (err) {
      this.logger.error(`Failed to enqueue agent automation for Korapay deposit: ${(err as Error).message}`);
    }

    this.logger.log(`Korapay VA credit processed: ${reference} — ₦${amount}`);
  }

  private verifySignature(body: string, signature: string | undefined): boolean {
    if (!signature || !this.korapaySecret) return false;
    
    const expected = createHmac('sha256', this.korapaySecret)
      .update(body)
      .digest('hex');
    
    try {
      return expected === signature;
    } catch {
      return false;
    }
  }
}
