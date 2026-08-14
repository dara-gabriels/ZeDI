import { Injectable, Logger } from '@nestjs/common';
import type { NinAdapter, NinLookupResult } from './nin.adapter';

/**
 * Mock NIN provider — returns a synthetic verified result.
 * ONLY used when NODE_ENV !== 'production'.
 */
@Injectable()
export class MockNinProvider implements NinAdapter {
  private readonly logger = new Logger(MockNinProvider.name);

  async verify(nin: string): Promise<NinLookupResult> {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'MockNinProvider reached in production. This is a critical misconfiguration.',
      );
    }
    this.logger.warn(`[MOCK NIN] verifying NIN: ${nin.slice(0, 4)}****`);
    return {
      valid: true,
      firstName: 'Tolu',
      lastName: 'Adeyemi',
      middleName: 'Segun',
      dateOfBirth: '1995-06-15',
      reference: `mock-nin-${Date.now()}`,
      rawResponse: { mock: true },
    };
  }
}
