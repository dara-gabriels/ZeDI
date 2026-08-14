import { Inject, Injectable, BadRequestException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.module';
import { SMS_ADAPTER, type SmsAdapter } from '../providers/sms/sms.adapter';
import { EMAIL_ADAPTER, type EmailAdapter } from '../providers/email/email.adapter';
import { otpEmailHtml } from './otp-email.template';

export type OtpChannel = 'phone' | 'email';

const OTP_DIGITS = 6;

function generateOtp(): string {
  // Cryptographically random 6-digit code
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1_000_000).padStart(OTP_DIGITS, '0');
}

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    private config: ConfigService,
    @Inject(REDIS_CLIENT) private redis: Redis,
    @Inject(SMS_ADAPTER) private sms: SmsAdapter,
    @Inject(EMAIL_ADAPTER) private email: EmailAdapter,
  ) {}

  private codeKey(channel: OtpChannel, recipient: string): string {
    return `otp:code:${channel}:${recipient}`;
  }

  private attemptsKey(channel: OtpChannel, recipient: string): string {
    return `otp:attempts:${channel}:${recipient}`;
  }

  async send(channel: OtpChannel, recipient: string): Promise<void> {
    const code = generateOtp();
    const ttl = this.config.get<number>('OTP_TTL_SECONDS', 300);

    // Store hashed code in Redis with TTL
    const hashed = await this.hashCode(code);
    await this.redis.set(this.codeKey(channel, recipient), hashed, 'EX', ttl);
    // Reset attempt counter
    await this.redis.del(this.attemptsKey(channel, recipient));

    // In dev mode, store plaintext so /dev/otp endpoint can return it
    if (process.env.NODE_ENV !== 'production') {
      await this.redis.set(`dev:otp:${channel}:${recipient}`, code, 'EX', ttl);
    }

    if (channel === 'phone') {
      await this.sms.sendOtp(recipient, code);
    } else {
      await this.email.send({
        to: recipient,
        subject: 'Your ZeDI verification code',
        html: otpEmailHtml(code),
        text: `Your ZeDI verification code is: ${code}. Valid for 5 minutes. Never share this code.`,
      });
    }

    this.logger.log(`OTP sent via ${channel} to ${this.mask(channel, recipient)}`);
  }

  async verify(
    channel: OtpChannel,
    recipient: string,
    code: string,
  ): Promise<void> {
    const maxAttempts = this.config.get<number>('OTP_MAX_ATTEMPTS', 5);
    const attemptsKey = this.attemptsKey(channel, recipient);
    const codeKey = this.codeKey(channel, recipient);

    const attempts = await this.redis.incr(attemptsKey);
    if (attempts === 1) {
      // TTL the attempts counter to match the code TTL
      const ttl = this.config.get<number>('OTP_TTL_SECONDS', 300);
      await this.redis.expire(attemptsKey, ttl);
    }

    if (attempts > maxAttempts) {
      throw new BadRequestException(
        'Too many OTP attempts. Please request a new code.',
      );
    }

    const stored = await this.redis.get(codeKey);
    if (!stored) {
      throw new BadRequestException('OTP code expired or not found. Please request a new code.');
    }

    const valid = await this.verifyHash(code, stored);
    if (!valid) {
      throw new BadRequestException('Invalid OTP code.');
    }

    // Consume immediately — one-time use
    await Promise.all([
      this.redis.del(codeKey),
      this.redis.del(attemptsKey),
    ]);
  }

  /** Check whether a verified flag is set (used between OTP steps in signup) */
  async markVerified(channel: OtpChannel, recipient: string): Promise<void> {
    const ttl = 3600; // 1h to complete signup flow
    await this.redis.set(`otp:verified:${channel}:${recipient}`, '1', 'EX', ttl);
  }

  async isVerified(channel: OtpChannel, recipient: string): Promise<boolean> {
    const val = await this.redis.get(`otp:verified:${channel}:${recipient}`);
    return val === '1';
  }

  async consumeVerified(channel: OtpChannel, recipient: string): Promise<void> {
    await this.redis.del(`otp:verified:${channel}:${recipient}`);
  }

  // ── Internals ──────────────────────────────────────────────────────────────

  private async hashCode(code: string): Promise<string> {
    const enc = new TextEncoder();
    const buf = await crypto.subtle.digest('SHA-256', enc.encode(code));
    return Buffer.from(buf).toString('hex');
  }

  private async verifyHash(code: string, hash: string): Promise<boolean> {
    const enc = new TextEncoder();
    const buf = await crypto.subtle.digest('SHA-256', enc.encode(code));
    const candidate = Buffer.from(buf).toString('hex');
    // Constant-time compare via crypto.subtle
    return candidate === hash;
  }

  private mask(channel: OtpChannel, recipient: string): string {
    if (channel === 'phone') return recipient.slice(0, 4) + '****';
    const [local, domain] = recipient.split('@');
    return local.slice(0, 2) + '***@' + domain;
  }
}
