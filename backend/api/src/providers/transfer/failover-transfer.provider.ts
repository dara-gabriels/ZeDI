import { Injectable, Logger } from '@nestjs/common';
import { PaystackTransferProvider } from './paystack-transfer.provider';
import { KorapayTransferProvider } from './korapay-transfer.provider';
import type { TransferAdapter, TransferRequest, TransferResult } from './transfer.adapter';

/**
 * Wraps two real transfer providers with a primary/fallback policy — see
 * docs/rebuild-plan/03-PHASE-2-NIGERIA-RESILIENCE.md for the rationale.
 *
 * Failover trigger: the primary call THROWS (network error, timeout,
 * unexpected non-2xx, or — see the caveat below — a recipient-creation
 * rejection inside PaystackTransferProvider). We do NOT fail over when the
 * primary returns a normal `{ status: 'failed' }` result, because that
 * represents the provider successfully processing the request and rejecting
 * it for a business reason (e.g. invalid account/bank combination) — retrying
 * that on a second provider would almost certainly fail identically, and
 * silently double-attempts a transfer that both providers correctly declined.
 *
 * Known caveat: PaystackTransferProvider currently throws on ANY
 * recipient-creation rejection, including likely-invalid-account cases that
 * are business rejections, not provider outages — so this heuristic isn't
 * perfectly clean today. The fix belongs in PaystackTransferProvider itself
 * (distinguish "the HTTP call failed" from "the API validated the request
 * and said no"), not here; flagged as a follow-up rather than done in this
 * pass to avoid conflating two separable changes.
 */
@Injectable()
export class FailoverTransferProvider implements TransferAdapter {
  private readonly logger = new Logger(FailoverTransferProvider.name);

  constructor(
    private readonly primary: PaystackTransferProvider,
    private readonly secondary: KorapayTransferProvider,
  ) {}

  async initiate(req: TransferRequest): Promise<TransferResult> {
    try {
      return await this.primary.initiate(req);
    } catch (primaryErr) {
      this.logger.warn(
        `Primary transfer provider (Paystack) threw for ${req.reference}, falling back to Korapay: ${(primaryErr as Error).message}`,
      );
      try {
        const result = await this.secondary.initiate(req);
        this.logger.log(`Korapay fallback succeeded for ${req.reference} (status: ${result.status})`);
        return result;
      } catch (secondaryErr) {
        this.logger.error(
          `Both transfer providers failed for ${req.reference}. Primary: ${(primaryErr as Error).message}. Secondary: ${(secondaryErr as Error).message}`,
        );
        // Neither provider could even process the request — this is the one
        // case where the caller (SpendService/BillsService) genuinely can't
        // proceed. Re-throw the ORIGINAL (primary) error, since it's usually
        // the more diagnostically useful one and callers already handle
        // "provider call threw" by leaving the transaction PENDING for the
        // reconciliation job to resolve.
        throw primaryErr;
      }
    }
  }
}
