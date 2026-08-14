export const NAME_ENQUIRY_ADAPTER = Symbol('NAME_ENQUIRY_ADAPTER');

export interface NameEnquiryResult {
  accountName: string;
  accountNumber: string;
  bankCode: string;
  /** Confidence 0–1; values below 0.6 should block the transfer (§2.10) */
  confidence: number;
}

export interface NameEnquiryAdapter {
  /**
   * Resolve the account holder name for a NUBAN account.
   * Throws if the provider returns an unrecoverable error.
   */
  resolve(accountNumber: string, bankCode: string): Promise<NameEnquiryResult>;
}
