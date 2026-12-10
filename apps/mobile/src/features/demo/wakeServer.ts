/**
 * The demo API runs on a free host that sleeps when idle; the first request
 * after a nap can take about a minute. These helpers poll its health check
 * until it answers, so the demo can show a "waking up" screen instead of a
 * sign-in form whose first attempt times out.
 */

/** Pause between health checks. */
export const WAKE_POLL_INTERVAL_MS = 3_000;
/** Per-request budget; a sleeping host often holds the connection open. */
export const WAKE_REQUEST_TIMEOUT_MS = 10_000;
/** Give up (and offer a retry) after this long. */
export const WAKE_DEADLINE_MS = 120_000;
/** Typical cold start, used only to pace the progress bar. */
export const WAKE_EXPECTED_MS = 60_000;

type FetchLike = (
  url: string,
  init?: { signal?: AbortSignal },
) => Promise<{
  ok: boolean;
  json: () => Promise<unknown>;
}>;

function isHealthy(body: unknown): boolean {
  if (!body || typeof body !== 'object') return false;
  // The API wraps responses: { success, data: { status: 'ok' } }. Accept the
  // bare shape too, in case the health route is ever excluded from the envelope.
  const outer = body as { status?: unknown; data?: { status?: unknown } | null };
  return outer.data?.status === 'ok' || outer.status === 'ok';
}

/**
 * One health check: `GET {apiUrl}/health`. Resolves true only for a 2xx whose
 * body reports `status: 'ok'`; any error, non-2xx or timeout resolves false.
 */
export async function pingHealth(
  apiUrl: string,
  {
    timeoutMs = WAKE_REQUEST_TIMEOUT_MS,
    fetchImpl = fetch as unknown as FetchLike,
  }: { timeoutMs?: number; fetchImpl?: FetchLike } = {},
): Promise<boolean> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<false>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(false);
    }, timeoutMs);
  });

  const attempt = (async () => {
    try {
      const res = await fetchImpl(`${apiUrl.replace(/\/+$/, '')}/health`, {
        signal: controller.signal,
      });
      if (!res.ok) return false;
      return isHealthy(await res.json());
    } catch {
      return false;
    }
  })();

  try {
    return await Promise.race([attempt, timedOut]);
  } finally {
    clearTimeout(timer);
  }
}

export type WakeResult = 'ready' | 'timeout' | 'cancelled';

export type WaitForServerOptions = {
  ping: () => Promise<boolean>;
  intervalMs?: number;
  deadlineMs?: number;
  /** Set `cancelled = true` to stop polling (e.g. on unmount). */
  cancel?: { cancelled: boolean };
  /** Called after each failed check with the attempt count. */
  onAttempt?: (attempt: number) => void;
};

/**
 * Pings until the server is healthy or `deadlineMs` has passed since the
 * first attempt. Never starts a new check after the deadline.
 */
export async function waitForServer({
  ping,
  intervalMs = WAKE_POLL_INTERVAL_MS,
  deadlineMs = WAKE_DEADLINE_MS,
  cancel = { cancelled: false },
  onAttempt,
}: WaitForServerOptions): Promise<WakeResult> {
  const startedAt = Date.now();
  let attempt = 0;

  for (;;) {
    if (cancel.cancelled) return 'cancelled';
    attempt += 1;
    const healthy = await ping();
    if (cancel.cancelled) return 'cancelled';
    if (healthy) return 'ready';
    onAttempt?.(attempt);

    if (Date.now() - startedAt + intervalMs >= deadlineMs) return 'timeout';
    await new Promise<void>((resolve) => setTimeout(resolve, intervalMs));
  }
}

/** Progress for the bar: paced to a typical cold start, never shows "done". */
export function wakeProgress(elapsedMs: number): number {
  return Math.min(Math.max(elapsedMs / WAKE_EXPECTED_MS, 0), 0.95);
}
