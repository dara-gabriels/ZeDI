import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NinAdapter, NinLookupResult } from './nin.adapter';

/**
 * VerifyMe (docs.verifyme.ng) as a second NIN verification provider,
 * alongside the existing Dojah integration. API contract confirmed against
 * VerifyMe's published documentation during this rebuild (2026):
 *   POST https://vapi.verifyme.ng/v1/verifications/identities/nin/:nin
 *   Authorization: Bearer <secret key>
 *   Response: { status: "success", data: { nin, firstname, lastname,
 *     middlename, phone, gender, birthdate, photo, fieldMatches } }
 *
 * NinAdapter.verify() only takes a bare NIN (no expected firstname/lastname
 * to cross-check against, matching Dojah's existing usage pattern here) —
 * VerifyMe's endpoint also supports passing firstname/lastname/dob in the
 * body for stricter field-matching (returned in `fieldMatches`), which
 * isn't used here since the shared interface doesn't carry that data. If
 * stricter matching becomes a product requirement, NinAdapter would need
 * extending, not just this provider.
 */
@Injectable()
export class VerifyMeNinProvider implements NinAdapter {
  private readonly logger = new Logger(VerifyMeNinProvider.name);

  constructor(private config: ConfigService) {}

  async verify(nin: string): Promise<NinLookupResult> {
    const secretKey = this.config.get<string>('VERIFYME_SECRET_KEY');
    const baseUrl = this.config.get<string>('VERIFYME_BASE_URL') ?? 'https://vapi.verifyme.ng';

    const res = await fetch(`${baseUrl}/v1/verifications/identities/nin/${encodeURIComponent(nin)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });

    const raw = (await res.json()) as Record<string, unknown>;

    if (!res.ok) {
      this.logger.error(`VerifyMe NIN lookup failed: ${res.status}`, raw);
      throw new Error(`NIN verification failed (VerifyMe ${res.status})`);
    }

    const data = (raw.data ?? {}) as Record<string, unknown>;

    return {
      valid: raw.status === 'success' && !!data.nin,
      firstName: (data.firstname as string) ?? '',
      lastName: (data.lastname as string) ?? '',
      middleName: data.middlename as string | undefined,
      dateOfBirth: data.birthdate as string | undefined,
      phone: data.phone as string | undefined,
      reference: `verifyme-${nin}-${Date.now()}`,
      rawResponse: raw,
    };
  }
}
