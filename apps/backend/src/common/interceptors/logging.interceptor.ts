import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Request } from 'express';
import { CORRELATION_ID_HEADER } from '../middleware/correlation-id.middleware';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest<Request>();
    const { method, url } = request;
    const correlationId = (request.headers[CORRELATION_ID_HEADER] as string) || 'unknown';
    const now = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          const duration = Date.now() - now;
          this.logger.log(`[${correlationId}] ${method} ${url} completed in ${duration}ms`);
        },
        error: (error) => {
          const duration = Date.now() - now;
          this.logger.warn(`[${correlationId}] ${method} ${url} failed in ${duration}ms: ${error.message}`);
        },
      }),
    );
  }
}

