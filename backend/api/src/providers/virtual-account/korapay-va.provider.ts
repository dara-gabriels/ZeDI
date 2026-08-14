import { Injectable } from '@nestjs/common';
import { KorapayProvider } from '../korapay/korapay.provider';
import { VirtualAccountAdapter, ProvisionedAccount } from './virtual-account.adapter';

@Injectable()
export class KorapayVirtualAccountProvider implements VirtualAccountAdapter {
  constructor(private readonly korapay: KorapayProvider) {}

  async provision(
    userId: string,
    email: string,
    phone: string,
    name: string,
  ): Promise<ProvisionedAccount> {
    const [firstName, ...lastNameParts] = name.split(' ');
    const lastName = lastNameParts.join(' ') || firstName;

    const result = await this.korapay.createVirtualAccount({
      userId,
      email,
      firstName,
      lastName,
      phone,
    });

    return {
      accountNumber: result.accountNumber,
      bankName: result.bankName,
      bankCode: result.bankCode,
      providerRef: result.reference,
    };
  }
}
