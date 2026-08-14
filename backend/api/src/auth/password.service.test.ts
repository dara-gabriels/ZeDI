import { describe, it, expect } from 'vitest';
import { PasswordService } from './password.service';

// 32-byte hex pepper (64 hex chars)
const MOCK_PEPPER = 'a'.repeat(64);

function makeService() {
  const config = { get: (_key: string) => MOCK_PEPPER } as any;
  return new PasswordService(config);
}

describe('PasswordService', () => {
  it('hashes a password', async () => {
    const hash = await makeService().hash('myPassword123');
    expect(hash).toBeTruthy();
    expect(hash).not.toContain('myPassword123');
  });

  it('verifies the correct password', async () => {
    const svc = makeService();
    const hash = await svc.hash('correctPassword');
    expect(await svc.verify('correctPassword', hash)).toBe(true);
  });

  it('rejects an incorrect password', async () => {
    const svc = makeService();
    const hash = await svc.hash('correctPassword');
    expect(await svc.verify('wrongPassword', hash)).toBe(false);
  });

  it('produces unique hashes for the same password', async () => {
    const svc = makeService();
    const h1 = await svc.hash('same');
    const h2 = await svc.hash('same');
    expect(h1).not.toBe(h2); // Argon2 uses random salt
  });
});
