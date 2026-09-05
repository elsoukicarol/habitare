import {
  buildingsListResponse,
  NOTIFICATIONS_UNREAD_COUNT,
  notificationsListResponse,
  scheduleListResponse,
} from '../__fixtures__';
import { flattenPages, hasMorePages, unwrap } from '../envelope';

// Every fixture below is a real captured response shape. See
// src/api/__fixtures__/README.md for why that matters.

describe('unwrap', () => {
  describe('nested list shape (GET /notifications)', () => {
    it('hoists the nested array and its pagination', () => {
      const result = unwrap(notificationsListResponse);
      expect(result.data).toHaveLength(2);
      expect(result.pagination).toEqual({ page: 1, limit: 20, total: 6 });
    });

    // KAN-22. The server nests unreadCount INSIDE data, alongside
    // total/page/limit. unwrap() reads `envelope.unreadCount` — a sibling of
    // `data` that no captured response has ever carried — so it resolves to
    // undefined and every unread badge in the app renders empty.
    //
    // Written as it.failing on purpose: the assertion below is what the app
    // needs, and this test will start failing the moment KAN-22 is fixed,
    // which is the signal to delete `.failing`. It is NOT asserting the buggy
    // behaviour as correct.
    it.failing('forwards unreadCount from inside the nested object', () => {
      const result = unwrap(notificationsListResponse);
      expect(result.unreadCount).toBe(NOTIFICATIONS_UNREAD_COUNT);
    });
  });

  describe('bare array shape (GET /buildings)', () => {
    // KAN-17. This endpoint returns a bare array with no pagination at all,
    // unlike every other list endpoint. Maintainer Home read
    // `pagination.total ?? 0` and so displayed "0 buildings assigned" while
    // the building existed.
    it('returns the array with no pagination', () => {
      const result = unwrap(buildingsListResponse);
      expect(result.data).toHaveLength(1);
      expect(result.data[0]?.name).toBe('Casa del Mar');
      expect(result.pagination).toBeUndefined();
    });

    it('means callers cannot derive a count from pagination', () => {
      const { pagination } = unwrap(buildingsListResponse);
      // The bug was `pagination?.total ?? 0`. Item count is the source of truth.
      expect(pagination?.total).toBeUndefined();
      expect(unwrap(buildingsListResponse).data.length).toBe(1);
    });
  });

  describe('plain payload (GET /maintenance-requests/:id/schedule)', () => {
    it('passes an un-paginated array straight through', () => {
      const result = unwrap(scheduleListResponse);
      expect(result.data).toHaveLength(1);
      expect(result.pagination).toBeUndefined();
    });

    it('preserves proposedBy, which the client once mis-read as createdBy', () => {
      const proposal = unwrap(scheduleListResponse).data[0];
      expect(proposal?.proposedBy?.role).toBe('maintainer');
      // Guards KAN-13: no captured payload has ever carried `createdBy`.
      expect(proposal).not.toHaveProperty('createdBy');
    });
  });
});

describe('hasMorePages', () => {
  it('is false when pagination is undefined', () => {
    // Critical for /buildings: without this, an infinite query never stops.
    expect(hasMorePages(undefined)).toBe(false);
  });
  it('is true when the current page has not reached total', () => {
    expect(hasMorePages({ page: 1, limit: 20, total: 42 })).toBe(true);
  });
  it('is false when all items have been fetched', () => {
    expect(hasMorePages({ page: 3, limit: 20, total: 42 })).toBe(false);
  });
});

describe('flattenPages', () => {
  it('drops the null data the backend sends for empty results', () => {
    // The API returns `data: null`, not `[]`. A naive flatMap yields [null],
    // which renders as a phantom card and breaks list keys.
    expect(flattenPages([{ data: null }, { data: [{ id: 'a' }] }])).toEqual([
      { id: 'a' },
    ]);
  });
  it('returns empty for undefined pages', () => {
    expect(flattenPages(undefined)).toEqual([]);
  });
});
