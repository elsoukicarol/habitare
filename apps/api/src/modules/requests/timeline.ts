import { EntityManager } from 'typeorm';
import {
  RequestTimelineEvent,
  RequestTimelineEventType,
} from './entities/request-timeline-event.entity';

/**
 * Append an immutable event to a request's timeline. Must be called with a
 * transactional EntityManager so the event row is committed atomically with
 * the state change it describes.
 */
export async function logTimelineEvent(
  manager: EntityManager,
  params: {
    requestId: string;
    type: RequestTimelineEventType;
    actorId?: string | null;
    note?: string | null;
    metadata?: Record<string, unknown> | null;
  },
): Promise<void> {
  const repo = manager.getRepository(RequestTimelineEvent);
  await repo.save(
    repo.create({
      requestId: params.requestId,
      type: params.type,
      actorId: params.actorId ?? null,
      occurredAt: new Date(),
      note: params.note ?? null,
      metadata: params.metadata ?? null,
    }),
  );
}
