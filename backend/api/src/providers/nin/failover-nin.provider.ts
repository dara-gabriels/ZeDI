import { Injectable, Logger } from '@nestjs/common';
import { DojahProvider } from './dojah.provider';
import { VerifyMeNinProvider } from './verifyme.provider';
import type { NinAdapter, NinLookupResult } from './nin.adapter';

/**
 * Wraps Dojah (primary) and VerifyMe (secondary) with the same
 * throw-vs-clean-result failover policy as FailoverTransferProvider /
 * FailoverBillsProvider: only fail over when the primary THROWS
 * (network/provider failure). A NIN lookup that completes but returns
 * `valid: false` is a legitimate business outcome (the NIN doesn't match
 * any NIMC record, or the person's details don't match) — not a provider
 * failure, and retrying it against a second provider wouldn't change the
 * answer, just add latency and cost for an identical rejection.
 */
@Injectable()
export class FailoverNinProvider implements NinAdapter {
  private readonly logger = new Logger(FailoverNinProvider.name);

  constructor(
    private readonly primary: DojahProvider,
    private readonly secondary: VerifyMeNinProvider,
  ) {}

  async verify(nin: string): Promise<NinLookupResult> {
    try {
      return await this.primary.verify(nin);
    } catch (primaryErr) {
      this.logger.warn(
        `Primary NIN provider (Dojah) threw, falling back to VerifyMe: ${(primaryErr as Error).message}`,
      );
      try {
        const result = await this.secondary.verify(nin);
        this.logger.log(`VerifyMe fallback succeeded (valid: ${result.valid})`);
        return result;
      } catch (secondaryErr) {
        this.logger.error(
          `Both NIN providers failed. Primary: ${(primaryErr as Error).message}. Secondary: ${(secondaryErr as Error).message}`,
        );
        throw primaryErr;
      }
    }
  }
}
