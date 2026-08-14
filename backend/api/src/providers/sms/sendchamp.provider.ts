import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SmsAdapter } from './sms.adapter';

/**
 * Sendchamp (developers.sendchamp.com) as a second SMS provider, alongside
 * the existing Termii integration. Request contract confirmed against
 * Sendchamp's published API reference during this rebuild (2026):
 *   POST https://api.sendchamp.com/api/v1/sms/send
 *   Authorization: Bearer <access key>
 *   Body: { to: string[], message, sender_name, route }
 *
 * Response envelope was NOT independently confirmed with a live example
 * (Sendchamp's reference page renders the schema dynamically) — this
 * implementation assumes their documented general convention
 * (`{ status, code, message, data }`, `data` carrying a message/reference
 * id), consistent with their other endpoints' documented shapes. Flagged
 * clearly so this gets a real sandbox check before SMS_FAILOVER_ENABLED is
 * flipped on — see docs/rebuild-plan/12-PHASE-2-BILLS-NIN-SMS-FAILOVER.md.
 */
@Injectable()
export class SendchampProvider implements SmsAdapter {
  private readonly logger = new Logger(SendchampProvider.name);

  constructor(private config: ConfigService) {}

  async sendOtp(phone: string, code: string): Promise<{ reference: string }> {
    const accessKey = this.config.get<string>('SENDCHAMP_ACCESS_KEY');
    const senderName = this.config.get<string>('SENDCHAMP_SENDER_NAME', 'Sendchamp');
    const baseUrl = this.config.get<string>('SENDCHAMP_BASE_URL') ?? 'https://api.sendchamp.com';

    // Sendchamp expects international-format numbers without a leading '+'
    // (their docs example: "2348170881742"), same normalization Termii's
    // integration doesn't need to do itself since it forwards `phone`
    // as-is — kept explicit here since the two providers' expected formats
    // differ and this is exactly the kind of thing that silently breaks
    // OTP delivery on one provider while working fine on the other.
    const normalizedPhone = phone.replace(/^\+/, '').replace(/^0/, '234');

    const res = await fetch(`${baseUrl}/api/v1/sms/send`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessKey}`,
      },
      body: JSON.stringify({
        to: [normalizedPhone],
        message: `Your ZeDI verification code is: ${code}. Valid for 5 minutes. Never share this.`,
        sender_name: senderName,
        route: 'international',
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      this.logger.error(`Sendchamp SMS failed: ${res.status} ${text}`);
      throw new Error(`SMS delivery failed (Sendchamp ${res.status})`);
    }

    const data = (await res.json()) as {
      data?: { id?: string; message_id?: string };
      status?: string;
      code?: string;
    };

    if (data.status && data.status !== 'success') {
      this.logger.error(`Sendchamp SMS rejected: ${data.code ?? 'unknown'}`);
      throw new Error(`SMS delivery rejected (Sendchamp: ${data.code ?? 'unknown'})`);
    }

    return { reference: data.data?.id ?? data.data?.message_id ?? 'sendchamp-no-ref' };
  }
}
