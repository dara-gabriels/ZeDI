import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import type { FastifyRequest } from 'fastify';

interface RequestLog {
  method: string;
  path: string;
  userId?: string;
  durationMs: number;
  statusCode: number;
  requestId: string;
  timestamp: string;
}

/**
 * HTTP request logging interceptor.
 * Logs all incoming requests with structured JSON format.
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const httpContext = context.switchToHttp();
    const request = httpContext.getRequest<FastifyRequest & { user?: { sub: string } }>();

    const start = Date.now();
    const requestId = request.id?.toString() ?? Math.random().toString(36).substring(7);
    const userId = request.user?.sub;

    // Log request start
    this.logger.log({
      type: 'request_start',
      method: request.method,
      path: request.url,
      userId,
      requestId,
      timestamp: new Date().toISOString(),
    });

    return next.handle().pipe(
      tap({
        next: () => {
          const duration = Date.now() - start;
          const response = httpContext.getResponse<{ statusCode: number }>();

          const log: RequestLog = {
            method: request.method,
            path: request.url,
            userId,
            durationMs: duration,
            statusCode: response.statusCode ?? 200,
            requestId,
            timestamp: new Date().toISOString(),
          };

          if (response.statusCode >= 400) {
            this.logger.warn(log, `${request.method} ${request.url} ${response.statusCode} ${duration}ms`);
          } else {
            this.logger.log(log, `${request.method} ${request.url} ${response.statusCode} ${duration}ms`);
          }
        },
        error: (error: { status?: number; message?: string }) => {
          const duration = Date.now() - start;
          const status = error.status ?? 500;

          this.logger.error(
            {
              type: 'request_error',
              method: request.method,
              path: request.url,
              userId,
              statusCode: status,
              durationMs: duration,
              error: error.message,
              requestId,
              timestamp: new Date().toISOString(),
            },
            `${request.method} ${request.url} ${status} ${duration}ms - ${error.message}`,
          );
        },
      }),
    );
  }
}
