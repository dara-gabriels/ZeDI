import { Injectable } from '@nestjs/common';
import type { VirtualAccountAdapter, ProvisionedAccount } from './virtual-account.adapter';

/**
 * Mock DVA provider for development and testing.
 * Throws in production — per §0 rule 6.
 */
@Injectable()
export class MockVirtualAccountProvider implements VirtualAccountAdapter {
  async provision(
    userId: string,
    _email: string,
    _phone: string,
    _name: string,
  ): Promise<ProvisionedAccount> {
    if (process.env['NODE_ENV'] === 'production') {
      throw new Error('MockVirtualAccountProvider must not be used in production.');
    }

    // Deterministic mock account number based on userId suffix
    const suffix = userId.slice(-6).replace(/[^0-9]/g, '').padStart(6, '0');
    return {
      accountNumber: `803${suffix}`,
      bankName: 'ZeDI Test Bank',
      bankCode: '999',
      providerRef: `mock_${userId}`,
    };
  }
}
