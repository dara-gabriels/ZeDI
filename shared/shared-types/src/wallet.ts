import type { Kobo } from './money';

export interface WalletDTO {
  userId: string;
  unallocatedKobo: Kobo;
  allocatedKobo: Kobo;
  treeIncomingKobo: Kobo;
  virtualAccountNumber: string;
  virtualAccountBank: string;
}
