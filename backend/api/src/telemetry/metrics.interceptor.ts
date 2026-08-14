import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { TelemetryModule } from './telemetry.module';
import type { FastifyRequest } from 'fastify';

/**
 * HTTP metrics collection interceptor.
 * Records request counts, durations, and error rates.
 */
@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private telemetry: TelemetryModule) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const httpContext = context.switchToHttp();
    const request = httpContext.getRequest<FastifyRequest>();
    const start = Date.now();

    // Extract route pattern for consistent labeling
    const route = this.extractRoutePattern(request);
    const method = request.method;

    return next.handle().pipe(
      tap({
        next: () => {
          const duration = Date.now() - start;
          const response = httpContext.getResponse<{ statusCode: number }>();
          const status = response.statusCode?.toString() ?? '200';

          // Increment request counter
          this.telemetry.incrementCounter('http_requests_total', {
            method,
            route,
            status,
          });

          // Record request duration
          this.telemetry.observeHistogram(
            'http_request_duration_seconds',
            duration / 1000,
            [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
            { method, route },
          );
        },
        error: (error: { status?: number }) => {
          const duration = Date.now() - start;
          const status = (error.status ?? 500).toString();

          // Increment error counter
          this.telemetry.incrementCounter('http_requests_total', {
            method,
            route,
            status,
          });

          this.telemetry.incrementCounter('http_requests_errors_total', {
            method,
            route,
            status,
          });

          this.telemetry.observeHistogram(
            'http_request_duration_seconds',
            duration / 1000,
            [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
            { method, route },
          );
        },
      }),
    );
  }

  private extractRoutePattern(request: FastifyRequest): string {
    // Extract route from Fastify route config
    const routeConfig = (request as unknown as { routeConfig?: { url?: string } }).routeConfig;
    if (routeConfig?.url) {
      return routeConfig.url;
    }

    // Fallback: normalize the URL path
    const url = request.url ?? '/';
    const path = url.split('?')[0];

    // Replace UUIDs and IDs with placeholders for consistent metrics
    return path
      .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '/:uuid')
      .replace(/\/\d+/g, '/:id');
  }
}
