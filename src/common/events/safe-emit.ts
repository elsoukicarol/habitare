import { Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

const logger = new Logger('EventBus');

/**
 * Fire-and-forget event emission with observable listener failures.
 *
 * Uses `emitAsync` so that async `@OnEvent` listener rejections surface as
 * a rejected promise, which we then catch + log. Callers don't await — the
 * producing request path doesn't block on listeners, but silent failures
 * are eliminated.
 */
export function safeEmit(
  emitter: EventEmitter2,
  event: string,
  payload: unknown,
): void {
  void emitter.emitAsync(event, payload).catch((err) => {
    logger.error(
      `Event "${event}" listener failed`,
      err instanceof Error ? err.stack : String(err),
    );
  });
}
