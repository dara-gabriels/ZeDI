import { z } from 'zod';

export const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().default(3001),
  APP_URL: z.string().url(),
  FRONTEND_URL: z.string().url(),

  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),

  JWT_PRIVATE_KEY_BASE64: z.string().min(1),
  JWT_PUBLIC_KEY_BASE64: z.string().min(1),
  JWT_ACCESS_EXPIRY_SECONDS: z.coerce.number().default(900),
  JWT_REFRESH_EXPIRY_SECONDS: z.coerce.number().default(2592000),

  ARGON2_PASSWORD_PEPPER: z.string().min(32),
  ARGON2_PIN_PEPPER: z.string().min(32),

  OTP_TTL_SECONDS: z.coerce.number().default(300),
  OTP_MAX_ATTEMPTS: z.coerce.number().default(5),

  TERMII_API_KEY: z.string().optional(),
  TERMII_SENDER_ID: z.string().default('ZeDI'),
  TERMII_BASE_URL: z.string().url().default('https://api.ng.termii.com'),

  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM_EMAIL: z.string().email().default('noreply@zedi.app'),
  RESEND_FROM_NAME: z.string().default('ZeDI'),

  DOJAH_APP_ID: z.string().optional(),
  DOJAH_PRIVATE_KEY: z.string().optional(),
  DOJAH_BASE_URL: z.string().url().default('https://api.dojah.io'),

  PII_ENCRYPTION_KEY: z.string().min(32),

  RATE_LIMIT_LOGIN_PER_MIN: z.coerce.number().default(5),
  RATE_LIMIT_OTP_SEND_PER_MIN: z.coerce.number().default(3),
  RATE_LIMIT_PIN_VERIFY_PER_MIN: z.coerce.number().default(5),
});

export type AppConfig = z.infer<typeof configSchema>;
