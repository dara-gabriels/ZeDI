import { Injectable, Logger } from '@nestjs/common';
import { FlutterwaveBillsProvider } from './flutterwave-bills.provider';
import { VTpassBillsProvider } from './vtpass-bills.provider';
import { SAFE_BILLS_FAILOVER_CATEGORIES } from './biller-codes';
import type {
  BillsAdapter,
  BillCategory,
  CustomerValidationResult,
  BillPaymentRequest,
  BillPaymentResult,
} from './bills.adapter';

/**
 * Wraps Flutterwave (primary) and VTpass (secondary) with the same
 * throw-vs-return-failed failover policy as FailoverTransferProvider — see
 * that file's doc comment for the full rationale, repeated briefly here:
 * only fail over when the primary THROWS (provider/network failure), never
 * when it returns a clean `{ status: 'failed' }` (business rejection that
 * would fail identically on the second provider).
 *
 * Additional constraint specific to bills: failover is further scoped to
 * SAFE_BILLS_FAILOVER_CATEGORIES (airtime, data, cable). Electricity and
 * streaming are excluded because VTpass's exact per-DISCO/per-service
 * serviceID slugs weren't verified against a live example during this
 * rebuild — see biller-codes.ts. For those categories this provider simply
 * re-throws the primary's error with no fallback attempt, which is exactly
 * today's (pre-failover) behavior — nothing gets worse, the safety margin
 * just doesn't extend to categories that aren't confidently mapped yet.
 */
@Injectable()
export class FailoverBillsProvider implements BillsAdapter {
  private readonly logger = new Logger(FailoverBillsProvider.name);

  constructor(
    private readonly primary: FlutterwaveBillsProvider,
    private readonly secondary: VTpassBillsProvider,
  ) {}

  async validateCustomer(
    category: BillCategory,
    billerCode: string,
    customerId: string,
  ): Promise<CustomerValidationResult> {
    try {
      return await this.primary.validateCustomer(category, billerCode, customerId);
    } catch (err) {
      if (!SAFE_BILLS_FAILOVER_CATEGORIES.has(category)) throw err;
      this.logger.warn(
        `Primary bills provider threw validating ${category}/${billerCode}, falling back to VTpass: ${(err as Error).message}`,
      );
      return this.secondary.validateCustomer(category, billerCode, customerId);
    }
  }

  async pay(req: BillPaymentRequest): Promise<BillPaymentResult> {
    try {
      return await this.primary.pay(req);
    } catch (primaryErr) {
      if (!SAFE_BILLS_FAILOVER_CATEGORIES.has(req.category)) throw primaryErr;

      this.logger.warn(
        `Primary bills provider (Flutterwave) threw for ${req.reference} (${req.category}), falling back to VTpass: ${(primaryErr as Error).message}`,
      );
      try {
        const result = await this.secondary.pay(req);
        this.logger.log(`VTpass fallback succeeded for ${req.reference} (status: ${result.status})`);
        return result;
      } catch (secondaryErr) {
        this.logger.error(
          `Both bills providers failed for ${req.reference}. Primary: ${(primaryErr as Error).message}. Secondary: ${(secondaryErr as Error).message}`,
        );
        throw primaryErr;
      }
    }
  }
}
