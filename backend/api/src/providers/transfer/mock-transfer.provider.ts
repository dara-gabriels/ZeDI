import { Injectable } from '@nestjs/common';
import type { TransferAdapter, TransferRequest, TransferResult } from './transfer.adapter';

@Injectable()
export class MockTransferProvider implements TransferAdapter {
  async initiate(req: TransferRequest): Promise<TransferResult> {
    if (process.env['NODE_ENV'] === 'production') {
      throw new Error('MockTransferProvider must not be used in production.');
    }

    await new Promise((r) => setTimeout(r, 200));

    return {
      providerRef: `mock_transfer_${req.reference}`,
      status: 'success',
    };
  }
}
