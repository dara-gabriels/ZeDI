/**
 * @zedi/shared-types
 *
 * DTOs and interfaces shared between apps/web and apps/api.
 * All monetary amounts are represented as bigint kobo (₦1 = 100n kobo).
 * Never use `number` for money here — use `bigint`.
 *
 * Types are organised by domain. Add a new file per domain and re-export below.
 */

export * from './money';
export * from './wallet';
export * from './expense';
export * from './transaction';
export * from './kyc';
export * from './auth';
