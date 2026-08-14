import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  BillsAdapter,
  BillCategory,
  CustomerValidationResult,
  BillPaymentRequest,
  BillPaymentResult,
} from './bills.adapter';
import {
  detectNetwork,
  VTPASS_SERVICE_IDS,
  VTPASS_AIRTIME_SERVICE_IDS,
  VTPASS_DATA_SERVICE_IDS,
  VTPASS_CABLE_SERVICE_IDS,
} from './biller-codes';

/**
 * Standalone VTpass implementation of BillsAdapter — deliberately separate
 * from FlutterwaveBillsProvider (which already uses VTpass internally, but
 * ONLY for betting) rather than refactored out of it. Two reasons:
 *   1. Not touching FlutterwaveBillsProvider's working, already-live betting
 *      path avoids any risk of regressing it while building this.
 *   2. This class needs to stand on its own as the `secondary` in
 *      FailoverBillsProvider, independently testable.
 *
 * Covers airtime, data, and cable (see biller-codes.ts for which specific
 * networks/cable providers are mapped and why electricity/streaming aren't
 * included here). `pay()`/`validateCustomer()` throw BillCategoryUnsupportedError
 * for anything outside that coverage — callers (FailoverBillsProvider) are
 * expected to check category support before calling this, but the error
 * exists so a direct/standalone use of this class fails loudly rather than
 * silently doing the wrong thing.
 */
export class BillCategoryUnsupportedError extends Error {
  constructor(category: BillCategory) {
    super(`VTpass provider does not have a verified serviceID mapping for category "${category}".`);
    this.name = 'BillCategoryUnsupportedError';
  }
}

@Injectable()
export class VTpassBillsProvider implements BillsAdapter {
  private readonly logger = new Logger(VTpassBillsProvider.name);
  private readonly apiKey: string;
  private readonly secretKey: string;
  private readonly publicKey: string;
  private readonly baseUrl: string;

  constructor(config: ConfigService) {
    this.apiKey = config.get<string>('VTPASS_API_KEY') ?? '';
    this.secretKey = config.get<string>('VTPASS_SECRET_KEY') ?? this.apiKey;
    this.publicKey = config.get<string>('VTPASS_PUBLIC_KEY') ?? '';
    this.baseUrl = config.get<string>('VTPASS_BASE_URL') ?? 'https://vtpass.com/api';
  }

  private resolveServiceId(category: BillCategory, billerCode: string): string {
    if (category === 'betting') return VTPASS_SERVICE_IDS[billerCode] ?? billerCode;
    if (category === 'airtime') return VTPASS_AIRTIME_SERVICE_IDS[billerCode.toUpperCase()] ?? '';
    if (category === 'data') return VTPASS_DATA_SERVICE_IDS[billerCode.toUpperCase()] ?? '';
    if (category === 'cable') return VTPASS_CABLE_SERVICE_IDS[billerCode.toUpperCase()] ?? '';
    return '';
  }

  async validateCustomer(
    category: BillCategory,
    billerCode: string,
    customerId: string,
  ): Promise<CustomerValidationResult> {
    if (category === 'airtime' || category === 'data') {
      const network = detectNetwork(customerId);
      return { customerName: network ? `${network} subscriber` : 'Mobile subscriber' };
    }

    const serviceId = this.resolveServiceId(category, billerCode);
    if (!serviceId) throw new BillCategoryUnsupportedError(category);

    const res = await fetch(`${this.baseUrl}/merchant-verify`, {
      method: 'POST',
      headers: {
        'api-key': this.apiKey,
        'public-key': this.publicKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ billersCode: customerId, serviceID: serviceId }),
    });

    if (!res.ok) {
      this.logger.error(`VTpass customer validation HTTP error: ${res.status}`);
      throw new Error(`VTpass customer validation failed (HTTP ${res.status})`);
    }

    const json = (await res.json()) as {
      code: string;
      content?: { Customer_Name?: string; address?: string };
    };

    if (json.code !== '000' || !json.content) {
      throw new Error(`VTpass customer validation rejected: code ${json.code}`);
    }

    return { customerName: json.content.Customer_Name ?? customerId, address: json.content.address };
  }

  async pay(req: BillPaymentRequest): Promise<BillPaymentResult> {
    const serviceId = this.resolveServiceId(req.category, req.billerCode);
    if (!serviceId) throw new BillCategoryUnsupportedError(req.category);

    const amountNaira = Number(req.amountKobo) / 100;
    const body: Record<string, unknown> = {
      request_id: req.reference,
      serviceID: serviceId,
      amount: amountNaira,
      phone: req.customerId,
    };
    // Data/cable purchases select a specific plan/package via variation_code;
    // airtime doesn't take one (confirmed against the MTN Airtime VTU API
    // example — payload is just request_id/serviceID/amount/phone).
    if (req.category === 'data' || req.category === 'cable') {
      body.billersCode = req.customerId;
      if (req.planCode) body.variation_code = req.planCode;
    }

    const res = await fetch(`${this.baseUrl}/pay`, {
      method: 'POST',
      headers: {
        'api-key': this.apiKey,
        'secret-key': this.secretKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      this.logger.error(`VTpass payment HTTP error: ${res.status}`);
      throw new Error(`VTpass payment failed (HTTP ${res.status})`);
    }

    const json = (await res.json()) as {
      code: string;
      response_description: string;
      content?: { transactions?: { transactionId?: string; status?: string } };
    };

    if (json.code !== '000') {
      this.logger.error(`VTpass payment rejected: ${json.response_description}`);
      return { providerRef: req.reference, status: 'failed', message: json.response_description };
    }

    const providerRef = json.content?.transactions?.transactionId ?? req.reference;
    const txStatus = json.content?.transactions?.status;
    this.logger.log(`VTpass bill paid: ${providerRef} (${txStatus ?? 'unknown status'})`);

    return {
      providerRef,
      // VTpass's "delivered" maps to our success; anything else (e.g.
      // "pending", "initiated") is treated as pending rather than assumed
      // successful.
      status: txStatus === 'delivered' ? 'success' : 'pending',
    };
  }
}
