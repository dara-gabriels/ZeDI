import { Injectable, Logger } from '@nestjs/common';
import type { SmsAdapter } from './sms.adapter';

/**
 * Mock SMS provider — logs OTP to console instead of sending.
 * ONLY used when NODE_ENV !== 'production'.
 * If this provider is reached in production, it throws loudly.
 */
@Injectable()
export class MockSmsProvider implements SmsAdapter {
  private readonly logger = new Logger(MockSmsProvider.name);

  async sendOtp(phone: string, code: string): Promise<{ reference: string }> {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'MockSmsProvider reached in production. This is a critical misconfiguration.',
      );
    }
    this.logger.warn(`[MOCK SMS] → ${phone} | OTP: ${code}`);
    return { reference: `mock-sms-${Date.now()}` };
  }
}
