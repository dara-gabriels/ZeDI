import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EmailAdapter, SendEmailOptions } from './email.adapter';

@Injectable()
export class ResendProvider implements EmailAdapter {
  private readonly logger = new Logger(ResendProvider.name);

  constructor(private config: ConfigService) {}

  async send(options: SendEmailOptions): Promise<{ messageId: string }> {
    const apiKey = this.config.get<string>('RESEND_API_KEY');
    const from = `${this.config.get('RESEND_FROM_NAME', 'ZeDI')} <${this.config.get('RESEND_FROM_EMAIL', 'noreply@zedi.app')}>`;

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      this.logger.error(`Resend email failed: ${res.status} ${text}`);
      throw new Error(`Email delivery failed (Resend ${res.status})`);
    }

    const data = (await res.json()) as { id?: string };
    return { messageId: data.id ?? 'resend-no-id' };
  }
}
