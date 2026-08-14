import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { TransferAdapter, TransferRequest, TransferResult } from './transfer.adapter';

@Injectable()
export class PaystackTransferProvider implements TransferAdapter {
  private readonly logger = new Logger(PaystackTransferProvider.name);
  private readonly secretKey: string;

  constructor(config: ConfigService) {
    this.secretKey = config.get<string>('PAYSTACK_SECRET_KEY') ?? '';
  }

  async initiate(req: TransferRequest): Promise<TransferResult> {
    // Step 1: create a transfer recipient
    const recipientRes = await fetch('https://api.paystack.co/transferrecipient', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: 'nuban',
        name: req.accountName,
        account_number: req.accountNumber,
        bank_code: req.bankCode,
        currency: 'NGN',
      }),
    });

    const recipientJson = await recipientRes.json() as {
      status: boolean;
      data: { recipient_code: string };
    };

    if (!recipientJson.status) {
      throw new Error(`Failed to create transfer recipient: ${JSON.stringify(recipientJson)}`);
    }

    // Step 2: initiate the transfer (amount in kobo)
    const transferRes = await fetch('https://api.paystack.co/transfer', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        source: 'balance',
        amount: Number(req.amountKobo), // Paystack expects kobo
        recipient: recipientJson.data.recipient_code,
        reason: req.narration,
        reference: req.reference,
      }),
    });

    const transferJson = await transferRes.json() as {
      status: boolean;
      message: string;
      data: { transfer_code: string; status: string };
    };

    if (!transferJson.status) {
      this.logger.error(`Transfer failed: ${transferJson.message}`);
      return { providerRef: req.reference, status: 'failed', message: transferJson.message };
    }

    this.logger.log(`Transfer initiated: ${transferJson.data.transfer_code}`);

    return {
      providerRef: transferJson.data.transfer_code,
      status: transferJson.data.status === 'success' ? 'success' : 'pending',
    };
  }
}
