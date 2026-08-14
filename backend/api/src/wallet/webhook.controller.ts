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
import { createHmac, timingSafeEqual } from 'crypto';
import type { FastifyRequest, FastifyReply } from 'fastify';
import { WalletService } from './wallet.service';
import { PrismaService } from '../prisma/prisma.service';
import { AgentAutomationQueue } from '../agent/agent-automation-queue.service';

interface FastifyRequestWithRawBody extends FastifyRequest {
  rawBody?: string;
}

interface PaystackChargeSuccess {
  event: 'charge.success';
  data: {
    id: number;
    reference: string;
    amount: number; // kobo
    currency: string;
    status: string;
    customer: { email: string };
    metadata?: { userId?: string };
  };
}

@Controller('webhooks')
export class WebhookController {
  private readonly logger = new Logger(WebhookController.name);
  private readonly paystackSecret: string;

  constructor(
    private readonly config: ConfigService,
    private readonly walletService: WalletService,
    private readonly prisma: PrismaService,
    private readonly agentAutomation: AgentAutomationQueue,
  ) {
    this.paystackSecret = this.config.get<string>('PAYSTACK_SECRET_KEY') ?? '';
  }

  @Post('paystack')
  @HttpCode(HttpStatus.OK)
  async handlePaystack(
    @Req() req: FastifyRequestWithRawBody,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    // Verify HMAC-SHA512 signature against the exact bytes Paystack signed —
    // NOT a JSON.stringify() reconstruction of the parsed body, which can
    // legitimately differ in key order/whitespace/escaping. See main.ts for
    // where rawBody is captured.
    const signature = (req.headers as Record<string, string>)['x-paystack-signature'];
    const rawBody = req.rawBody ?? JSON.stringify(req.body);

    if (!this.verifySignature(rawBody, signature)) {
      this.logger.warn('Paystack webhook: invalid signature');
      reply.status(HttpStatus.UNAUTHORIZED).send({ message: 'Invalid signature.' });
      return;
    }

    const payload = req.body as { event: string; data: unknown };

    if (payload.event === 'charge.success') {
      await this.handleChargeSuccess(payload as PaystackChargeSuccess);
    }
    // Other events are acknowledged but not processed in Phase 2
  }

  private async handleChargeSuccess(payload: PaystackChargeSuccess): Promise<void> {
    const { reference, amount, currency, customer, metadata } = payload.data;

    if (currency !== 'NGN') {
      this.logger.warn(`Non-NGN charge ignored: ${currency}`);
      return;
    }

    // Resolve userId from metadata or by looking up the customer email
    let userId = metadata?.userId;
    if (!userId) {
      const user = await this.prisma.user.findUnique({
        where: { email: customer.email },
        select: { id: true },
      });
      if (!user) {
        this.logger.warn(`charge.success for unknown email: ${customer.email}`);
        return;
      }
      userId = user.id;
    }

    await this.walletService.creditFromInboundTransfer(
      userId,
      BigInt(amount), // Paystack amount is already in kobo
      reference,
      `Bank transfer — ref ${reference}`,
    );

    // Trigger agent automation (auto-allocate, notify deposit) — enqueued,
    // not called directly: the actual work now runs in the worker process.
    // Still wrapped in try/catch: even the enqueue call itself (a Redis
    // write) failing should never fail the webhook response, since the
    // money has already been credited by creditFromInboundTransfer above.
    try {
      await this.agentAutomation.enqueueInboundDeposit(userId, BigInt(amount));
    } catch (err) {
      this.logger.error(`Failed to enqueue agent automation for deposit: ${(err as Error).message}`);
    }
  }

  private verifySignature(body: string, signature: string | undefined): boolean {
    if (!signature || !this.paystackSecret) return false;
    const expected = createHmac('sha512', this.paystackSecret)
      .update(body)
      .digest('hex');
    try {
      return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
    } catch {
      return false;
    }
  }
}
