import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'crypto';
import type {
  IdentityAdapter,
  BvnVerificationResult,
  LivenessSession,
  PepCheckResult,
} from './identity.adapter';

@Injectable()
export class RealIdentityProvider implements IdentityAdapter {
  private readonly logger = new Logger(RealIdentityProvider.name);
  private readonly dojahKey: string;
  private readonly dojahAppId: string;
  private readonly smilePartnerId: string;
  private readonly smileApiKey: string;
  private readonly premblyKey: string;

  constructor(config: ConfigService) {
    this.dojahKey     = config.get<string>('DOJAH_API_KEY') ?? '';
    this.dojahAppId   = config.get<string>('DOJAH_APP_ID') ?? '';
    this.smilePartnerId = config.get<string>('SMILE_PARTNER_ID') ?? '';
    this.smileApiKey  = config.get<string>('SMILE_API_KEY') ?? '';
    this.premblyKey   = config.get<string>('PREMBLY_API_KEY') ?? '';
  }

  // ── BVN verification via Dojah ────────────────────────────────────────────

  async verifyBvn(bvn: string, userId: string): Promise<BvnVerificationResult> {
    const res = await fetch(
      `https://api.dojah.io/api/v1/kyc/bvn?bvn=${encodeURIComponent(bvn)}`,
      {
        headers: {
          AppId: this.dojahAppId,
          Authorization: this.dojahKey,
          'Content-Type': 'application/json',
        },
      },
    );

    const json = await res.json() as {
      entity?: {
        bvn?: string;
        first_name?: string;
        middle_name?: string;
        last_name?: string;
        phone_number1?: string;
        date_of_birth?: string;
      };
      error?: { message?: string };
    };

    if (json.error || !json.entity) {
      this.logger.warn(`BVN verification failed for user ${userId}: ${JSON.stringify(json.error)}`);
      return {
        valid: false,
        reference: `dojah_bvn_${userId}_${Date.now()}`,
        rawResponse: json,
      };
    }

    return {
      valid: true,
      reference: `dojah_bvn_${userId}_${Date.now()}`,
      firstName: json.entity.first_name,
      middleName: json.entity.middle_name,
      lastName: json.entity.last_name,
      phone: json.entity.phone_number1,
      dob: json.entity.date_of_birth,
      rawResponse: json,
    };
  }

  // ── Liveness initiation via Smile Identity ────────────────────────────────

  async initiateLiveness(userId: string, callbackUrl: string): Promise<LivenessSession> {
    const timestamp = Date.now();
    const reference = `smile_liveness_${userId}_${timestamp}`;

    // Smile Identity uses HMAC-SHA256 signature: timestamp + partner_id + api_key
    const signature = createHmac('sha256', this.smileApiKey)
      .update(`${timestamp}:${this.smilePartnerId}`)
      .digest('base64');

    const res = await fetch('https://api.smileidentity.com/v1/smile_links', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        partner_id: this.smilePartnerId,
        timestamp,
        signature,
        name: 'ZeDI Liveness Check',
        company_name: 'ZeDI',
        id_types: [{ country: 'NG', id_type: 'SELFIE' }],
        callback_url: callbackUrl,
        partner_params: { user_id: userId, job_id: reference },
        data_privacy_policy_url: 'https://zedi.app/privacy',
      }),
    });

    const json = await res.json() as { link?: string; error?: string };

    if (!json.link) {
      throw new Error(`Smile Identity session initiation failed: ${json.error ?? 'unknown error'}`);
    }

    this.logger.log(`Smile Identity session created for user ${userId}: ${reference}`);
    return { webUrl: json.link, reference };
  }

  // ── PEP check via Prembly ─────────────────────────────────────────────────

  async runPepCheck(fullName: string, userId: string): Promise<PepCheckResult> {
    const res = await fetch('https://api.prembly.com/identitypass/verification/ng/aml', {
      method: 'POST',
      headers: {
        'x-api-key': this.premblyKey,
        'app-id': this.premblyKey, // Prembly uses same key for both headers
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ search_mode: 'name', search: fullName }),
    });

    const json = await res.json() as {
      status?: boolean;
      data?: {
        isPep?: boolean;
        matches?: Array<{ name: string; category: string }>;
      };
    };

    const reference = `prembly_pep_${userId}_${Date.now()}`;

    return {
      isPep: json.data?.isPep ?? false,
      reference,
      matches: json.data?.matches ?? [],
      rawResponse: json,
    };
  }
}
