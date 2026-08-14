import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { createHash } from 'crypto';
import { SessionService } from './session.service';

function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

describe('SessionService — token rotation', () => {
  let service: SessionService;
  let sessionMock: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    sessionMock = {
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      findMany: vi.fn(),
    };

    const prismaMock = { session: sessionMock } as any;
    const jwtMock = {
      generateRefreshToken: vi.fn().mockReturnValue({
        raw: 'new-raw-token',
        hash: 'new-hash',
        expiresAt: new Date(Date.now() + 86400000),
      }),
    } as any;

    service = new SessionService(prismaMock, jwtMock);
  });

  it('throws UnauthorizedException when refresh token is not found', async () => {
    sessionMock.findUnique.mockResolvedValue(null);
    await expect(service.rotate('bad-token')).rejects.toThrow(UnauthorizedException);
  });

  it('throws UnauthorizedException and revokes all sessions on token replay', async () => {
    const raw = 'replayed-raw-token';
    const revokedSession = {
      id: 's1',
      userId: 'u1',
      deviceId: 'd1',
      revokedAt: new Date(),   // already revoked → replay detected
      expiredAt: new Date(Date.now() + 86400000),
    };

    sessionMock.findUnique.mockImplementation(({ where }: { where: { refreshTokenHash: string } }) => {
      return where.refreshTokenHash === hashToken(raw) ? revokedSession : null;
    });
    sessionMock.updateMany.mockResolvedValue({});

    await expect(service.rotate(raw)).rejects.toThrow(UnauthorizedException);
    expect(sessionMock.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1' } }),
    );
  });

  it('throws UnauthorizedException for expired token', async () => {
    const raw = 'expired-token';
    sessionMock.findUnique.mockImplementation(({ where }: { where: { refreshTokenHash: string } }) => {
      if (where.refreshTokenHash === hashToken(raw)) {
        return {
          id: 's2',
          userId: 'u1',
          deviceId: 'd1',
          revokedAt: null,
          expiredAt: new Date(Date.now() - 1000), // expired
        };
      }
      return null;
    });

    await expect(service.rotate(raw)).rejects.toThrow(UnauthorizedException);
  });
});
