import { Injectable } from '@nestjs/common';
import type {
  IdentityAdapter,
  BvnVerificationResult,
  LivenessSession,
  PepCheckResult,
} from './identity.adapter';

@Injectable()
export class MockIdentityProvider implements IdentityAdapter {
  async verifyBvn(bvn: string, userId: string): Promise<BvnVerificationResult> {
    if (process.env['NODE_ENV'] === 'production') {
      throw new Error('MockIdentityProvider must not be used in production.');
    }
    await new Promise((r) => setTimeout(r, 200));
    return {
      valid: true,
      reference: `mock_bvn_${userId}`,
      firstName: 'Mock',
      lastName: 'User',
      phone: '08012345678',
      dob: '1990-01-01',
      rawResponse: { mock: true, bvn },
    };
  }

  async initiateLiveness(userId: string, _callbackUrl: string): Promise<LivenessSession> {
    if (process.env['NODE_ENV'] === 'production') {
      throw new Error('MockIdentityProvider must not be used in production.');
    }
    await new Promise((r) => setTimeout(r, 100));
    return {
      webUrl: `https://mock-smile-identity.example.com/liveness?userId=${userId}`,
      reference: `mock_liveness_${userId}_${Date.now()}`,
    };
  }

  async runPepCheck(fullName: string, userId: string): Promise<PepCheckResult> {
    if (process.env['NODE_ENV'] === 'production') {
      throw new Error('MockIdentityProvider must not be used in production.');
    }
    await new Promise((r) => setTimeout(r, 100));
    return {
      isPep: false,
      reference: `mock_pep_${userId}`,
      matches: [],
      rawResponse: { mock: true, fullName },
    };
  }
}
