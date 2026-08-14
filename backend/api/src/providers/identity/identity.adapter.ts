export const IDENTITY_ADAPTER = Symbol('IDENTITY_ADAPTER');

export interface BvnVerificationResult {
  valid: boolean;
  reference: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  phone?: string;
  dob?: string;
  rawResponse: unknown;
}

export interface LivenessSession {
  /** URL user follows to complete liveness on Smile Identity's hosted page */
  webUrl: string;
  /** Reference to match against incoming webhooks */
  reference: string;
}

export interface PepCheckResult {
  isPep: boolean;
  reference: string;
  matches: Array<{ name: string; category: string }>;
  rawResponse: unknown;
}

export interface IdentityAdapter {
  verifyBvn(bvn: string, userId: string): Promise<BvnVerificationResult>;
  initiateLiveness(userId: string, callbackUrl: string): Promise<LivenessSession>;
  runPepCheck(fullName: string, userId: string): Promise<PepCheckResult>;
}
