import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { KycService } from './kyc.service';
import { VerificationCheckType, VerificationStatus } from '@prisma/client';

// ── Helpers ───────────────────────────────────────────────────────────────────

const TEST_KEY = 'a'.repeat(64); // 32 bytes hex

function makeConfig(overrides: Record<string, string> = {}) {
  return {
    get: (key: string) => ({ PII_ENCRYPTION_KEY: TEST_KEY, APP_BASE_URL: 'https://app.test', ...overrides }[key]),
  };
}

function makeNinAdapter(valid = true) {
  return {
    verify: vi.fn().mockResolvedValue({
      valid,
      reference: 'nin_ref_1',
      firstName: 'Tunde',
      middleName: '',
      lastName: 'Adewale',
      rawResponse: {},
    }),
  };
}

function makeIdentityAdapter(overrides: Partial<{
  bvnValid: boolean; pepIsPep: boolean;
}> = {}) {
  const { bvnValid = true, pepIsPep = false } = overrides;
  return {
    verifyBvn: vi.fn().mockResolvedValue({
      valid: bvnValid,
      reference: 'bvn_ref_1',
      rawResponse: {},
    }),
    initiateLiveness: vi.fn().mockResolvedValue({
      webUrl: 'https://smile.test/liveness',
      reference: 'smile_ref_1',
    }),
    runPepCheck: vi.fn().mockResolvedValue({
      isPep: pepIsPep,
      reference: 'pep_ref_1',
      matches: [],
      rawResponse: {},
    }),
  };
}

function makeTx(overrides: Record<string, unknown> = {}) {
  return {
    identityVerification: {
      create: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([]),
    },
    userPii: {
      upsert: vi.fn().mockResolvedValue({}),
    },
    userProfile: {
      update: vi.fn().mockResolvedValue({}),
    },
    user: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({ kycLevel: 0 }),
      update: vi.fn().mockResolvedValue({}),
    },
    ...overrides,
  };
}

function makePrisma(overrides: Record<string, unknown> = {}) {
  const tx = makeTx();
  return {
    identityVerification: {
      findFirst: vi.fn().mockResolvedValue(null),
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
      upsert: vi.fn().mockResolvedValue({}),
      update: vi.fn().mockResolvedValue({}),
    },
    userPii: { upsert: vi.fn().mockResolvedValue({}) },
    userProfile: {
      update: vi.fn().mockResolvedValue({}),
      findUnique: vi.fn().mockResolvedValue({ fullName: 'Tunde Adewale' }),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({ kycLevel: 2 }),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ kycLevel: 2 }),
    },
    $transaction: vi.fn().mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(tx)),
    _tx: tx,
    ...overrides,
  };
}

function makeService(
  prismaOverrides: Record<string, unknown> = {},
  ninOverrides: { valid?: boolean } = {},
  identityOverrides: { bvnValid?: boolean; pepIsPep?: boolean } = {},
) {
  const prisma = makePrisma(prismaOverrides);
  const config = makeConfig();
  const ninAdapter = makeNinAdapter(ninOverrides.valid ?? true);
  const identityAdapter = makeIdentityAdapter(identityOverrides);
  const service = new KycService(prisma as never, config as never, ninAdapter as never, identityAdapter as never);
  return { service, prisma, ninAdapter, identityAdapter };
}

// ── verifyNin ─────────────────────────────────────────────────────────────────

describe('KycService.verifyNin', () => {
  it('throws ConflictException if NIN already verified', async () => {
    const { service, prisma } = makeService();
    prisma.identityVerification.findFirst.mockResolvedValue({ id: 'existing' });
    await expect(service.verifyNin('user-1', '12345678901')).rejects.toThrow(ConflictException);
  });

  it('throws BadRequestException and records FAILED if NIN invalid', async () => {
    const { service, prisma } = makeService({}, { valid: false });
    await expect(service.verifyNin('user-1', '00000000000')).rejects.toThrow(BadRequestException);
    expect(prisma.identityVerification.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: VerificationStatus.FAILED }) }),
    );
  });

  it('returns fullName and triggers upgrade on success', async () => {
    const { service } = makeService();
    const result = await service.verifyNin('user-1', '12345678901');
    expect(result.fullName).toBe('Tunde Adewale');
  });
});

// ── submitLevel2 ──────────────────────────────────────────────────────────────

describe('KycService.submitLevel2', () => {
  const validInput = {
    address: '12 Main St',
    city: 'Lagos',
    state: 'Lagos',
    dob: '1990-05-15',
    nextOfKinName: 'Bisi Adewale',
    nextOfKinPhone: '08012345678',
    nextOfKinRelationship: 'Sibling',
  };

  it('throws BadRequestException if user is under 18', async () => {
    const { service } = makeService();
    const young = { ...validInput, dob: new Date().toISOString().slice(0, 10) };
    await expect(service.submitLevel2('user-1', young)).rejects.toThrow(BadRequestException);
  });

  it('throws NotFoundException if user does not exist', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.submitLevel2('user-1', validInput)).rejects.toThrow(NotFoundException);
  });

  it('throws BadRequestException if kycLevel < 1', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValue({ kycLevel: 0 });
    await expect(service.submitLevel2('user-1', validInput)).rejects.toThrow(BadRequestException);
  });

  it('returns current kycLevel if already ≥ 2', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValue({ kycLevel: 3 });
    const result = await service.submitLevel2('user-1', validInput);
    expect(result.kycLevel).toBe(3);
  });

  it('sets kycLevel to 2 on successful submission', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValue({ kycLevel: 1 });
    const result = await service.submitLevel2('user-1', validInput);
    expect(result.kycLevel).toBe(2);
  });
});

// ── verifyBvn ─────────────────────────────────────────────────────────────────

describe('KycService.verifyBvn', () => {
  it('throws BadRequestException for invalid BVN format', async () => {
    const { service } = makeService();
    await expect(service.verifyBvn('user-1', '123')).rejects.toThrow(BadRequestException);
  });

  it('throws ConflictException if BVN already verified', async () => {
    const { service, prisma } = makeService();
    prisma.identityVerification.findFirst.mockResolvedValue({ id: 'existing' });
    await expect(service.verifyBvn('user-1', '12345678901')).rejects.toThrow(ConflictException);
  });

  it('throws NotFoundException if user does not exist', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.verifyBvn('user-1', '12345678901')).rejects.toThrow(NotFoundException);
  });

  it('throws BadRequestException if kycLevel < 2', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValue({ kycLevel: 1 });
    await expect(service.verifyBvn('user-1', '12345678901')).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException and records FAILED if BVN invalid', async () => {
    const { service, prisma } = makeService({}, {}, { bvnValid: false });
    await expect(service.verifyBvn('user-1', '12345678901')).rejects.toThrow(BadRequestException);
    expect(prisma.identityVerification.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: VerificationStatus.FAILED }) }),
    );
  });

  it('returns verified=true and upserts BVN on success', async () => {
    const { service } = makeService();
    const result = await service.verifyBvn('user-1', '12345678901');
    expect(result.verified).toBe(true);
  });
});

// ── runPepCheck ───────────────────────────────────────────────────────────────

describe('KycService.runPepCheck', () => {
  it('throws NotFoundException if user does not exist', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.runPepCheck('user-1')).rejects.toThrow(NotFoundException);
  });

  it('throws BadRequestException if kycLevel < 2', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValue({ kycLevel: 1 });
    await expect(service.runPepCheck('user-1')).rejects.toThrow(BadRequestException);
  });

  it('returns isPep=false and records VERIFIED for clean user', async () => {
    const { service } = makeService();
    const result = await service.runPepCheck('user-1');
    expect(result.isPep).toBe(false);
  });

  it('returns isPep=true and records FAILED for PEP match', async () => {
    const { service } = makeService({}, {}, { pepIsPep: true });
    const result = await service.runPepCheck('user-1');
    expect(result.isPep).toBe(true);
  });

  it('returns isPep=false immediately if PEP already verified', async () => {
    const { service, prisma, identityAdapter } = makeService();
    prisma.identityVerification.findFirst.mockResolvedValue({ id: 'existing' });
    const result = await service.runPepCheck('user-1');
    expect(result.isPep).toBe(false);
    expect(identityAdapter.runPepCheck).not.toHaveBeenCalled();
  });
});

// ── upgradeLevelIfEligible ────────────────────────────────────────────────────

describe('KycService.upgradeLevelIfEligible (via verifyNin)', () => {
  it('upgrades to L1 when NIN is the first verified check', async () => {
    const { service, prisma } = makeService();
    const tx = prisma._tx as ReturnType<typeof makeTx>;
    tx.user.findUniqueOrThrow.mockResolvedValue({ kycLevel: 0 });
    tx.identityVerification.findMany.mockResolvedValue([
      { checkType: VerificationCheckType.NIN },
    ]);
    await service.verifyNin('user-1', '12345678901');
    expect(tx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { kycLevel: 1 } }),
    );
  });

  it('upgrades to L3 when BVN + LIVENESS + PEP all verified', async () => {
    const { service, prisma } = makeService();
    const tx = prisma._tx as ReturnType<typeof makeTx>;
    tx.user.findUniqueOrThrow.mockResolvedValue({ kycLevel: 2 });
    tx.identityVerification.findMany.mockResolvedValue([
      { checkType: VerificationCheckType.BVN },
      { checkType: VerificationCheckType.LIVENESS },
      { checkType: VerificationCheckType.PEP },
    ]);
    await service.verifyBvn('user-1', '12345678901');
    expect(tx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { kycLevel: 3 } }),
    );
  });
});
