import { Controller, Get, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { TelemetryModule } from './telemetry.module';

@Controller('metrics')
export class MetricsController {
  constructor(private telemetry: TelemetryModule) {}

  /** GET /v1/metrics — Prometheus-compatible metrics endpoint */
  @Get()
  async getMetrics(@Res() reply: FastifyReply): Promise<void> {
    const metrics = this.telemetry.exportPrometheus();
    void reply.header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    void reply.send(metrics);
  }

  /** GET /v1/metrics/json — JSON format for debugging */
  @Get('json')
  async getMetricsJson(): Promise<{
    counters: Record<string, Record<string, number>>;
    gauges: Record<string, Record<string, number>>;
    histograms: Record<string, Record<string, unknown>>;
  }> {
    return this.telemetry.getMetrics();
  }
}
