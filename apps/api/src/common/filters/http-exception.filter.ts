import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('HTTP');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse =
      exception instanceof HttpException
        ? exception.getResponse()
        : 'Internal server error';

    let message: string;
    let errors: string[] | undefined;
    let details: Record<string, unknown> | undefined;

    if (typeof exceptionResponse === 'string') {
      message = exceptionResponse;
    } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
      const res = exceptionResponse as Record<string, any>;
      if (Array.isArray(res.message)) {
        message = 'Validation failed';
        errors = res.message;
      } else {
        message = res.message || 'An error occurred';
      }
      if (res.details && typeof res.details === 'object') {
        details = res.details;
      }
    } else {
      message = 'An error occurred';
    }

    const userId = (request as any).user?.id || 'anonymous';

    if (status >= 500) {
      this.logger.error(
        `${request.method} ${request.originalUrl} ${status} - User: ${userId} - ${message}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    } else {
      this.logger.warn(
        `${request.method} ${request.originalUrl} ${status} - User: ${userId} - ${message}${errors ? ' - ' + JSON.stringify(errors) : ''}`,
      );
    }

    response.status(status).json({
      success: false,
      data: null,
      message,
      statusCode: status,
      ...(errors && { errors }),
      ...(details && { details }),
      timestamp: new Date().toISOString(),
    });
  }
}
