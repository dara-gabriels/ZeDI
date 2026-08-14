import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NameEnquiryAdapter, NameEnquiryResult } from './name-enquiry.adapter';

interface PaystackVerifyResponse {
  status: boolean;
  message: string;
  data: {
    account_number: string;
    account_name: string;
    bank_id: number;
  };
}

@Injectable()
export class PaystackNameEnquiryProvider implements NameEnquiryAdapter {
  private readonly logger = new Logger(PaystackNameEnquiryProvider.name);
  private readonly secretKey: string;

  constructor(config: ConfigService) {
    this.secretKey = config.get<string>('PAYSTACK_SECRET_KEY') ?? '';
  }

  async resolve(accountNumber: string, bankCode: string): Promise<NameEnquiryResult> {
    const url = `https://api.paystack.co/bank/resolve?account_number=${accountNumber}&bank_code=${bankCode}`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${this.secretKey}` },
    });

    const json = await res.json() as PaystackVerifyResponse;

    if (!json.status || !json.data?.account_name) {
      this.logger.warn(`Name enquiry failed for ${accountNumber}@${bankCode}: ${json.message}`);
      throw new Error(`Name enquiry failed: ${json.message ?? 'unknown error'}`);
    }

    return {
      accountName: json.data.account_name,
      accountNumber: json.data.account_number,
      bankCode,
      confidence: 1.0, // Paystack returns verified names only
    };
  }
}
