import { Injectable, Logger } from '@nestjs/common';
import type { EmailAdapter, SendEmailOptions } from './email.adapter';

/**
 * Mock email provider — logs to console instead of sending.
 * ONLY used when NODE_ENV !== 'production'.
 */
@Injectable()
export class MockEmailProvider implements EmailAdapter {
  private readonly logger = new Logger(MockEmailProvider.name);

  async send(options: SendEmailOptions): Promise<{ messageId: string }> {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'MockEmailProvider reached in production. This is a critical misconfiguration.',
      );
    }
    const codeMatch = options.text?.match(/\b(\d{6})\b/);
    const codeHint = codeMatch ? ` | OTP: ${codeMatch[1]}` : '';
    this.logger.warn(`[MOCK EMAIL] → ${options.to} | ${options.subject}${codeHint}`);
    return { messageId: `mock-email-${Date.now()}` };
  }
}
