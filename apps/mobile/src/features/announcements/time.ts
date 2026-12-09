import { formatDate, timeAgo } from '@/lib/date';
import { t } from '@/lib/i18n';

import type { AnnouncementListItem } from './types';

/** "Scheduled · Thu, Oct 16 · 09:00" until published, then "2 hours ago". */
export function announcementTimeLabel(
  a: Pick<AnnouncementListItem, 'createdAt' | 'scheduledDate' | 'publishedAt'>,
  locale: 'es' | 'en',
): string {
  if (!a.publishedAt && a.scheduledDate) {
    return t('announcements.scheduledLabel', {
      date: formatDate(a.scheduledDate, 'EEE, MMM d · HH:mm', locale),
    });
  }
  return timeAgo(a.publishedAt ?? a.createdAt, locale);
}
