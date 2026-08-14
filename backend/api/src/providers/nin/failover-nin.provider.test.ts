import { describe, it, expect, vi } from 'vitest';
import { FailoverNinProvider } from './failover-nin.provider';
import type { NinAdapter, NinLookupResult } from './nin.adapter';

function makeAdapter(behavior: 'valid' | 'invalid' | 'throws') {
  return {
    verify: vi.fn().mockImplementation(async () => {
      if (behavior === 'throws') throw new Error('provider down');
      return { valid: behavior === 'valid', firstName: 'John', lastName: 'Doe', reference: 'ref', rawResponse: {} } as NinLookupResult;
    }),
  } satisfies NinAdapter;
}

describe('FailoverNinProvider', () => {
  it('returns the primary result directly on success', async () => {
    const primary = makeAdapter('valid');
    const secondary = makeAdapter('valid');
    const provider = new FailoverNinProvider(primary as never, secondary as never);
    const result = await provider.verify('12345678901');
    expect(result.valid).toBe(true);
    expect(secondary.verify).not.toHaveBeenCalled();
  });

  it('does NOT fall back when the primary returns a clean "not valid" result', async () => {
    // A NIN that doesn't match any record is a legitimate business outcome,
    // not a provider failure — retrying it elsewhere wouldn't change the answer.
    const primary = makeAdapter('invalid');
    const secondary = makeAdapter('valid');
    const provider = new FailoverNinProvider(primary as never, secondary as never);
    const result = await provider.verify('00000000000');
    expect(result.valid).toBe(false);
    expect(secondary.verify).not.toHaveBeenCalled();
  });

  it('falls back to VerifyMe when the primary throws', async () => {
    const primary = makeAdapter('throws');
    const secondary = makeAdapter('valid');
    const provider = new FailoverNinProvider(primary as never, secondary as never);
    const result = await provider.verify('12345678901');
    expect(result.valid).toBe(true);
    expect(secondary.verify).toHaveBeenCalledWith('12345678901');
  });

  it('propagates the primary error when both providers throw', async () => {
    const primary = makeAdapter('throws');
    const secondary = { verify: vi.fn().mockRejectedValue(new Error('verifyme also down')) };
    const provider = new FailoverNinProvider(primary as never, secondary as never);
    await expect(provider.verify('12345678901')).rejects.toThrow('provider down');
  });
});
