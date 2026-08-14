import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from './password.service';
import { PinService } from './pin.service';
import { JwtTokenService } from './jwt.service';
import { SessionService } from './session.service';
import { DeviceService } from './device.service';
import { OtpService } from '../otp/otp.service';
import { WalletService } from '../wallet/wallet.service';
import { ExpenseService } from '../expenses/expense.service';

export interface SignupStep1Input {
  phone: string;
}

export interface SignupStep2Input {
  phone: string;
  phoneOtp: string;
}

export interface SignupStep3Input {
  phone: string;
  email: string;
}

export interface SignupStep4Input {
  phone: string;
  email: string;
  emailOtp: string;
}

export interface SignupFinalInput {
  phone: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  deviceId: string;
  fingerprint: string;
  platform: string;
  userAgent?: string;
}

export interface AuthTokens {
  accessToken: string;
  /** Set as HttpOnly cookie by the controller */
  refreshToken: string;
}

export interface LoginInput {
  email: string;
  password: string;
  deviceId: string;
  fingerprint: string;
  platform: string;
  userAgent?: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private passwordService: PasswordService,
    private pinService: PinService,
    private jwtService: JwtTokenService,
    private sessionService: SessionService,
    private deviceService: DeviceService,
    private otpService: OtpService,
    private walletService: WalletService,
    private expenseService: ExpenseService,
  ) {}

  // ── Signup flow (phone OTP → email OTP → credentials) ────────────────────

  async initiatePhoneOtp(phone: string): Promise<void> {
    const existing = await this.prisma.user.findUnique({ where: { phone } });
    if (existing) throw new ConflictException('Phone number already registered.');
    await this.otpService.send('phone', phone);
  }

  async verifyPhoneOtp(phone: string, code: string): Promise<void> {
    await this.otpService.verify('phone', phone, code);
    await this.otpService.markVerified('phone', phone);
  }

  async initiateEmailOtp(phone: string, email: string): Promise<void> {
    if (!(await this.otpService.isVerified('phone', phone))) {
      throw new ForbiddenException('Phone must be verified before adding email.');
    }
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('Email already registered.');
    await this.otpService.send('email', email);
  }

  async verifyEmailOtp(phone: string, email: string, code: string): Promise<void> {
    if (!(await this.otpService.isVerified('phone', phone))) {
      throw new ForbiddenException('Phone must be verified first.');
    }
    await this.otpService.verify('email', email, code);
    await this.otpService.markVerified('email', email);
  }

  async completeSignup(input: SignupFinalInput): Promise<AuthTokens> {
    const { phone, email, password, firstName, lastName } = input;

    if (!(await this.otpService.isVerified('phone', phone))) {
      throw new ForbiddenException('Phone OTP not verified.');
    }
    if (!(await this.otpService.isVerified('email', email))) {
      throw new ForbiddenException('Email OTP not verified.');
    }

    const passwordHash = await this.passwordService.hash(password);

    const user = await this.prisma.user.create({
      data: {
        phone,
        email,
        passwordHash,
        kycLevel: 0,
        profile: {
          create: {
            fullName: `${firstName} ${lastName}`.trim(),
          },
        },
      },
    });

    // Consume verified flags
    await Promise.all([
      this.otpService.consumeVerified('phone', phone),
      this.otpService.consumeVerified('email', email),
    ]);

    // Provision wallet + seed system expenses (Tree, Bills & Utilities)
    const wallet = await this.walletService.createForUser(
      user.id,
      email,
      phone,
      `${firstName} ${lastName}`.trim(),
    );
    await this.expenseService.seedSystemExpenses(user.id, wallet.id);

    const device = await this.deviceService.registerOrUpdate({
      userId: user.id,
      deviceId: input.deviceId,
      fingerprint: input.fingerprint,
      platform: input.platform,
      userAgent: input.userAgent,
    });

    const { session, rawRefreshToken } = await this.sessionService.create(
      user.id,
      device.id,
    );

    const accessToken = await this.jwtService.signAccessToken({
      sub: user.id,
      email: user.email,
      kycLevel: user.kycLevel,
      deviceId: device.deviceId,
      sessionId: session.id,
    });

    this.logger.log(`User signed up: ${user.id}`);
    return { accessToken, refreshToken: rawRefreshToken };
  }

  // ── Login flow ────────────────────────────────────────────────────────────

  async login(input: LoginInput): Promise<{ tokens: AuthTokens; requiresOtp: boolean }> {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });

    if (!user) throw new UnauthorizedException('Invalid credentials.');

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException(
        `Account locked until ${user.lockedUntil.toISOString()}. Unlock via email OTP.`,
      );
    }

    const valid = await this.passwordService.verify(input.password, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Invalid credentials.');

    const device = await this.deviceService.registerOrUpdate({
      userId: user.id,
      deviceId: input.deviceId,
      fingerprint: input.fingerprint,
      platform: input.platform,
      userAgent: input.userAgent,
    });

    const trusted = await this.deviceService.isTrusted(input.deviceId);

    // Untrusted device → require email OTP step-up before issuing tokens
    if (!trusted) {
      await this.otpService.send('email', user.email);
      return { tokens: { accessToken: '', refreshToken: '' }, requiresOtp: true };
    }

    return { tokens: await this.issueTokens(user, device.id, device.deviceId), requiresOtp: false };
  }

  async loginOtpStepUp(
    email: string,
    code: string,
    deviceInput: { deviceId: string; fingerprint: string; platform: string; userAgent?: string },
  ): Promise<AuthTokens> {
    await this.otpService.verify('email', email, code);

    const user = await this.prisma.user.findUniqueOrThrow({ where: { email } });
    const device = await this.deviceService.registerOrUpdate({ userId: user.id, ...deviceInput });
    await this.deviceService.markTrusted(deviceInput.deviceId);

    return this.issueTokens(user, device.id, device.deviceId);
  }

  async refresh(rawRefreshToken: string): Promise<AuthTokens> {
    const { session, rawRefreshToken: newRaw } =
      await this.sessionService.rotate(rawRefreshToken);

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: session.userId },
    });
    const device = await this.prisma.device.findUniqueOrThrow({
      where: { id: session.deviceId },
    });

    const accessToken = await this.jwtService.signAccessToken({
      sub: user.id,
      email: user.email,
      kycLevel: user.kycLevel,
      deviceId: device.deviceId,
      sessionId: session.id,
    });

    return { accessToken, refreshToken: newRaw };
  }

  async logout(sessionId: string, userId: string): Promise<void> {
    await this.sessionService.revoke(sessionId, userId);
  }

  // ── PIN management ────────────────────────────────────────────────────────

  async setPin(userId: string, pin: string): Promise<void> {
    this.pinService.validate(pin);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.pinHash) {
      throw new BadRequestException('PIN already set. Use /auth/pin/change.');
    }
    const pinHash = await this.pinService.hash(pin);
    await this.prisma.user.update({ where: { id: userId }, data: { pinHash } });
  }

  async verifyPin(userId: string, pin: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException('Account locked due to too many PIN failures.');
    }
    if (!user.pinHash) {
      throw new BadRequestException('PIN not set.');
    }

    const valid = await this.pinService.verify(pin, user.pinHash);
    if (!valid) {
      const newFailCount = user.pinFailCount + 1;
      const { shouldLock, lockedUntil } = this.pinService.checkLockout(newFailCount);
      await this.prisma.user.update({
        where: { id: userId },
        data: {
          pinFailCount: newFailCount,
          ...(shouldLock && { lockedUntil }),
        },
      });
      if (shouldLock) {
        throw new ForbiddenException(
          'Too many failed PIN attempts. Account locked for 30 minutes.',
        );
      }
      throw new UnauthorizedException('Incorrect PIN.');
    }

    // Reset fail counter on success
    if (user.pinFailCount > 0) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { pinFailCount: 0, lockedUntil: null },
      });
    }
  }

  async changePin(userId: string, currentPin: string, newPin: string): Promise<void> {
    await this.verifyPin(userId, currentPin);
    this.pinService.validate(newPin);
    if (currentPin === newPin) {
      throw new BadRequestException('New PIN must differ from current PIN.');
    }
    const pinHash = await this.pinService.hash(newPin);
    await this.prisma.user.update({ where: { id: userId }, data: { pinHash } });
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private async issueTokens(
    user: { id: string; email: string; kycLevel: number },
    dbDeviceId: string,
    deviceId: string,
  ): Promise<AuthTokens> {
    const { session, rawRefreshToken } = await this.sessionService.create(
      user.id,
      dbDeviceId,
    );
    const accessToken = await this.jwtService.signAccessToken({
      sub: user.id,
      email: user.email,
      kycLevel: user.kycLevel,
      deviceId,
      sessionId: session.id,
    });
    return { accessToken, refreshToken: rawRefreshToken };
  }
}
