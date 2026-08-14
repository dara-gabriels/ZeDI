import { describe, it, expect, vi } from 'vitest';
import { FailoverSmsProvider } from './failover-sms.provider';
import type { SmsAdapter } from './sms.adapter';

function makeAdapter(behavior: 'success' | 'throws', reference = 'ref') {
  return {
    sendOtp: vi.fn().mockImplementation(async () => {
      if (behavior === 'throws') throw new Error('provider down');
      return { reference };
    }),
  } satisfies SmsAdapter;
}

describe('FailoverSmsProvider', () => {
  it('returns the primary result directly on success', async () => {
    const primary = makeAdapter('success', 'termii-ref');
    const secondary = makeAdapter('success', 'sendchamp-ref');
    const provider = new FailoverSmsProvider(primary as never, secondary as never);
    const result = await provider.sendOtp('2348011111111', '123456');
    expect(result.reference).toBe('termii-ref');
    expect(secondary.sendOtp).not.toHaveBeenCalled();
  });

  it('falls back to Sendchamp when the primary throws', async () => {
    const primary = makeAdapter('throws');
    const secondary = makeAdapter('success', 'sendchamp-ref');
    const provider = new FailoverSmsProvider(primary as never, secondary as never);
    const result = await provider.sendOtp('2348011111111', '123456');
    expect(result.reference).toBe('sendchamp-ref');
    expect(secondary.sendOtp).toHaveBeenCalledWith('2348011111111', '123456');
  });

  it('propagates the primary error when both providers throw', async () => {
    const primary = makeAdapter('throws');
    const secondary = { sendOtp: vi.fn().mockRejectedValue(new Error('sendchamp also down')) };
    const provider = new FailoverSmsProvider(primary as never, secondary as never);
    await expect(provider.sendOtp('2348011111111', '123456')).rejects.toThrow('provider down');
  });
});
