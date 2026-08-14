// OTel must be the very first import so instrumentation patches all modules
import './telemetry';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fastifyCookie = require('@fastify/cookie');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fastifyHelmet = require('@fastify/helmet');
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/http-exception.filter';
import { initSentry } from './sentry';

initSentry();

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: process.env.NODE_ENV !== 'test' }),
  );

  // Cookies — needed for HttpOnly refresh token
  await app.register(fastifyCookie);

  // Preserve the exact raw request body alongside Fastify's parsed JSON.
  // Webhook signature verification (see wallet/webhook.controller.ts) must
  // HMAC the same bytes the provider signed — re-serializing the parsed
  // object with JSON.stringify() is NOT guaranteed to reproduce those bytes
  // (key order, whitespace, and unicode escaping can all differ), which can
  // cause legitimate webhooks to fail verification. Attaching `rawBody` here
  // removes that fragility.
  app
    .getHttpAdapter()
    .getInstance()
    .addContentTypeParser(
      'application/json',
      { parseAs: 'string' },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (req: any, body: string, done: (err: Error | null, result?: unknown) => void) => {
        req.rawBody = body;
        try {
          done(null, body.length ? JSON.parse(body) : {});
        } catch (err) {
          done(err as Error, undefined);
        }
      },
    );

  // Security headers
  await app.register(fastifyHelmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
      },
    },
  });

  app.setGlobalPrefix('v1');
  app.useGlobalFilters(new GlobalExceptionFilter());

  // CORS — allow frontend and admin console
  const allowedOrigins = [
    process.env.FRONTEND_URL ?? 'http://localhost:5173',
    process.env.ADMIN_URL ?? 'http://localhost:3002',
    'http://localhost:5174', // Vite alternative port
  ];
  app.enableCors({
    origin: (origin, cb) => cb(null, !origin || allowedOrigins.includes(origin)),
    credentials: true,
  });

  const port = process.env.PORT ?? 3001;
  await app.listen(port, '0.0.0.0');
  console.log(`ZeDI API running on http://0.0.0.0:${port}/v1`);
}

bootstrap();
