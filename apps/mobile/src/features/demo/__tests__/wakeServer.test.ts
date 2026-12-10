import { pingHealth, waitForServer, wakeProgress } from '../wakeServer';

const API = 'https://demo.example/api/v1';

function response(ok: boolean, body: unknown) {
  return Promise.resolve({ ok, json: () => Promise.resolve(body) });
}

describe('pingHealth', () => {
  it('hits {apiUrl}/health and accepts the enveloped status', async () => {
    const fetchImpl = jest.fn(() => response(true, { success: true, data: { status: 'ok' } }));

    await expect(pingHealth(`${API}/`, { fetchImpl })).resolves.toBe(true);
    expect(fetchImpl).toHaveBeenCalledWith(`${API}/health`, expect.anything());
  });

  it('accepts a bare { status: "ok" } body', async () => {
    const fetchImpl = jest.fn(() => response(true, { status: 'ok' }));
    await expect(pingHealth(API, { fetchImpl })).resolves.toBe(true);
  });

  it.each([
    ['a non-2xx status', () => response(false, { status: 'ok' })],
    ['an unexpected body', () => response(true, { data: { status: 'starting' } })],
    ['a network error', () => Promise.reject(new Error('Network request failed'))],
  ])('is false for %s', async (_label, impl) => {
    await expect(pingHealth(API, { fetchImpl: jest.fn(impl) })).resolves.toBe(false);
  });

  it('gives up on a request that hangs past the timeout', async () => {
    jest.useFakeTimers();
    try {
      let signal: AbortSignal | undefined;
      const fetchImpl = jest.fn((_url: string, init?: { signal?: AbortSignal }) => {
        signal = init?.signal;
        return new Promise<never>(() => {});
      });

      const result = pingHealth(API, { fetchImpl, timeoutMs: 5_000 });
      await jest.advanceTimersByTimeAsync(5_000);

      await expect(result).resolves.toBe(false);
      expect(signal?.aborted).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('waitForServer', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('keeps polling at the interval until the server is healthy', async () => {
    const ping = jest
      .fn<Promise<boolean>, []>()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(false)
      .mockResolvedValue(true);
    const onAttempt = jest.fn();

    const result = waitForServer({ ping, intervalMs: 3_000, deadlineMs: 120_000, onAttempt });

    await jest.advanceTimersByTimeAsync(0);
    expect(ping).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(2_999);
    expect(ping).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(ping).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(3_000);

    await expect(result).resolves.toBe('ready');
    expect(ping).toHaveBeenCalledTimes(3);
    expect(onAttempt.mock.calls).toEqual([[1], [2]]);
  });

  it('times out once the deadline has passed, without a late extra check', async () => {
    const ping = jest.fn<Promise<boolean>, []>().mockResolvedValue(false);

    const result = waitForServer({ ping, intervalMs: 3_000, deadlineMs: 120_000 });
    await jest.advanceTimersByTimeAsync(130_000);

    await expect(result).resolves.toBe('timeout');
    // Checks at 0, 3s, …, 117s; the next would start at the 120s deadline.
    expect(ping).toHaveBeenCalledTimes(40);
  });

  it('stops when cancelled', async () => {
    const ping = jest.fn<Promise<boolean>, []>().mockResolvedValue(false);
    const cancel = { cancelled: false };

    const result = waitForServer({ ping, intervalMs: 3_000, cancel });
    await jest.advanceTimersByTimeAsync(0);
    cancel.cancelled = true;
    await jest.advanceTimersByTimeAsync(3_000);

    await expect(result).resolves.toBe('cancelled');
    expect(ping).toHaveBeenCalledTimes(1);
  });
});

describe('wakeProgress', () => {
  it('paces to a one-minute cold start and never reaches 100%', () => {
    expect(wakeProgress(0)).toBe(0);
    expect(wakeProgress(30_000)).toBeCloseTo(0.5);
    expect(wakeProgress(600_000)).toBe(0.95);
  });
});
