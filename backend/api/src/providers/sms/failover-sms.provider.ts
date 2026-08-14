import { Injectable, Logger } from '@nestjs/common';
import { TermiiProvider } from './termii.provider';
import { SendchampProvider } from './sendchamp.provider';
import type { SmsAdapter } from './sms.adapter';

/**
 * Wraps Termii (primary) and Sendchamp (secondary). Simpler than
 * FailoverTransferProvider/FailoverBillsProvider/FailoverNinProvider: those
 * distinguish "primary threw" (retry) from "primary returned a clean
 * business-rejection result" (don't retry) because their result types carry
 * a status/valid field. SmsAdapter.sendOtp only ever returns a reference or
 * throws — there's no clean-rejection shape to preserve — so any failure
 * from the primary is treated as retryable here. This is also the right
 * call for the actual failure mode: single-provider OTP delivery lag on
 * specific telco/provider combinations (the documented Nigeria-market
 * reason for this failover existing at all — see
 * docs/rebuild-plan/03-PHASE-2-NIGERIA-RESILIENCE.md) is exactly the kind
 * of failure a second provider is meant to route around, not a business
 * rejection that would recur identically.
 */
@Injectable()
export class FailoverSmsProvider implements SmsAdapter {
  private readonly logger = new Logger(FailoverSmsProvider.name);

  constructor(
    private readonly primary: TermiiProvider,
    private readonly secondary: SendchampProvider,
  ) {}

  async sendOtp(phone: string, code: string): Promise<{ reference: string }> {
    try {
      return await this.primary.sendOtp(phone, code);
    } catch (primaryErr) {
      this.logger.warn(
        `Primary SMS provider (Termii) threw, falling back to Sendchamp: ${(primaryErr as Error).message}`,
      );
      try {
        const result = await this.secondary.sendOtp(phone, code);
        this.logger.log(`Sendchamp fallback succeeded, ref: ${result.reference}`);
        return result;
      } catch (secondaryErr) {
        this.logger.error(
          `Both SMS providers failed. Primary: ${(primaryErr as Error).message}. Secondary: ${(secondaryErr as Error).message}`,
        );
        throw primaryErr;
      }
    }
  }
}
