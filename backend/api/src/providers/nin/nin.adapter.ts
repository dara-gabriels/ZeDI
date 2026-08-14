export interface NinLookupResult {
  valid: boolean;
  firstName: string;
  lastName: string;
  middleName?: string;
  dateOfBirth?: string;
  phone?: string;
  /** Provider's own reference for this verification */
  reference: string;
  rawResponse: unknown;
}

export interface NinAdapter {
  verify(nin: string): Promise<NinLookupResult>;
}

export const NIN_ADAPTER = Symbol('NIN_ADAPTER');
