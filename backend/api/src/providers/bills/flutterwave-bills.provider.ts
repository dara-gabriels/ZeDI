import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  BillsAdapter,
  BillCategory,
  CustomerValidationResult,
  BillPaymentRequest,
  BillPaymentResult,
} from './bills.adapter';
import { FLUTTERWAVE_BILLER_TYPES, VTPASS_SERVICE_IDS, detectNetwork } from './biller-codes';

@Injectable()
export class FlutterwaveBillsProvider implements BillsAdapter {
  private readonly logger = new Logger(FlutterwaveBillsProvider.name);
  private readonly flwKey: string;
  private readonly vtpassKey: string;
  private readonly vtpassPk: string;

  constructor(config: ConfigService) {
    this.flwKey    = config.get<string>('FLW_SECRET_KEY') ?? '';
    this.vtpassKey = config.get<string>('VTPASS_API_KEY') ?? '';
    this.vtpassPk  = config.get<string>('VTPASS_PUBLIC_KEY') ?? '';
  }

  async validateCustomer(
    category: BillCategory,
    billerCode: string,
    customerId: string,
  ): Promise<CustomerValidationResult> {
    // VTPass route for betting
    if (category === 'betting') {
      return this.vtpassValidate(billerCode, customerId);
    }

    // Airtime/data: just validate phone number format — no external lookup needed
    if (category === 'airtime' || category === 'data') {
      const network = detectNetwork(customerId);
      return { customerName: network ? `${network} subscriber` : 'Mobile subscriber' };
    }

    // Flutterwave validate endpoint for cable, streaming, electricity
    const res = await fetch(
      `https://api.flutterwave.com/v3/bill-items/${encodeURIComponent(billerCode)}/validate?code=${encodeURIComponent(billerCode)}&customer=${encodeURIComponent(customerId)}&item_code=${encodeURIComponent(billerCode)}`,
      { headers: { Authorization: `Bearer ${this.flwKey}` } },
    );

    const json = await res.json() as {
      status: string;
      message: string;
      data?: { name?: string; address?: string; customer?: string };
    };

    if (json.status !== 'success' || !json.data) {
      throw new Error(`Customer validation failed: ${json.message}`);
    }

    return {
      customerName: json.data.name ?? json.data.customer ?? 'Unknown',
      address: json.data.address,
    };
  }

  async pay(req: BillPaymentRequest): Promise<BillPaymentResult> {
    if (req.category === 'betting') {
      return this.vtpassPay(req);
    }
    return this.flutterwavePay(req);
  }

  private async flutterwavePay(req: BillPaymentRequest): Promise<BillPaymentResult> {
    const billerType = FLUTTERWAVE_BILLER_TYPES[req.category];
    const amountNaira = Number(req.amountKobo) / 100;

    const body: Record<string, unknown> = {
      country: 'NG',
      customer: req.customerId,
      amount: amountNaira,
      recurrence: 'ONCE',
      type: billerType,
      reference: req.reference,
      biller_name: req.billerCode,
    };

    if (req.planCode) body['item_code'] = req.planCode;

    if (req.category === 'airtime' || req.category === 'data') {
      body['network'] = detectNetwork(req.customerId) ?? req.billerCode;
    }

    const res = await fetch('https://api.flutterwave.com/v3/bills/', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.flwKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const json = await res.json() as {
      status: string;
      message: string;
      data?: { reference: string; network?: string };
    };

    if (json.status !== 'success') {
      this.logger.error(`Flutterwave bill payment failed: ${json.message}`);
      return { providerRef: req.reference, status: 'failed', message: json.message };
    }

    this.logger.log(`Flutterwave bill paid: ${json.data?.reference ?? req.reference}`);
    return {
      providerRef: json.data?.reference ?? req.reference,
      status: 'success',
    };
  }

  private async vtpassValidate(
    serviceId: string,
    billersCode: string,
  ): Promise<CustomerValidationResult> {
    const res = await fetch('https://vtpass.com/api/merchant-verify', {
      method: 'POST',
      headers: {
        'api-key': this.vtpassKey,
        'public-key': this.vtpassPk,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ billersCode, serviceID: serviceId }),
    });

    const json = await res.json() as {
      code: string;
      content?: { Customer_Name?: string };
    };

    if (json.code !== '000' || !json.content) {
      throw new Error(`VTPass customer validation failed: code ${json.code}`);
    }

    return { customerName: json.content.Customer_Name ?? billersCode };
  }

  private async vtpassPay(req: BillPaymentRequest): Promise<BillPaymentResult> {
    const vtpassId = VTPASS_SERVICE_IDS[req.billerCode] ?? req.billerCode;
    const amountNaira = Number(req.amountKobo) / 100;

    const res = await fetch('https://vtpass.com/api/pay', {
      method: 'POST',
      headers: {
        'api-key': this.vtpassKey,
        'secret-key': this.vtpassKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        request_id: req.reference,
        serviceID: vtpassId,
        billersCode: req.customerId,
        amount: amountNaira,
        phone: req.customerId,
      }),
    });

    const json = await res.json() as {
      code: string;
      response_description: string;
      content?: { transactions?: { transactionId?: string } };
    };

    if (json.code !== '000') {
      this.logger.error(`VTPass payment failed: ${json.response_description}`);
      return { providerRef: req.reference, status: 'failed', message: json.response_description };
    }

    const providerRef = json.content?.transactions?.transactionId ?? req.reference;
    this.logger.log(`VTPass bill paid: ${providerRef}`);
    return { providerRef, status: 'success' };
  }
}
