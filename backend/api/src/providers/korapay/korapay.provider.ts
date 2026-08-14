import crypto from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface VirtualAccountRequest {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
}

export interface VirtualAccountResponse {
  accountNumber: string;
  accountName: string;
  bankName: string;
  bankCode: string;
  reference: string;
}

export interface TransferRequest {
  amount: number; // in kobo
  recipientAccount: string;
  recipientBankCode: string;
  recipientName?: string;
  narration: string;
  reference: string;
}

export interface TransferResponse {
  status: 'success' | 'pending' | 'failed';
  reference: string;
  providerRef?: string;
  message?: string;
}

@Injectable()
export class KorapayProvider {
  private readonly logger = new Logger(KorapayProvider.name);
  private readonly publicKey: string;
  private readonly secretKey: string;
  private readonly encryptionKey: string;
  private readonly baseUrl = 'https://api.korapay.com/merchant/api/v1';

  constructor(config: ConfigService) {
    this.publicKey = config.get<string>('KORAPAY_PUBLIC_KEY') ?? '';
    this.secretKey = config.get<string>('KORAPAY_SECRET_KEY') ?? '';
    this.encryptionKey = config.get<string>('KORAPAY_ENCRYPTION_KEY') ?? '';
  }

  // Create a virtual account for a user
  async createVirtualAccount(req: VirtualAccountRequest): Promise<VirtualAccountResponse> {
    const body = {
      reference: `zedi_va_${req.userId}_${Date.now()}`,
      customer: {
        name: `${req.firstName} ${req.lastName}`,
        email: req.email,
      },
    };

    const res = await fetch(`${this.baseUrl}/virtual-bank-account`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const json = await res.json() as {
      status: boolean;
      message: string;
      data?: {
        account_number: string;
        account_name: string;
        bank_name: string;
        bank_code: string;
        reference: string;
      };
    };

    if (!json.status || !json.data) {
      this.logger.error(`Korapay VA creation failed: ${json.message}`);
      throw new Error(`Virtual account creation failed: ${json.message}`);
    }

    this.logger.log(`Korapay VA created: ${json.data.account_number}`);
    return {
      accountNumber: json.data.account_number,
      accountName: json.data.account_name,
      bankName: json.data.bank_name,
      bankCode: json.data.bank_code,
      reference: json.data.reference,
    };
  }

  // Initiate a transfer (payout)
  async initiateTransfer(req: TransferRequest): Promise<TransferResponse> {
    const body = {
      reference: req.reference,
      amount: req.amount / 100, // Korapay expects amount in naira
      currency: 'NGN',
      bank_account: {
        account_number: req.recipientAccount,
        bank_code: req.recipientBankCode,
      },
      narration: req.narration,
      customer: {
        name: req.recipientName || 'ZeDI User',
        email: 'support@zedi.ng',
      },
    };

    const res = await fetch(`${this.baseUrl}/transfers`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const json = await res.json() as {
      status: boolean;
      message: string;
      data?: {
        reference: string;
        status: string;
      };
    };

    if (!json.status) {
      this.logger.error(`Korapay transfer failed: ${json.message}`);
      return {
        status: 'failed',
        reference: req.reference,
        message: json.message,
      };
    }

    this.logger.log(`Korapay transfer initiated: ${json.data?.reference}`);
    return {
      status: json.data?.status === 'success' ? 'success' : 'pending',
      reference: req.reference,
      providerRef: json.data?.reference,
    };
  }

  // Verify webhook signature
  verifyWebhookSignature(payload: string, signature: string): boolean {
    if (!signature || !this.secretKey) return false;
    
    const expected = crypto
      .createHmac('sha256', this.secretKey)
      .update(payload)
      .digest('hex');
    
    try {
      return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
    } catch {
      return false;
    }
  }
}
