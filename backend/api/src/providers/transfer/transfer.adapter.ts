export const TRANSFER_ADAPTER = Symbol('TRANSFER_ADAPTER');

export interface TransferRequest {
  amountKobo: bigint;
  accountNumber: string;
  bankCode: string;
  accountName: string;
  narration: string;
  reference: string; // idempotency key passed to provider
}

export interface TransferResult {
  providerRef: string;
  status: 'pending' | 'success' | 'failed';
  message?: string;
}

export interface TransferAdapter {
  initiate(req: TransferRequest): Promise<TransferResult>;
}
