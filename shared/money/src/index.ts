/**
 * @zedi/money
 *
 * The ONLY place in the codebase that converts between:
 *   - integer kobo  (bigint, used server-side and in all DB writes)
 *   - display strings ("₦1,234.56", used in UI only)
 *
 * Rules:
 *   1. All amounts entering or leaving this package are bigint kobo.
 *   2. Never use `number` for money amounts. Use `bigint`.
 *   3. Never perform arithmetic on display strings.
 *   4. The only place ÷ 100 or × 100 happens is in this package.
 */

/** ₦1 = 100 kobo */
const KOBO_PER_NAIRA = 100n;

/**
 * Convert a Naira display string ("1234.56" or "1,234.56") to integer kobo.
 * Throws if the string is not a valid non-negative naira amount.
 */
export function nairaStringToKobo(naira: string): bigint {
  const cleaned = naira.replace(/,/g, '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new RangeError(`Invalid naira string: "${naira}"`);
  }
  const [whole, fraction = '0'] = cleaned.split('.');
  const paddedFraction = fraction.padEnd(2, '0').slice(0, 2);
  return BigInt(whole) * KOBO_PER_NAIRA + BigInt(paddedFraction);
}

/**
 * Convert integer kobo to a formatted Naira display string.
 * e.g. 123456n → "₦1,234.56"
 */
export function koboToNairaString(kobo: bigint): string {
  if (kobo < 0n) {
    return '-' + koboToNairaString(-kobo);
  }
  const whole = kobo / KOBO_PER_NAIRA;
  const fraction = kobo % KOBO_PER_NAIRA;
  const fractionStr = fraction.toString().padStart(2, '0');
  const wholeFormatted = whole
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `₦${wholeFormatted}.${fractionStr}`;
}

/**
 * Convert integer kobo to a plain number (for use in chart libraries only).
 * Do NOT use this for arithmetic or storage.
 * @deprecated_for_arithmetic — use bigint operations directly.
 */
export function koboToDisplayNumber(kobo: bigint): number {
  return Number(kobo) / 100;
}

/** Add two kobo amounts. */
export function addKobo(a: bigint, b: bigint): bigint {
  return a + b;
}

/** Subtract kobo. Throws if result would be negative. */
export function subtractKobo(a: bigint, b: bigint): bigint {
  if (b > a) {
    throw new RangeError(
      `Subtraction would produce negative kobo: ${a} - ${b}`,
    );
  }
  return a - b;
}

/** Calculate percentage of a kobo amount. Rounds down (floor). */
export function percentOfKobo(kobo: bigint, percent: number): bigint {
  if (percent < 0 || percent > 100) {
    throw new RangeError(`Percent must be 0–100, got ${percent}`);
  }
  // Use integer arithmetic: (kobo * percent * 100) / 10000
  return (kobo * BigInt(Math.round(percent * 100))) / 10000n;
}
