import { describe, it, expect } from 'vitest';
import {
  nairaStringToKobo,
  koboToNairaString,
  addKobo,
  subtractKobo,
  percentOfKobo,
} from './index';

describe('nairaStringToKobo', () => {
  it('converts whole naira', () => {
    expect(nairaStringToKobo('1')).toBe(100n);
  });
  it('converts naira with kobo', () => {
    expect(nairaStringToKobo('1.50')).toBe(150n);
  });
  it('strips commas', () => {
    expect(nairaStringToKobo('1,234.56')).toBe(123456n);
  });
  it('handles single decimal place', () => {
    expect(nairaStringToKobo('1.5')).toBe(150n);
  });
  it('handles zero', () => {
    expect(nairaStringToKobo('0')).toBe(0n);
  });
  it('throws on invalid input', () => {
    expect(() => nairaStringToKobo('abc')).toThrow(RangeError);
  });
  it('throws on negative string', () => {
    expect(() => nairaStringToKobo('-1')).toThrow(RangeError);
  });
  it('throws on three decimal places', () => {
    expect(() => nairaStringToKobo('1.123')).toThrow(RangeError);
  });
});

describe('koboToNairaString', () => {
  it('formats zero', () => {
    expect(koboToNairaString(0n)).toBe('₦0.00');
  });
  it('formats a round naira amount', () => {
    expect(koboToNairaString(100n)).toBe('₦1.00');
  });
  it('formats with kobo', () => {
    expect(koboToNairaString(123456n)).toBe('₦1,234.56');
  });
  it('formats large amounts with commas', () => {
    expect(koboToNairaString(24000000n)).toBe('₦240,000.00');
  });
  it('handles negative amounts', () => {
    expect(koboToNairaString(-150n)).toBe('-₦1.50');
  });
});

describe('addKobo', () => {
  it('adds two amounts', () => {
    expect(addKobo(100n, 200n)).toBe(300n);
  });
  it('adds zero', () => {
    expect(addKobo(500n, 0n)).toBe(500n);
  });
});

describe('subtractKobo', () => {
  it('subtracts correctly', () => {
    expect(subtractKobo(300n, 100n)).toBe(200n);
  });
  it('allows subtracting exact amount', () => {
    expect(subtractKobo(100n, 100n)).toBe(0n);
  });
  it('throws when result would be negative', () => {
    expect(() => subtractKobo(50n, 100n)).toThrow(RangeError);
  });
});

describe('percentOfKobo', () => {
  it('calculates 50%', () => {
    expect(percentOfKobo(1000n, 50)).toBe(500n);
  });
  it('calculates 25%', () => {
    expect(percentOfKobo(10000n, 25)).toBe(2500n);
  });
  it('rounds down on fractional kobo', () => {
    expect(percentOfKobo(1n, 50)).toBe(0n); // 0.5 kobo floors to 0
  });
  it('throws on percent > 100', () => {
    expect(() => percentOfKobo(1000n, 101)).toThrow(RangeError);
  });
  it('throws on negative percent', () => {
    expect(() => percentOfKobo(1000n, -1)).toThrow(RangeError);
  });
});
