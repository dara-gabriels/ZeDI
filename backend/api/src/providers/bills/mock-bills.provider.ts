import { Injectable } from '@nestjs/common';
import type {
  BillsAdapter,
  BillCategory,
  CustomerValidationResult,
  BillPaymentRequest,
  BillPaymentResult,
} from './bills.adapter';

@Injectable()
export class MockBillsProvider implements BillsAdapter {
  async validateCustomer(
    _category: BillCategory,
    _billerCode: string,
    customerId: string,
  ): Promise<CustomerValidationResult> {
    if (process.env['NODE_ENV'] === 'production') {
      throw new Error('MockBillsProvider must not be used in production.');
    }
    await new Promise((r) => setTimeout(r, 150));
    return { customerName: `Mock Customer (${customerId})`, address: '1 Test Street, Lagos' };
  }

  async pay(req: BillPaymentRequest): Promise<BillPaymentResult> {
    if (process.env['NODE_ENV'] === 'production') {
      throw new Error('MockBillsProvider must not be used in production.');
    }
    await new Promise((r) => setTimeout(r, 200));
    return {
      providerRef: `mock_bill_${req.reference}`,
      status: 'success',
    };
  }
}
