import { describe, it, expect, vi } from 'vitest';
import { DEFAULT_SOUND_SETTINGS, type Timer } from '@supah-timah/shared';
import { saveAndNavigate } from './saveTimer';

function makeTimer(): Timer {
  return {
    id: 'timer-1',
    name: 'Morning Workout',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    globalSounds: { ...DEFAULT_SOUND_SETTINGS },
    nodes: [],
  };
}

describe('saveAndNavigate', () => {
  it('saves the timer with a fresh updatedAt before navigating', async () => {
    const order: string[] = [];
    const timer = makeTimer();
    let resolveSave!: () => void;
    const save = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          order.push('save:start');
          resolveSave = () => {
            order.push('save:end');
            resolve();
          };
        }),
    );
    const navigate = vi.fn(() => {
      order.push('navigate');
    });

    const promise = saveAndNavigate(
      timer,
      save,
      navigate,
      '/run/timer-1',
      () => '2026-12-17T12:00:00.000Z',
    );

    expect(save).toHaveBeenCalledWith({
      ...timer,
      updatedAt: '2026-12-17T12:00:00.000Z',
    });
    expect(navigate).not.toHaveBeenCalled();

    resolveSave();
    await promise;

    expect(navigate).toHaveBeenCalledWith('/run/timer-1');
    expect(order).toEqual(['save:start', 'save:end', 'navigate']);
  });

  it('does not navigate when saving fails', async () => {
    const save = vi.fn().mockRejectedValue(new Error('network error'));
    const navigate = vi.fn();

    await expect(
      saveAndNavigate(makeTimer(), save, navigate, '/run/timer-1'),
    ).rejects.toThrow('network error');

    expect(navigate).not.toHaveBeenCalled();
  });
});
