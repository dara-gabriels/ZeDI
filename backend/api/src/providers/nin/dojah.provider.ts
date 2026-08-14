import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NinAdapter, NinLookupResult } from './nin.adapter';

@Injectable()
export class DojahProvider implements NinAdapter {
  private readonly logger = new Logger(DojahProvider.name);

  constructor(private config: ConfigService) {}

  async verify(nin: string): Promise<NinLookupResult> {
    const appId = this.config.get<string>('DOJAH_APP_ID');
    const privateKey = this.config.get<string>('DOJAH_PRIVATE_KEY');
    const baseUrl = this.config.get<string>('DOJAH_BASE_URL');

    const res = await fetch(
      `${baseUrl}/api/v1/kyc/nin?nin=${encodeURIComponent(nin)}`,
      {
        headers: {
          AppId: appId!,
          Authorization: privateKey!,
          Accept: 'application/json',
        },
      },
    );

    const raw = (await res.json()) as Record<string, unknown>;

    if (!res.ok) {
      this.logger.error(`Dojah NIN lookup failed: ${res.status}`, raw);
      throw new Error(`NIN verification failed (Dojah ${res.status})`);
    }

    // Dojah response shape (v1): { entity: { nin, firstname, lastname, middlename, ... } }
    const entity = (raw.entity ?? {}) as Record<string, string>;

    return {
      valid: !!entity.nin,
      firstName: entity.firstname ?? '',
      lastName: entity.lastname ?? '',
      middleName: entity.middlename,
      dateOfBirth: entity.birthdate,
      phone: entity.phone,
      reference: `dojah-${Date.now()}`,
      rawResponse: raw,
    };
  }
}
