import { describe, it, expect } from 'vitest';
import type { Phase, RepeatBlock } from '@supah-timah/shared';
import { createId } from '@supah-timah/shared';
import {
  flattenTimer,
  calculateTotalDurationAccurate,
  computeStateAtElapsed,
  getPhaseRemainingMs,
  getSetStart,
  withSplitPhase,
  formatTime,
  DEFAULT_SWITCH_DURATION_SECONDS,
  PRE_PHASE_COUNTDOWN_SECONDS,
} from '../lib/timerEngine';

function makePhase(overrides: Partial<Phase> & Pick<Phase, 'durationSeconds'>): Phase {
  return {
    kind: 'phase',
    id: createId(),
    type: overrides.type ?? 'work',
    label: overrides.label ?? 'Work',
    color: overrides.color ?? '#E74C3C',
    halfwayNotification: overrides.halfwayNotification ?? false,
    ...overrides,
  };
}

function makeRepeat(
  repeatCount: number,
  children: Phase[],
  restBetweenRepeatsSeconds?: number,
): RepeatBlock {
  return {
    kind: 'repeat',
    id: createId(),
    label: 'Round',
    repeatCount,
    restBetweenRepeatsSeconds,
    children,
  };
}

describe('flattenTimer', () => {
  it('flattens simple phase list', () => {
    const nodes = [
      makePhase({ durationSeconds: 30, label: 'Warmup', type: 'warmup' }),
      makePhase({ durationSeconds: 40, label: 'Work' }),
      makePhase({ durationSeconds: 20, label: 'Rest', type: 'rest' }),
    ];

    const flat = flattenTimer(nodes);
    expect(flat.phases).toHaveLength(3);
    expect(flat.totalDurationMs).toBe(
      90_000 + PRE_PHASE_COUNTDOWN_SECONDS * 1000,
    );
  });

  it('expands repeat blocks', () => {
    const nodes = [
      makeRepeat(3, [
        makePhase({ durationSeconds: 40, label: 'Work' }),
        makePhase({ durationSeconds: 20, label: 'Rest', type: 'rest' }),
      ]),
    ];

    const flat = flattenTimer(nodes);
    expect(flat.phases).toHaveLength(6);
    expect(flat.phases[0].repeatIndex).toBe(1);
    expect(flat.phases[1].repeatIndex).toBe(1);
    expect(flat.phases[2].repeatIndex).toBe(2);
    expect(flat.totalDurationMs).toBe(
      180_000 + PRE_PHASE_COUNTDOWN_SECONDS * 1000,
    );
  });

  it('generates halfway events', () => {
    const nodes = [
      makePhase({
        durationSeconds: 40,
        halfwayNotification: true,
      }),
    ];

    const flat = flattenTimer(nodes);
    const halfway = flat.events.find((e) => e.type === 'halfway');
    expect(halfway?.atMs).toBe(
      PRE_PHASE_COUNTDOWN_SECONDS * 1000 + 20_000,
    );
  });

  it('does not add pre-phase countdown before later phases', () => {
    const nodes = [
      makePhase({ durationSeconds: 30, label: 'A' }),
      makePhase({ durationSeconds: 20, label: 'B' }),
    ];

    const flat = flattenTimer(nodes);
    const phaseBStart = PRE_PHASE_COUNTDOWN_SECONDS * 1000 + 30_000;
    const preCountdownBeforeB = flat.events.filter(
      (e) =>
        e.type === 'countdown' &&
        e.atMs >= phaseBStart - PRE_PHASE_COUNTDOWN_SECONDS * 1000 &&
        e.atMs < phaseBStart,
    );
    expect(preCountdownBeforeB).toHaveLength(0);
  });

  it('generates pre-phase countdown events only at timer start', () => {
    const nodes = [makePhase({ durationSeconds: 30 })];

    const flat = flattenTimer(nodes);
    const preCountdown = flat.events.filter(
      (e) => e.type === 'countdown' && e.atMs < PRE_PHASE_COUNTDOWN_SECONDS * 1000,
    );
    expect(preCountdown).toHaveLength(3);
    expect(preCountdown.map((e) => e.countdownValue)).toEqual([3, 2, 1]);
  });

  it('generates end-of-phase countdown events', () => {
    const nodes = [makePhase({ durationSeconds: 40 })];

    const flat = flattenTimer(nodes);
    const phaseStart = PRE_PHASE_COUNTDOWN_SECONDS * 1000;
    const phaseEnd = phaseStart + 40_000;
    const endCountdown = flat.events.filter(
      (e) =>
        e.type === 'countdown' &&
        e.atMs >= phaseStart &&
        e.atMs < phaseEnd,
    );
    expect(endCountdown).toHaveLength(3);
    expect(endCountdown.map((e) => e.countdownValue)).toEqual([3, 2, 1]);
  });

  it('generates switch side events', () => {
    const nodes = [
      makePhase({
        durationSeconds: 60,
        splitSides: { enabled: true, switchDurationSeconds: 5 },
      }),
    ];

    const flat = flattenTimer(nodes);
    const switchEvent = flat.events.find((e) => e.type === 'switchSides');
    const switchEnd = flat.events.find((e) => e.type === 'switchEnd');
    expect(switchEvent?.atMs).toBe(
      PRE_PHASE_COUNTDOWN_SECONDS * 1000 + 30_000,
    );
    expect(switchEnd?.atMs).toBe(
      PRE_PHASE_COUNTDOWN_SECONDS * 1000 + 35_000,
    );
  });
});

describe('computeStateAtElapsed', () => {
  it('tracks current phase', () => {
    const nodes = [
      makePhase({ durationSeconds: 30, label: 'A' }),
      makePhase({ durationSeconds: 20, label: 'B' }),
    ];
    const flat = flattenTimer(nodes);

    const at15 = computeStateAtElapsed(flat, 15_000);
    expect(at15.state.currentPhase?.phase.label).toBe('A');

    const at35 = computeStateAtElapsed(
      flat,
      PRE_PHASE_COUNTDOWN_SECONDS * 1000 + 30_000 + 2_000,
    );
    expect(at35.state.currentPhase?.phase.label).toBe('B');
  });

  it('detects switch hold', () => {
    const nodes = [
      makePhase({
        durationSeconds: 60,
        splitSides: { enabled: true, switchDurationSeconds: 5 },
      }),
    ];
    const flat = flattenTimer(nodes);

    const duringSwitch = computeStateAtElapsed(
      flat,
      PRE_PHASE_COUNTDOWN_SECONDS * 1000 + 32_000,
    );
    expect(duringSwitch.state.isInSwitchHold).toBe(true);
    expect(duringSwitch.state.isOnRightSide).toBe(true);
  });

  it('shows pre-phase countdown value', () => {
    const nodes = [makePhase({ durationSeconds: 30 })];
    const flat = flattenTimer(nodes);

    const duringCountdown = computeStateAtElapsed(flat, 1_000);
    expect(duringCountdown.state.isPrePhaseCountdown).toBe(true);
    expect(duringCountdown.state.countdownValue).toBe(2);
  });

  it('shows end-of-phase countdown value', () => {
    const nodes = [makePhase({ durationSeconds: 40 })];
    const flat = flattenTimer(nodes);

    const phaseEnd =
      PRE_PHASE_COUNTDOWN_SECONDS * 1000 + 40_000;
    const duringEndCountdown = computeStateAtElapsed(flat, phaseEnd - 2_000);
    expect(duringEndCountdown.state.countdownValue).toBe(2);
  });

  it('marks complete at end', () => {
    const nodes = [makePhase({ durationSeconds: 10 })];
    const flat = flattenTimer(nodes);
    const done = computeStateAtElapsed(flat, flat.totalDurationMs);
    expect(done.state.status).toBe('complete');
  });
});

describe('getSetStart', () => {
  it('restarts the current phase and leaves earlier phases alone', () => {
    const nodes = [
      makePhase({ durationSeconds: 30, label: 'Warmup', type: 'warmup' }),
      makeRepeat(
        2,
        [
          makePhase({ durationSeconds: 40, label: 'Set' }),
          makePhase({ durationSeconds: 20, label: 'Rest', type: 'rest' }),
        ],
        10,
      ),
    ];
    const flat = flattenTimer(nodes);
    const intro = PRE_PHASE_COUNTDOWN_SECONDS * 1000;
    const round1SetStart = intro + 30_000;
    const round1RestStart = round1SetStart + 40_000;

    const duringRest = computeStateAtElapsed(flat, round1RestStart + 5_000);
    expect(duringRest.state.currentPhase?.phase.label).toBe('Rest');
    expect(getSetStart(flat, duringRest.state.currentPhaseIndex)).toEqual({
      startMs: round1RestStart,
      phaseIndex: 2,
    });

    const round2SetStart = round1RestStart + 20_000 + 10_000;
    const duringLaterSet = computeStateAtElapsed(flat, round2SetStart + 8_000);
    expect(duringLaterSet.state.currentPhase?.phase.label).toBe('Set');
    expect(getSetStart(flat, duringLaterSet.state.currentPhaseIndex)).toEqual({
      startMs: round2SetStart,
      phaseIndex: 4,
    });
  });

  it('restarts a later phase inside one repeat without returning to the first', () => {
    const nodes = [
      makeRepeat(1, [
        makePhase({ durationSeconds: 30, label: 'Set 1' }),
        makePhase({ durationSeconds: 30, label: 'Set 2' }),
        makePhase({ durationSeconds: 15, label: 'Rest', type: 'rest' }),
      ]),
    ];
    const flat = flattenTimer(nodes);
    const intro = PRE_PHASE_COUNTDOWN_SECONDS * 1000;
    const set2Start = intro + 30_000;
    const restStart = set2Start + 30_000;

    const duringSet2 = computeStateAtElapsed(flat, set2Start + 10_000);
    expect(getSetStart(flat, duringSet2.state.currentPhaseIndex)).toEqual({
      startMs: set2Start,
      phaseIndex: 1,
    });

    const duringRest = computeStateAtElapsed(flat, restStart + 4_000);
    expect(getSetStart(flat, duringRest.state.currentPhaseIndex)).toEqual({
      startMs: restStart,
      phaseIndex: 2,
    });
  });

  it('replays the opening countdown only while that countdown is showing', () => {
    const nodes = [makePhase({ durationSeconds: 30, label: 'Set' })];
    const flat = flattenTimer(nodes);
    const phaseStart = PRE_PHASE_COUNTDOWN_SECONDS * 1000;

    expect(getSetStart(flat, 0, 1_000)).toEqual({ startMs: 0, phaseIndex: 0 });
    expect(getSetStart(flat, 0, phaseStart + 5_000)).toEqual({
      startMs: phaseStart,
      phaseIndex: 0,
    });
  });
});

describe('withSplitPhase', () => {
  it('turns only the targeted phase into an L/R split without mutating the source or repeats', () => {
    const work = makePhase({
      durationSeconds: 40,
      label: 'Work',
      halfwayNotification: true,
    });
    const rest = makePhase({ durationSeconds: 20, label: 'Rest', type: 'rest' });
    const nodes = [makeRepeat(2, [work, rest])];
    const flat = flattenTimer(nodes);
    const intro = PRE_PHASE_COUNTDOWN_SECONDS * 1000;

    const updated = withSplitPhase(flat, 0);

    expect(updated.totalDurationMs).toBe(flat.totalDurationMs);
    expect(updated.phases[0].phase.splitSides).toEqual({
      enabled: true,
      switchDurationSeconds: DEFAULT_SWITCH_DURATION_SECONDS,
    });
    expect(updated.phases[0].phase.halfwayNotification).toBe(false);

    // Original node, original flat entry, and round 2 repeat are untouched.
    expect(work.splitSides).toBeUndefined();
    expect(work.halfwayNotification).toBe(true);
    expect(flat.phases[0].phase.splitSides).toBeUndefined();
    expect(updated.phases[2].phase.splitSides).toBeUndefined();
    expect(updated.phases[2].phase.halfwayNotification).toBe(true);

    // Round 1 gets switchSides/switchEnd instead of halfway; round 2 keeps halfway.
    const round1Switch = updated.events.find(
      (e) => e.type === 'switchSides' && e.repeatIndex === 1,
    );
    const round1SwitchEnd = updated.events.find(
      (e) => e.type === 'switchEnd' && e.repeatIndex === 1,
    );
    const round1Halfway = updated.events.find(
      (e) => e.type === 'halfway' && e.repeatIndex === 1,
    );
    const round2Halfway = updated.events.find(
      (e) => e.type === 'halfway' && e.repeatIndex === 2,
    );
    expect(round1Switch?.atMs).toBe(intro + 20_000);
    expect(round1SwitchEnd?.atMs).toBe(
      intro + 20_000 + DEFAULT_SWITCH_DURATION_SECONDS * 1000,
    );
    expect(round1Halfway).toBeUndefined();
    expect(round2Halfway?.atMs).toBe(intro + 60_000 + 20_000);

    // State reflects left, switch hold, and right on round 1 only.
    expect(computeStateAtElapsed(updated, intro + 5_000).state.isOnRightSide).toBe(
      false,
    );
    const inSwitch = computeStateAtElapsed(updated, intro + 22_000).state;
    expect(inSwitch.isInSwitchHold).toBe(true);
    expect(inSwitch.isOnRightSide).toBe(true);
    const round2Mid = computeStateAtElapsed(updated, intro + 60_000 + 22_000).state;
    expect(round2Mid.isInSwitchHold).toBe(false);
    expect(round2Mid.isOnRightSide).toBe(false);
  });

  it('returns the original result if already split or index is out of range', () => {
    const flat = flattenTimer([
      makePhase({
        durationSeconds: 40,
        splitSides: { enabled: true, switchDurationSeconds: 8 },
      }),
    ]);

    expect(withSplitPhase(flat, 0)).toBe(flat);
    expect(withSplitPhase(flat, -1)).toBe(flat);
    expect(withSplitPhase(flat, 1)).toBe(flat);
  });
});

describe('getPhaseRemainingMs', () => {
  it('returns correct remaining time', () => {
    const nodes = [makePhase({ durationSeconds: 40 })];
    const flat = flattenTimer(nodes);
    expect(
      getPhaseRemainingMs(
        flat,
        PRE_PHASE_COUNTDOWN_SECONDS * 1000 + 15_000,
        0,
      ),
    ).toBe(25_000);
  });
});

describe('calculateTotalDurationAccurate', () => {
  it('sums all phases including repeats', () => {
    const nodes = [
      makeRepeat(5, [
        makePhase({ durationSeconds: 40 }),
        makePhase({ durationSeconds: 20, type: 'rest' }),
      ]),
    ];
    expect(calculateTotalDurationAccurate(nodes)).toBe(
      300 + PRE_PHASE_COUNTDOWN_SECONDS,
    );
  });
});

describe('formatTime', () => {
  it('formats mm:ss', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(600)).toBe('10:00');
  });
});
