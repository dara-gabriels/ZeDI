import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SmsAdapter } from './sms.adapter';

@Injectable()
export class TermiiProvider implements SmsAdapter {
  private readonly logger = new Logger(TermiiProvider.name);

  constructor(private config: ConfigService) {}

  async sendOtp(phone: string, code: string): Promise<{ reference: string }> {
    const apiKey = this.config.get<string>('TERMII_API_KEY');
    const senderId = this.config.get<string>('TERMII_SENDER_ID', 'ZeDI');
    const baseUrl = this.config.get<string>('TERMII_BASE_URL');

    const body = {
      api_key: apiKey,
      to: phone,
      from: senderId,
      sms: `Your ZeDI verification code is: ${code}. Valid for 5 minutes. Never share this.`,
      type: 'plain',
      channel: 'generic',
    };

    const res = await fetch(`${baseUrl}/api/sms/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text();
      this.logger.error(`Termii SMS failed: ${res.status} ${text}`);
      throw new Error(`SMS delivery failed (Termii ${res.status})`);
    }

    const data = (await res.json()) as { message_id?: string };
    return { reference: data.message_id ?? 'termii-no-ref' };
  }
}
