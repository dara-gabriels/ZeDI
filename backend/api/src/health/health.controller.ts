import { Controller, Get } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  MemoryHealthIndicator,
} from '@nestjs/terminus';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import { Inject } from '@nestjs/common';
import type Redis from 'ioredis';

/**
 * GET /v1/health — liveness/readiness probe.
 * Checks: Database, Redis, Memory
 */
@Controller('health')
export class HealthController {
  constructor(
    private health: HealthCheckService,
    private prisma: PrismaService,
    private memory: MemoryHealthIndicator,
    @Inject(REDIS_CLIENT) private redis: Redis,
  ) {}

  @Get()
  @HealthCheck()
  async check() {
    return this.health.check([
      // Database health check
      async () => {
        try {
          await this.prisma.$queryRaw`SELECT 1`;
          return { database: { status: 'up' } };
        } catch {
          return { database: { status: 'down' } };
        }
      },
      // Redis health check
      async () => {
        try {
          await this.redis.ping();
          return { redis: { status: 'up' } };
        } catch {
          return { redis: { status: 'down' } };
        }
      },
      // Memory health check
      () => this.memory.checkHeap('memory_heap', 150 * 1024 * 1024), // 150MB
    ]);
  }

  /** Readiness probe - checks if app is ready to accept traffic */
  @Get('ready')
  @HealthCheck()
  async ready() {
    return this.health.check([
      async () => {
        try {
          await this.prisma.$queryRaw`SELECT 1`;
          await this.redis.ping();
          return { ready: { status: 'up' } };
        } catch {
          return { ready: { status: 'down' } };
        }
      },
    ]);
  }

  /** Liveness probe - basic check if app is running */
  @Get('live')
  @HealthCheck()
  live() {
    return this.health.check([]);
  }
}
