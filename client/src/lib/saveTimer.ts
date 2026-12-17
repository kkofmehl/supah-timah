import type { Timer } from '@supah-timah/shared';

export async function saveAndNavigate(
  timer: Timer,
  save: (timer: Timer) => Promise<unknown>,
  navigate: (to: string) => void,
  to: string,
  now: () => string = () => new Date().toISOString(),
): Promise<void> {
  await save({ ...timer, updatedAt: now() });
  navigate(to);
}
