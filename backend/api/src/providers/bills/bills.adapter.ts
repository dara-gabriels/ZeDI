export const BILLS_ADAPTER = Symbol('BILLS_ADAPTER');

export type BillCategory =
  | 'airtime'
  | 'data'
  | 'cable'
  | 'streaming'
  | 'electricity'
  | 'betting';

export interface CustomerValidationResult {
  customerName: string;
  address?: string;
}

export interface BillPaymentRequest {
  category: BillCategory;
  /** Provider-specific biller/service code, e.g. "IKEDC", "CB140", "bet9ja" */
  billerCode: string;
  /** Customer identifier: phone, meter number, smartcard, email, user ID */
  customerId: string;
  /** Amount in kobo */
  amountKobo: bigint;
  /** Fixed-plan code (data bundles, cable packages) */
  planCode?: string;
  /** Human-readable description, used as the transaction description */
  description: string;
  /** Idempotency key passed to the provider */
  reference: string;
}

export interface BillPaymentResult {
  providerRef: string;
  status: 'pending' | 'success' | 'failed';
  message?: string;
}

export interface BillsAdapter {
  /** Validate a customer ID and return the confirmed name (§2.10 equivalent). */
  validateCustomer(
    category: BillCategory,
    billerCode: string,
    customerId: string,
  ): Promise<CustomerValidationResult>;

  pay(req: BillPaymentRequest): Promise<BillPaymentResult>;
}
