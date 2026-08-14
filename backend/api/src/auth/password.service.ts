import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';

/**
 * Argon2id hashing for passwords.
 * Parameters per §2.9: m=65536, t=3, p=4, with server-side pepper from KMS.
 * PIN uses a SEPARATE pepper via PinService.
 */
@Injectable()
export class PasswordService {
  private readonly pepper: Buffer;

  constructor(private config: ConfigService) {
    const pepper = this.config.get<string>('ARGON2_PASSWORD_PEPPER')
      ?? process.env['ARGON2_PASSWORD_PEPPER'];
    if (!pepper) throw new Error('ARGON2_PASSWORD_PEPPER is required');
    this.pepper = Buffer.from(pepper, 'hex');
  }

  async hash(password: string): Promise<string> {
    return argon2.hash(password + this.pepper.toString('hex'), {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });
  }

  async verify(password: string, hash: string): Promise<boolean> {
    return argon2.verify(hash, password + this.pepper.toString('hex'));
  }
}
