import { Injectable } from '@nestjs/common';
import type { NameEnquiryAdapter, NameEnquiryResult } from './name-enquiry.adapter';

@Injectable()
export class MockNameEnquiryProvider implements NameEnquiryAdapter {
  async resolve(accountNumber: string, bankCode: string): Promise<NameEnquiryResult> {
    if (process.env['NODE_ENV'] === 'production') {
      throw new Error('MockNameEnquiryProvider must not be used in production.');
    }

    // Simulate a short network delay
    await new Promise((r) => setTimeout(r, 150));

    return {
      accountName: 'Test Account Holder',
      accountNumber,
      bankCode,
      confidence: 1.0,
    };
  }
}
