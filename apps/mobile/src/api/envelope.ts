export type PaginationMeta = {
  page: number;
  limit: number;
  total: number;
};

export type SuccessEnvelope<T> = {
  success: true;
  data: T;
  message?: string;
  statusCode?: number;
  timestamp?: string;
  pagination?: PaginationMeta;
  unreadCount?: number;
};

export type ApiResponse<T> = {
  data: T;
  pagination?: PaginationMeta;
  unreadCount?: number;
};

export function unwrap<T>(envelope: SuccessEnvelope<T>): ApiResponse<T> {
  const raw = envelope.data as unknown;
  // Some list endpoints nest the paginated result inside `data`:
  //   { success: true, data: { data: [...], total, page, limit } }
  // rather than exposing the array at `data` with a sibling `pagination`.
  // Detect that shape and hoist it so callers get { data: [...], pagination }.
  if (
    raw &&
    typeof raw === 'object' &&
    Array.isArray((raw as { data?: unknown }).data) &&
    typeof (raw as { total?: unknown }).total === 'number'
  ) {
    const nested = raw as { data: T; total: number; page: number; limit: number };
    return {
      data: nested.data,
      pagination: { page: nested.page, limit: nested.limit, total: nested.total },
      unreadCount: envelope.unreadCount,
    };
  }
  return {
    data: envelope.data,
    pagination: envelope.pagination,
    unreadCount: envelope.unreadCount,
  };
}

export function hasMorePages(pagination: PaginationMeta | undefined): boolean {
  if (!pagination) return false;
  return pagination.page * pagination.limit < pagination.total;
}

/**
 * Flatten the pages of a useInfiniteQuery into a single item array, safely.
 * The backend returns `data: null` (not `[]`) for empty results, so a naive
 * `pages.flatMap((p) => p.data)` yields `[null]` — a phantom item that renders
 * as an "undefined" card and breaks list keys. This drops null/non-array
 * pages and any null items.
 */
export function flattenPages<T>(
  pages: readonly { data: T[] | null | undefined }[] | undefined,
): T[] {
  if (!pages) return [];
  const out: T[] = [];
  for (const page of pages) {
    if (Array.isArray(page?.data)) {
      for (const item of page.data) {
        if (item != null) out.push(item);
      }
    }
  }
  return out;
}
