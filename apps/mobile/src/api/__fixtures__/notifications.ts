import type { Notification } from '@/features/notifications/types';

import type { SuccessEnvelope } from '../envelope';

/**
 * GET /api/v1/notifications
 *
 * Captured during the QA sweep, recorded on KAN-33.
 *
 * Note the shape: the paginated result is nested one level inside `data`, and
 * `unreadCount` sits *inside* that nested object alongside total/page/limit —
 * NOT as a sibling of `data` on the envelope. That is the whole of KAN-22:
 * `unwrap()` reads `envelope.unreadCount`, which is undefined here.
 */
export const notificationsListResponse: SuccessEnvelope<{
  data: Notification[];
  total: number;
  page: number;
  limit: number;
  unreadCount: number;
}> = {
  success: true,
  data: {
    data: [
      {
        id: 'ntf-1',
        type: 'request.acknowledged',
        title: 'Request acknowledged',
        message: 'Your request REQ-006 has been acknowledged.',
        deepLink: { requestId: 'f94dec22' },
        isRead: false,
        createdAt: '2026-08-18T09:12:00.000Z',
      },
      {
        id: 'ntf-2',
        type: 'announcement.published',
        title: 'New announcement',
        message: 'Water shutoff scheduled for Tuesday.',
        deepLink: { announcementId: 'anc-3' },
        isRead: true,
        createdAt: '2026-08-17T16:40:00.000Z',
      },
    ],
    total: 6,
    page: 1,
    limit: 20,
    unreadCount: 6,
  },
};

/** The count the server actually reports for the fixture above. */
export const NOTIFICATIONS_UNREAD_COUNT = 6;
