export const VIRTUAL_ACCOUNT_ADAPTER = Symbol('VIRTUAL_ACCOUNT_ADAPTER');

export interface ProvisionedAccount {
  accountNumber: string;
  bankName: string;
  bankCode: string;
  providerRef: string;
}

export interface VirtualAccountAdapter {
  /**
   * Create a dedicated virtual account (NUBAN) for the given customer.
   * @param userId  Internal user ID (used as customer reference)
   * @param email   Customer email (required by Paystack DVA)
   * @param phone   Customer phone (E.164 format)
   * @param name    Customer display name
   */
  provision(
    userId: string,
    email: string,
    phone: string,
    name: string,
  ): Promise<ProvisionedAccount>;
}
