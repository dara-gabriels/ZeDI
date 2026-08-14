import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { VirtualAccountAdapter, ProvisionedAccount } from './virtual-account.adapter';

interface PaystackDvaResponse {
  status: boolean;
  message: string;
  data: {
    bank: { name: string; id: number; slug: string };
    account_name: string;
    account_number: string;
    assigned: boolean;
    currency: string;
    metadata: unknown;
    rt?: { reference?: string };
    id?: number;
  };
}

@Injectable()
export class PaystackDvaProvider implements VirtualAccountAdapter {
  private readonly logger = new Logger(PaystackDvaProvider.name);
  private readonly secretKey: string;
  private readonly preferredBankSlug: string;

  constructor(config: ConfigService) {
    this.secretKey = config.get<string>('PAYSTACK_SECRET_KEY') ?? '';
    this.preferredBankSlug = config.get<string>('PAYSTACK_DVA_BANK') ?? 'wema-bank';
  }

  async provision(
    userId: string,
    email: string,
    phone: string,
    name: string,
  ): Promise<ProvisionedAccount> {
    // Step 1: create / fetch the Paystack customer
    const customerRes = await fetch('https://api.paystack.co/customer', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        phone,
        first_name: name.split(' ')[0],
        last_name: name.split(' ').slice(1).join(' ') || '-',
        metadata: { userId },
      }),
    });

    const customerJson = await customerRes.json() as { status: boolean; data: { customer_code: string } };
    if (!customerJson.status) {
      // Customer may already exist — look it up
      const lookupRes = await fetch(`https://api.paystack.co/customer/${encodeURIComponent(email)}`, {
        headers: { Authorization: `Bearer ${this.secretKey}` },
      });
      const lookupJson = await lookupRes.json() as { status: boolean; data: { customer_code: string } };
      if (!lookupJson.status) {
        throw new Error(`Paystack customer creation failed: ${JSON.stringify(customerJson)}`);
      }
      customerJson.data = lookupJson.data;
    }

    const customerCode = customerJson.data.customer_code;

    // Step 2: assign a dedicated virtual account
    const dvaRes = await fetch('https://api.paystack.co/dedicated_account', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        customer: customerCode,
        preferred_bank: this.preferredBankSlug,
      }),
    });

    const dvaJson = await dvaRes.json() as PaystackDvaResponse;
    if (!dvaJson.status) {
      throw new Error(`Paystack DVA provisioning failed: ${JSON.stringify(dvaJson)}`);
    }

    this.logger.log(`DVA provisioned for user ${userId}: ${dvaJson.data.account_number}`);

    return {
      accountNumber: dvaJson.data.account_number,
      bankName: dvaJson.data.bank.name,
      bankCode: String(dvaJson.data.bank.id),
      providerRef: String(dvaJson.data.id ?? customerCode),
    };
  }
}
