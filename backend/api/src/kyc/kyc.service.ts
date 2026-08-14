import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
  Inject,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { NIN_ADAPTER, type NinAdapter } from '../providers/nin/nin.adapter';
import { IDENTITY_ADAPTER, type IdentityAdapter } from '../providers/identity/identity.adapter';
import { VerificationCheckType, VerificationStatus } from '@prisma/client';
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

const PII_ALGORITHM = 'aes-256-gcm';

// Transaction limits per KYC level (kobo)
export const KYC_LIMITS: Record<number, bigint> = {
  0: BigInt(0),
  1: BigInt(5_000_000),    // ₦50,000
  2: BigInt(50_000_000),   // ₦500,000
  3: BigInt(500_000_000),  // ₦5,000,000
};

export interface Level2Input {
  address: string;
  city: string;
  state: string;
  postalCode?: string;
  dob: string;            // ISO date string
  nextOfKinName: string;
  nextOfKinPhone: string;
  nextOfKinRelationship: string;
  occupation?: string;
  employerName?: string;
  incomeRange?: string;
}

@Injectable()
export class KycService {
  private readonly logger = new Logger(KycService.name);
  private readonly piiKey: Buffer;

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
    @Inject(NIN_ADAPTER) private ninAdapter: NinAdapter,
    @Inject(IDENTITY_ADAPTER) private identityAdapter: IdentityAdapter,
  ) {
    const key = config.get<string>('PII_ENCRYPTION_KEY') ?? process.env['PII_ENCRYPTION_KEY'];
    if (!key) throw new Error('PII_ENCRYPTION_KEY is required');
    this.piiKey = Buffer.from(key, 'hex');
  }

  // ── Level 1: NIN ─────────────────────────────────────────────────────────

  async verifyNin(userId: string, nin: string): Promise<{ fullName: string }> {
    const existing = await this.prisma.identityVerification.findFirst({
      where: { userId, checkType: VerificationCheckType.NIN, status: VerificationStatus.VERIFIED },
    });
    if (existing) throw new ConflictException('NIN already verified for this account.');

    const result = await this.ninAdapter.verify(nin);

    if (!result.valid) {
      await this.prisma.identityVerification.create({
        data: {
          userId, provider: 'dojah', reference: result.reference,
          checkType: VerificationCheckType.NIN, status: VerificationStatus.FAILED,
          rawResponseJsonb: result.rawResponse as object,
        },
      });
      throw new BadRequestException('NIN could not be verified. Please check and try again.');
    }

    const ninEnc = this.encrypt(nin);
    const fullName = [result.firstName, result.middleName, result.lastName]
      .filter(Boolean).join(' ').trim();

    await this.prisma.$transaction(async (tx) => {
      await tx.identityVerification.create({
        data: {
          userId, provider: 'dojah', reference: result.reference,
          checkType: VerificationCheckType.NIN, status: VerificationStatus.VERIFIED,
          rawResponseJsonb: result.rawResponse as object, verifiedAt: new Date(),
        },
      });
      await tx.userPii.upsert({
        where: { userId }, create: { userId, ninEnc }, update: { ninEnc },
      });
      await tx.userProfile.update({ where: { userId }, data: { fullName } });
      await this.upgradeLevelIfEligible(tx, userId);
    });

    this.logger.log(`NIN verified for user ${userId}`);
    return { fullName };
  }

  // ── Level 2: address + NOK + employment ──────────────────────────────────

  async submitLevel2(userId: string, input: Level2Input): Promise<{ kycLevel: number }> {
    const dob = new Date(input.dob);
    const ageMs = Date.now() - dob.getTime();
    const ageYears = ageMs / (365.25 * 24 * 60 * 60 * 1000);
    if (ageYears < 18) {
      throw new BadRequestException('You must be at least 18 years old.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId }, select: { kycLevel: true },
    });
    if (!user) throw new NotFoundException('User not found.');
    if (user.kycLevel < 1) {
      throw new BadRequestException('Level 1 KYC (NIN) must be completed before Level 2.');
    }
    if (user.kycLevel >= 2) {
      return { kycLevel: user.kycLevel };
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.userProfile.update({
        where: { userId },
        data: {
          dob,
          address: input.address,
          city: input.city,
          state: input.state,
          postalCode: input.postalCode,
          nextOfKinName: input.nextOfKinName,
          nextOfKinPhone: input.nextOfKinPhone,
          nextOfKinRelationship: input.nextOfKinRelationship,
          ...(input.occupation ? { occupation: input.occupation } : {}),
          ...(input.employerName ? { employerName: input.employerName } : {}),
          ...(input.incomeRange ? { incomeRange: input.incomeRange } : {}),
        },
      });
      await tx.user.update({ where: { id: userId }, data: { kycLevel: 2 } });
    });

    this.logger.log(`User ${userId} upgraded to KYC Level 2`);
    return { kycLevel: 2 };
  }

  // ── Level 3: BVN ─────────────────────────────────────────────────────────

  async verifyBvn(userId: string, bvn: string): Promise<{ verified: boolean }> {
    if (!/^\d{11}$/.test(bvn)) {
      throw new BadRequestException('BVN must be exactly 11 digits.');
    }

    const alreadyDone = await this.prisma.identityVerification.findFirst({
      where: { userId, checkType: VerificationCheckType.BVN, status: VerificationStatus.VERIFIED },
    });
    if (alreadyDone) throw new ConflictException('BVN already verified for this account.');

    const user = await this.prisma.user.findUnique({
      where: { id: userId }, select: { kycLevel: true },
    });
    if (!user) throw new NotFoundException('User not found.');
    if (user.kycLevel < 2) {
      throw new BadRequestException('Level 2 KYC must be completed before BVN verification.');
    }

    const result = await this.identityAdapter.verifyBvn(bvn, userId);

    if (!result.valid) {
      await this.prisma.identityVerification.create({
        data: {
          userId, provider: 'dojah', reference: result.reference,
          checkType: VerificationCheckType.BVN, status: VerificationStatus.FAILED,
          rawResponseJsonb: result.rawResponse as object,
        },
      });
      throw new BadRequestException('BVN could not be verified. Please check and try again.');
    }

    const bvnEnc = this.encrypt(bvn);
    await this.prisma.$transaction(async (tx) => {
      await tx.identityVerification.create({
        data: {
          userId, provider: 'dojah', reference: result.reference,
          checkType: VerificationCheckType.BVN, status: VerificationStatus.VERIFIED,
          rawResponseJsonb: result.rawResponse as object, verifiedAt: new Date(),
        },
      });
      await tx.userPii.upsert({
        where: { userId }, create: { userId, bvnEnc }, update: { bvnEnc },
      });
      await this.upgradeLevelIfEligible(tx, userId);
    });

    this.logger.log(`BVN verified for user ${userId}`);
    return { verified: true };
  }

  // ── Level 3: liveness initiation ─────────────────────────────────────────

  async initiateLiveness(userId: string): Promise<{ webUrl: string; reference: string }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId }, select: { kycLevel: true },
    });
    if (!user) throw new NotFoundException('User not found.');
    if (user.kycLevel < 2) {
      throw new BadRequestException('Level 2 KYC must be completed before liveness check.');
    }

    const callbackUrl = this.config.get<string>('APP_BASE_URL') + '/v1/kyc/liveness/callback';
    const session = await this.identityAdapter.initiateLiveness(userId, callbackUrl);

    // Record a pending liveness verification
    await this.prisma.identityVerification.upsert({
      where: { reference: session.reference },
      create: {
        userId, provider: 'smile_identity', reference: session.reference,
        checkType: VerificationCheckType.LIVENESS, status: VerificationStatus.PENDING,
      },
      update: { status: VerificationStatus.PENDING },
    });

    return session;
  }

  /** Called by Smile Identity webhook when liveness completes */
  async completeLiveness(reference: string, success: boolean): Promise<void> {
    const record = await this.prisma.identityVerification.findUnique({ where: { reference } });
    if (!record) {
      this.logger.warn(`Liveness callback for unknown reference: ${reference}`);
      return;
    }

    const status = success ? VerificationStatus.VERIFIED : VerificationStatus.FAILED;
    await this.prisma.$transaction(async (tx) => {
      await tx.identityVerification.update({
        where: { reference },
        data: { status, ...(success ? { verifiedAt: new Date() } : {}) },
      });
      if (success) await this.upgradeLevelIfEligible(tx, record.userId);
    });

    this.logger.log(`Liveness ${success ? 'verified' : 'failed'} for user ${record.userId}`);
  }

  // ── Level 3: PEP screening ────────────────────────────────────────────────

  async runPepCheck(userId: string): Promise<{ isPep: boolean }> {
    const [user, profile] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { kycLevel: true } }),
      this.prisma.userProfile.findUnique({ where: { userId }, select: { fullName: true } }),
    ]);

    if (!user) throw new NotFoundException('User not found.');
    if (!profile?.fullName) throw new BadRequestException('User profile incomplete.');
    if (user.kycLevel < 2) {
      throw new BadRequestException('Level 2 KYC must be completed before PEP screening.');
    }

    const alreadyDone = await this.prisma.identityVerification.findFirst({
      where: { userId, checkType: VerificationCheckType.PEP, status: VerificationStatus.VERIFIED },
    });
    if (alreadyDone) return { isPep: false };

    const result = await this.identityAdapter.runPepCheck(profile.fullName, userId);

    await this.prisma.$transaction(async (tx) => {
      await tx.identityVerification.create({
        data: {
          userId, provider: 'prembly', reference: result.reference,
          checkType: VerificationCheckType.PEP,
          status: result.isPep ? VerificationStatus.FAILED : VerificationStatus.VERIFIED,
          rawResponseJsonb: result.rawResponse as object,
          verifiedAt: result.isPep ? undefined : new Date(),
        },
      });
      if (!result.isPep) await this.upgradeLevelIfEligible(tx, userId);
    });

    if (result.isPep) {
      this.logger.warn(`PEP match for user ${userId} — manual review required`);
    }

    return { isPep: result.isPep };
  }

  // ── Status ────────────────────────────────────────────────────────────────

  async getStatus(userId: string) {
    const [user, verifications] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { kycLevel: true },
      }),
      this.prisma.identityVerification.findMany({
        where: { userId },
        select: { checkType: true, status: true, verifiedAt: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const dailyLimitKobo = KYC_LIMITS[user.kycLevel] ?? BigInt(0);

    return {
      kycLevel: user.kycLevel,
      dailyLimitKobo: dailyLimitKobo.toString(),
      checks: verifications.map((v) => ({
        type: v.checkType,
        status: v.status,
        verifiedAt: v.verifiedAt,
      })),
    };
  }

  // ── Internals ──────────────────────────────────────────────────────────────

  private async upgradeLevelIfEligible(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    userId: string,
  ): Promise<void> {
    const user = await tx.user.findUniqueOrThrow({
      where: { id: userId }, select: { kycLevel: true },
    });

    const verified = await tx.identityVerification.findMany({
      where: { userId, status: VerificationStatus.VERIFIED },
      select: { checkType: true },
    });
    const types = new Set(verified.map((v) => v.checkType));

    // Level 1: NIN verified
    if (user.kycLevel < 1 && types.has(VerificationCheckType.NIN)) {
      await tx.user.update({ where: { id: userId }, data: { kycLevel: 1 } });
      this.logger.log(`User ${userId} → KYC Level 1`);
    }

    // Level 3: BVN + liveness + PEP all verified (level 2 is set via submitLevel2)
    if (
      user.kycLevel < 3 &&
      types.has(VerificationCheckType.BVN) &&
      types.has(VerificationCheckType.LIVENESS) &&
      types.has(VerificationCheckType.PEP)
    ) {
      await tx.user.update({ where: { id: userId }, data: { kycLevel: 3 } });
      this.logger.log(`User ${userId} → KYC Level 3`);
    }
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv(PII_ALGORITHM, this.piiKey, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${encrypted.toString('hex')}:${tag.toString('hex')}`;
  }

  decrypt(enc: string): string {
    const [ivHex, dataHex, tagHex] = enc.split(':');
    const iv = Buffer.from(ivHex, 'hex');
    const data = Buffer.from(dataHex, 'hex');
    const tag = Buffer.from(tagHex, 'hex');
    const decipher = createDecipheriv(PII_ALGORITHM, this.piiKey, iv);
    decipher.setAuthTag(tag);
    return decipher.update(data) + decipher.final('utf8');
  }
}
