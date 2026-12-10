import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DemoController } from './demo.controller';
import { DemoSeedService } from './demo-seed.service';

// The real seed service pulls in every feature module; the controller only
// needs something with a reset().
jest.mock('./demo-seed.service', () => ({ DemoSeedService: class {} }));

describe('DemoController', () => {
  const summary = {
    users: 9,
    buildings: 3,
    requests: 10,
    announcements: 4,
    expenses: 8,
  };

  function build(env: Record<string, string | undefined>) {
    const config = {
      get: (key: string) => env[key],
    } as unknown as ConfigService;
    const reset = jest.fn().mockResolvedValue(summary);
    const seed = { reset } as unknown as DemoSeedService;
    return { controller: new DemoController(config, seed), reset };
  }

  it('is a 404 outside demo mode, even with the right token', async () => {
    const { controller, reset } = build({ DEMO_RESET_TOKEN: 'secret' });
    await expect(controller.reset('secret')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(reset).not.toHaveBeenCalled();
  });

  it('is a 404 in demo mode when no token is configured', async () => {
    const { controller, reset } = build({ DEMO_MODE: 'true' });
    await expect(controller.reset(undefined)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(controller.reset('')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(reset).not.toHaveBeenCalled();
  });

  it.each([undefined, '', 'wrong', 'secret-but-longer'])(
    'rejects token %p with 401',
    async (token) => {
      const { controller, reset } = build({
        DEMO_MODE: 'true',
        DEMO_RESET_TOKEN: 'secret',
      });
      await expect(controller.reset(token)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(reset).not.toHaveBeenCalled();
    },
  );

  it('reseeds with the right token', async () => {
    const { controller, reset } = build({
      DEMO_MODE: 'true',
      DEMO_RESET_TOKEN: 'secret',
    });
    await expect(controller.reset('secret')).resolves.toEqual(summary);
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
