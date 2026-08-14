import { Injectable, Logger } from '@nestjs/common';
import { KorapayProvider } from '../korapay';
import type { TransferAdapter, TransferRequest, TransferResult } from './transfer.adapter';

/**
 * Adapts KorapayProvider.initiateTransfer (which has its own request/response
 * shape, shared with the Korapay virtual-account code) to the shared
 * TransferAdapter interface — the same shape PaystackTransferProvider
 * implements. This is what makes Korapay pluggable as a second real transfer
 * provider, e.g. as the fallback in FailoverTransferProvider.
 */
@Injectable()
export class KorapayTransferProvider implements TransferAdapter {
  private readonly logger = new Logger(KorapayTransferProvider.name);

  constructor(private readonly korapay: KorapayProvider) {}

  async initiate(req: TransferRequest): Promise<TransferResult> {
    const response = await this.korapay.initiateTransfer({
      amount: Number(req.amountKobo),
      recipientAccount: req.accountNumber,
      recipientBankCode: req.bankCode,
      recipientName: req.accountName,
      narration: req.narration,
      reference: req.reference,
    });

    this.logger.log(`Korapay transfer ${req.reference}: ${response.status}`);

    return {
      providerRef: response.providerRef ?? response.reference,
      status: response.status,
      message: response.message,
    };
  }
}
