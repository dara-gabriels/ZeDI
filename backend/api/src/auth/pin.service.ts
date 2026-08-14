import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';

const PIN_REGEX = /^\d{6}$/;
const MAX_PIN_FAILS = 5;
const LOCK_DURATION_MS = 30 * 60 * 1000; // 30 min

/**
 * PIN hashing and verification.
 * Uses a DIFFERENT pepper from PasswordService (§2.9).
 * PIN is NEVER logged, NEVER returned in responses.
 */
@Injectable()
export class PinService {
  private readonly pepper: Buffer;

  constructor(private config: ConfigService) {
    const pepper = this.config.get<string>('ARGON2_PIN_PEPPER')
      ?? process.env['ARGON2_PIN_PEPPER'];
    if (!pepper) throw new Error('ARGON2_PIN_PEPPER is required');
    this.pepper = Buffer.from(pepper, 'hex');
  }

  validate(pin: string): void {
    if (!PIN_REGEX.test(pin)) {
      throw new BadRequestException('PIN must be exactly 6 digits.');
    }
  }

  async hash(pin: string): Promise<string> {
    this.validate(pin);
    return argon2.hash(pin + this.pepper.toString('hex'), {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });
  }

  async verify(pin: string, hash: string): Promise<boolean> {
    return argon2.verify(hash, pin + this.pepper.toString('hex'));
  }

  /** Determine if account should be locked after a failed attempt.
   *  Returns { shouldLock: true, lockedUntil } when threshold reached. */
  checkLockout(failCount: number): { shouldLock: boolean; lockedUntil?: Date } {
    if (failCount >= MAX_PIN_FAILS) {
      return {
        shouldLock: true,
        lockedUntil: new Date(Date.now() + LOCK_DURATION_MS),
      };
    }
    return { shouldLock: false };
  }
}
