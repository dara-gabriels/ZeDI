import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AdminService } from './admin.service';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 'u-1',
    email: 'user@example.com',
    phone: '08012345678',
    kycLevel: 1,
    status: 'ACTIVE',
    isAdmin: false,
    createdAt: new Date(),
    profile: { fullName: 'Test User' },
    wallet: { unallocatedKobo: BigInt(0) },
    sessions: [],
    devices: [],
    identityVerifications: [],
    ...overrides,
  };
}

function makePrisma() {
  return {
    user: {
      count: vi.fn().mockResolvedValue(10),
      findMany: vi.fn().mockResolvedValue([makeUser()]),
      findUnique: vi.fn().mockResolvedValue(makeUser()),
      update: vi.fn().mockResolvedValue({}),
    },
    wallet: {
      aggregate: vi.fn().mockResolvedValue({ _sum: { unallocatedKobo: BigInt(500_000) } }),
    },
    supportTicket: {
      count: vi.fn().mockResolvedValue(3),
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue({ id: 't-1', status: 'OPEN' }),
      update: vi.fn().mockResolvedValue({}),
    },
    identityVerification: {
      count: vi.fn().mockResolvedValue(2),
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue({ reference: 'ref-1', userId: 'u-1', status: 'PENDING' }),
      update: vi.fn().mockResolvedValue({}),
    },
    ticketReply: {
      create: vi.fn().mockResolvedValue({ id: 'r-1' }),
    },
  };
}

function makeService() {
  const prisma = makePrisma();
  const service = new AdminService(prisma as never);
  return { service, prisma };
}

// ── getStats ──────────────────────────────────────────────────────────────────

describe('AdminService.getStats', () => {
  it('returns dashboard stats', async () => {
    const { service } = makeService();
    const result = await service.getStats();
    expect(result.totalUsers).toBe(10);
    expect(result.openTickets).toBe(3);
    expect(result.pendingKycVerifications).toBe(2);
    expect(result.totalWalletBalanceKobo).toBe('500000');
  });
});

// ── listUsers ─────────────────────────────────────────────────────────────────

describe('AdminService.listUsers', () => {
  it('returns paginated users', async () => {
    const { service } = makeService();
    const result = await service.listUsers({ page: 1, limit: 10 });
    expect(result.users).toHaveLength(1);
    expect(result.users[0].email).toBe('user@example.com');
    expect(result.total).toBe(10);
    expect(result.page).toBe(1);
  });

  it('caps limit at 100', async () => {
    const { service, prisma } = makeService();
    await service.listUsers({ limit: 500 });
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 100 }),
    );
  });
});

// ── getUserDetail ─────────────────────────────────────────────────────────────

describe('AdminService.getUserDetail', () => {
  it('returns user detail with sessions and devices', async () => {
    const { service } = makeService();
    const result = await service.getUserDetail('u-1');
    expect(result.id).toBe('u-1');
    expect(result.email).toBe('user@example.com');
  });

  it('throws NotFoundException for unknown user', async () => {
    const { service: s, prisma } = makeService();
    (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    await expect(s.getUserDetail('bad-id')).rejects.toThrow(NotFoundException);
  });
});

// ── suspendUser ───────────────────────────────────────────────────────────────

describe('AdminService.suspendUser', () => {
  it('suspends a user', async () => {
    const { service, prisma } = makeService();
    await service.suspendUser('admin-1', 'u-1', 'Fraud detected');
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u-1' },
      data: { status: 'SUSPENDED' },
    });
  });

  it('throws BadRequestException when suspending self', async () => {
    const { service } = makeService();
    await expect(service.suspendUser('u-1', 'u-1', 'reason')).rejects.toThrow(BadRequestException);
  });

  it('throws BadRequestException when suspending another admin', async () => {
    const { service, prisma } = makeService();
    (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(makeUser({ isAdmin: true }));
    await expect(service.suspendUser('admin-1', 'u-1', 'reason')).rejects.toThrow(BadRequestException);
  });

  it('throws NotFoundException for unknown user', async () => {
    const { service, prisma } = makeService();
    (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    await expect(service.suspendUser('admin-1', 'bad-id', 'reason')).rejects.toThrow(NotFoundException);
  });
});

// ── unsuspendUser ─────────────────────────────────────────────────────────────

describe('AdminService.unsuspendUser', () => {
  it('unsuspends a suspended user', async () => {
    const { service, prisma } = makeService();
    (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(makeUser({ status: 'SUSPENDED' }));
    await service.unsuspendUser('admin-1', 'u-1');
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u-1' },
      data: { status: 'ACTIVE' },
    });
  });

  it('throws BadRequestException if user is not suspended', async () => {
    const { service } = makeService();
    await expect(service.unsuspendUser('admin-1', 'u-1')).rejects.toThrow(BadRequestException);
  });
});

// ── KYC queue ─────────────────────────────────────────────────────────────────

describe('AdminService.getKycQueue', () => {
  it('returns pending verifications', async () => {
    const { service, prisma } = makeService();
    (prisma.identityVerification.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([
      {
        userId: 'u-1',
        checkType: 'NIN',
        createdAt: new Date(),
        reference: 'ref-1',
        user: { email: 'user@example.com', kycLevel: 0, profile: { fullName: 'Test' } },
      },
    ]);
    const result = await service.getKycQueue();
    expect(result).toHaveLength(1);
    expect(result[0].verificationType).toBe('NIN');
  });
});

describe('AdminService.approveKyc', () => {
  it('approves a pending verification', async () => {
    const { service, prisma } = makeService();
    await service.approveKyc('admin-1', 'ref-1');
    expect(prisma.identityVerification.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'VERIFIED' }) }),
    );
  });

  it('throws NotFoundException for unknown reference', async () => {
    const { service, prisma } = makeService();
    (prisma.identityVerification.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    await expect(service.approveKyc('admin-1', 'bad-ref')).rejects.toThrow(NotFoundException);
  });

  it('throws BadRequestException if not pending', async () => {
    const { service, prisma } = makeService();
    (prisma.identityVerification.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({ status: 'VERIFIED' });
    await expect(service.approveKyc('admin-1', 'ref-1')).rejects.toThrow(BadRequestException);
  });
});

// ── Tickets ───────────────────────────────────────────────────────────────────

describe('AdminService.resolveTicket', () => {
  it('resolves an open ticket', async () => {
    const { service, prisma } = makeService();
    await service.resolveTicket('admin-1', 't-1');
    expect(prisma.supportTicket.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'RESOLVED' }) }),
    );
  });

  it('throws NotFoundException for unknown ticket', async () => {
    const { service, prisma } = makeService();
    (prisma.supportTicket.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    await expect(service.resolveTicket('admin-1', 'bad-id')).rejects.toThrow(NotFoundException);
  });
});

// ── overrideKycLevel ──────────────────────────────────────────────────────────

describe('AdminService.overrideKycLevel', () => {
  it('overrides KYC level', async () => {
    const { service, prisma } = makeService();
    await service.overrideKycLevel('admin-1', 'u-1', 2, 'Manual review passed');
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u-1' },
      data: { kycLevel: 2 },
    });
  });

  it('throws BadRequestException for invalid level', async () => {
    const { service } = makeService();
    await expect(service.overrideKycLevel('admin-1', 'u-1', 5, 'reason')).rejects.toThrow(BadRequestException);
  });

  it('throws NotFoundException for unknown user', async () => {
    const { service, prisma } = makeService();
    (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    await expect(service.overrideKycLevel('admin-1', 'bad-id', 1, 'reason')).rejects.toThrow(NotFoundException);
  });
});
