import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { SettingsService } from './settings.service';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makePrisma() {
  return {
    user: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({
        id: 'u-1',
        email: 'test@example.com',
        phone: '08012345678',
        kycLevel: 1,
        status: 'ACTIVE',
        pinHash: 'hash123',
        passwordHash: 'phash123',
        profile: { fullName: 'Test User', avatarUrl: null, dob: null, gender: null, occupation: null, address: null, city: null, state: null, postalCode: null },
      }),
      findUnique: vi.fn().mockResolvedValue({ passwordHash: 'phash123', unallocatedKobo: 0n }),
      update: vi.fn().mockResolvedValue({}),
    },
    userProfile: {
      upsert: vi.fn().mockResolvedValue({}),
    },
    device: {
      findMany: vi.fn().mockResolvedValue([
        { id: 'd-1', deviceId: 'dev-abc', fingerprint: 'fp1', platform: 'web', userAgent: null, lastSeen: new Date(), trustedAt: null, revokedAt: null, createdAt: new Date() },
      ]),
      findFirst: vi.fn().mockResolvedValue({ id: 'd-1', deviceId: 'dev-abc', platform: 'web', revokedAt: null }),
      update: vi.fn().mockResolvedValue({ id: 'd-1', deviceId: 'dev-abc', fingerprint: 'fp1', platform: 'web', userAgent: null, lastSeen: new Date(), trustedAt: new Date(), revokedAt: null, createdAt: new Date() }),
    },
    session: {
      findMany: vi.fn().mockResolvedValue([
        { id: 's-1', deviceId: 'd-1', issuedAt: new Date(), expiredAt: new Date(Date.now() + 86400000), device: { platform: 'web' } },
      ]),
      findFirst: vi.fn().mockResolvedValue({ id: 's-1', userId: 'u-1' }),
      update: vi.fn().mockResolvedValue({}),
      updateMany: vi.fn().mockResolvedValue({ count: 2 }),
    },
    wallet: {
      findUnique: vi.fn().mockResolvedValue({ unallocatedKobo: 0n }),
    },
    $transaction: vi.fn().mockImplementation(async (ops: unknown[]) =>
      Promise.all(ops.map((o) => (o instanceof Promise ? o : Promise.resolve(o)))),
    ),
  };
}

function makePinService(valid = true) {
  return {
    hash: vi.fn().mockResolvedValue('newhash'),
    verify: vi.fn().mockResolvedValue(valid),
  };
}

function makePasswordService(valid = true) {
  return {
    hash: vi.fn().mockResolvedValue('newphash'),
    verify: vi.fn().mockResolvedValue(valid),
  };
}

function makeService(prismaOverrides = {}, pinValid = true, passwordValid = true) {
  const prisma = { ...makePrisma(), ...prismaOverrides };
  const pinService = makePinService(pinValid);
  const passwordService = makePasswordService(passwordValid);
  const service = new SettingsService(prisma as never, pinService as never, passwordService as never);
  return { service, prisma, pinService, passwordService };
}

// ── getProfile ────────────────────────────────────────────────────────────────

describe('SettingsService.getProfile', () => {
  it('returns profile for user', async () => {
    const { service } = makeService();
    const result = await service.getProfile('u-1');
    expect(result.email).toBe('test@example.com');
    expect(result.fullName).toBe('Test User');
    expect(result.kycLevel).toBe(1);
  });
});

// ── updateProfile ─────────────────────────────────────────────────────────────

describe('SettingsService.updateProfile', () => {
  it('upserts profile and returns updated view', async () => {
    const { service, prisma } = makeService();
    await service.updateProfile('u-1', { fullName: 'New Name' });
    expect(prisma.userProfile.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u-1' } }),
    );
  });
});

// ── changePin ─────────────────────────────────────────────────────────────────

describe('SettingsService.changePin', () => {
  it('changes PIN successfully', async () => {
    const { service, prisma, pinService } = makeService();
    await service.changePin('u-1', '123456', '654321');
    expect(pinService.verify).toHaveBeenCalledWith('123456', 'hash123');
    expect(pinService.hash).toHaveBeenCalledWith('654321');
    expect(prisma.user.update).toHaveBeenCalled();
  });

  it('throws UnauthorizedException for wrong current PIN', async () => {
    const { service } = makeService({}, false);
    await expect(service.changePin('u-1', 'wrong', '654321')).rejects.toThrow(UnauthorizedException);
  });

  it('throws BadRequestException if new PIN is not 6 digits', async () => {
    const { service } = makeService();
    await expect(service.changePin('u-1', '123456', '123')).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException if no PIN set on account', async () => {
    const { service } = makeService({
      user: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({ pinHash: null }),
        update: vi.fn(),
      },
    });
    await expect(service.changePin('u-1', '123456', '654321')).rejects.toThrow(BadRequestException);
  });
});

// ── changePassword ─────────────────────────────────────────────────────────────

describe('SettingsService.changePassword', () => {
  it('changes password successfully', async () => {
    const { service, prisma, passwordService } = makeService();
    await service.changePassword('u-1', 'oldpass', 'newpassword');
    expect(passwordService.verify).toHaveBeenCalled();
    expect(passwordService.hash).toHaveBeenCalledWith('newpassword');
    expect(prisma.user.update).toHaveBeenCalled();
  });

  it('throws UnauthorizedException for wrong current password', async () => {
    const { service } = makeService({}, true, false);
    await expect(service.changePassword('u-1', 'wrong', 'newpassword')).rejects.toThrow(UnauthorizedException);
  });

  it('throws BadRequestException if new password too short', async () => {
    const { service } = makeService();
    await expect(service.changePassword('u-1', 'oldpass', 'short')).rejects.toThrow(BadRequestException);
  });
});

// ── listDevices ───────────────────────────────────────────────────────────────

describe('SettingsService.listDevices', () => {
  it('returns device list with isCurrent flag', async () => {
    const { service } = makeService();
    const result = await service.listDevices('u-1', 'dev-abc');
    expect(result).toHaveLength(1);
    expect(result[0].isCurrent).toBe(true);
  });

  it('marks non-current device correctly', async () => {
    const { service } = makeService();
    const result = await service.listDevices('u-1', 'other-device');
    expect(result[0].isCurrent).toBe(false);
  });
});

// ── revokeDevice ──────────────────────────────────────────────────────────────

describe('SettingsService.revokeDevice', () => {
  it('revokes device and sessions', async () => {
    const { service, prisma } = makeService();
    await service.revokeDevice('u-1', 'd-1', 'other-device');
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it('throws NotFoundException for unknown device', async () => {
    const { service } = makeService({ device: { findFirst: vi.fn().mockResolvedValue(null), update: vi.fn(), findMany: vi.fn() } });
    await expect(service.revokeDevice('u-1', 'bad-id', 'other')).rejects.toThrow(NotFoundException);
  });

  it('throws BadRequestException when revoking current device', async () => {
    const { service } = makeService();
    await expect(service.revokeDevice('u-1', 'd-1', 'dev-abc')).rejects.toThrow(BadRequestException);
  });
});

// ── listSessions ──────────────────────────────────────────────────────────────

describe('SettingsService.listSessions', () => {
  it('returns active sessions', async () => {
    const { service } = makeService();
    const result = await service.listSessions('u-1', 's-1');
    expect(result).toHaveLength(1);
    expect(result[0].isCurrent).toBe(true);
  });
});

// ── revokeAllOtherSessions ────────────────────────────────────────────────────

describe('SettingsService.revokeAllOtherSessions', () => {
  it('revokes all sessions except current', async () => {
    const { service, prisma } = makeService();
    const result = await service.revokeAllOtherSessions('u-1', 's-current');
    expect(prisma.session.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u-1', id: { not: 's-current' }, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(result.count).toBe(2);
  });
});

// ── requestAccountClosure ─────────────────────────────────────────────────────

describe('SettingsService.requestAccountClosure', () => {
  it('closes account with zero balance', async () => {
    const { service, prisma } = makeService();
    await service.requestAccountClosure('u-1', 'correctpassword');
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'CLOSED' } }),
    );
  });

  it('throws BadRequestException when wallet has balance', async () => {
    const { service } = makeService({
      wallet: { findUnique: vi.fn().mockResolvedValue({ unallocatedKobo: 50000n }) },
    });
    await expect(service.requestAccountClosure('u-1', 'correctpassword')).rejects.toThrow(BadRequestException);
  });

  it('throws UnauthorizedException for wrong password', async () => {
    const { service } = makeService({}, true, false);
    await expect(service.requestAccountClosure('u-1', 'wrongpassword')).rejects.toThrow(UnauthorizedException);
  });
});
