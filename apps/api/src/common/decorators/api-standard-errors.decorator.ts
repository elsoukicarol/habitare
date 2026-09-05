import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';

/**
 * Attaches the standard error responses to a Swagger-decorated endpoint:
 * 400, 401, 403, 404, 409. Each points at the existing enveloped error shape
 * produced by `HttpExceptionFilter`.
 *
 * Usage:
 *   @ApiOperation(...)
 *   @ApiStandardErrors()
 *   @Post(...)
 *   createX(...) { ... }
 */
export const ApiStandardErrors = () =>
  applyDecorators(
    ApiResponse({ status: 400, description: 'Validation failed' }),
    ApiResponse({ status: 401, description: 'Missing or invalid credentials' }),
    ApiResponse({ status: 403, description: 'Forbidden' }),
    ApiResponse({ status: 404, description: 'Not found' }),
    ApiResponse({ status: 409, description: 'Conflict with current resource state' }),
  );
