import {
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { timingSafeEqual } from 'crypto';
import { Public } from '../../common/decorators/public.decorator';
import { isDemoMode } from '../../common/demo/demo';
import { AuthThrottle } from '../../common/throttle/auth-throttle';
import { DemoSeedService, type DemoSeedSummary } from './demo-seed.service';

/**
 * POST /demo/reset — wipes and reseeds the public demo. Called nightly by the
 * demo-reset GitHub workflow.
 *
 * Exists only when DEMO_MODE=true and DEMO_RESET_TOKEN is set; otherwise it
 * answers 404 like any unknown route. Left out of the OpenAPI contract: it is
 * an operations hook, not part of the product API.
 */
@ApiExcludeController()
@Controller('demo')
export class DemoController {
  constructor(
    private readonly config: ConfigService,
    private readonly seed: DemoSeedService,
  ) {}

  @Post('reset')
  @Public()
  @AuthThrottle()
  @HttpCode(HttpStatus.OK)
  async reset(
    @Headers('x-demo-reset-token') token: string | undefined,
  ): Promise<DemoSeedSummary> {
    const expected = this.config.get<string>('DEMO_RESET_TOKEN');
    if (!isDemoMode((key) => this.config.get<string>(key)) || !expected) {
      throw new NotFoundException();
    }
    if (!token || !sameSecret(token, expected)) {
      throw new UnauthorizedException();
    }
    return this.seed.reset();
  }
}

function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
