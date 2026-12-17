import { describe, it, expect, vi, afterEach } from 'vitest';
import { DEFAULT_SOUND_SETTINGS, type Timer } from '@supah-timah/shared';
import { ApiError, REQUEST_TIMEOUT_MS, updateTimer } from './api';

const timer: Timer = {
  id: 'timer-1',
  name: 'Test',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  globalSounds: { ...DEFAULT_SOUND_SETTINGS },
  nodes: [],
};

describe('api request handling', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('aborts hung requests after REQUEST_TIMEOUT_MS', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('The operation was aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });
      }),
    );

    const promise = updateTimer(timer);
    const assertion = expect(promise).rejects.toMatchObject({
      name: 'AbortError',
    });

    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    await assertion;
  });

  it('throws ApiError with status on 401 responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    await expect(updateTimer(timer)).rejects.toSatisfy(
      (err: unknown) => err instanceof ApiError && err.status === 401,
    );
  });
});
