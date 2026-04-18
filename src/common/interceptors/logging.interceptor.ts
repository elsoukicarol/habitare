import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import type { Request } from 'express';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest<Request>();
    const { method, originalUrl, ip } = req;
    const userAgent = req.get('user-agent') || '';
    const userId = (req as any).user?.id || 'anonymous';

    const now = Date.now();

    this.logger.log(
      `Incoming ${method} ${originalUrl} - User: ${userId} - IP: ${ip} - UA: ${userAgent}`,
    );

    return next.handle().pipe(
      tap(() => {
        const res = context.switchToHttp().getResponse();
        const statusCode = res.statusCode;
        const duration = Date.now() - now;

        this.logger.log(
          `Outgoing ${method} ${originalUrl} ${statusCode} - ${duration}ms - User: ${userId}`,
        );
      }),
    );
  }
}
