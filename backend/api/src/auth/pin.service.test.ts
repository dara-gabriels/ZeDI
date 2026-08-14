import { describe, it, expect } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { PinService } from './pin.service';

const MOCK_PEPPER = 'b'.repeat(64);

function makeService() {
  const config = { get: (_key: string) => MOCK_PEPPER } as any;
  return new PinService(config);
}

describe('PinService', () => {
  describe('validate', () => {
    it('accepts a valid 6-digit PIN', () => {
      expect(() => makeService().validate('123456')).not.toThrow();
    });
    it('rejects a 5-digit PIN', () => {
      expect(() => makeService().validate('12345')).toThrow(BadRequestException);
    });
    it('rejects a 7-digit PIN', () => {
      expect(() => makeService().validate('1234567')).toThrow(BadRequestException);
    });
    it('rejects letters', () => {
      expect(() => makeService().validate('12345a')).toThrow(BadRequestException);
    });
  });

  describe('hash and verify', () => {
    it('hashes and verifies correctly', async () => {
      const svc = makeService();
      const hash = await svc.hash('654321');
      expect(await svc.verify('654321', hash)).toBe(true);
    });
    it('rejects wrong PIN', async () => {
      const svc = makeService();
      const hash = await svc.hash('654321');
      expect(await svc.verify('000000', hash)).toBe(false);
    });
  });

  describe('checkLockout', () => {
    it('does not lock below threshold', () => {
      expect(makeService().checkLockout(4).shouldLock).toBe(false);
    });
    it('locks at threshold (5)', () => {
      const result = makeService().checkLockout(5);
      expect(result.shouldLock).toBe(true);
      expect(result.lockedUntil).toBeInstanceOf(Date);
      expect(result.lockedUntil!.getTime()).toBeGreaterThan(Date.now());
    });
  });
});
