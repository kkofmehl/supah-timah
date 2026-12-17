import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TimerNode } from '@supah-timah/shared';
import {
  computeStateAtElapsed,
  createInitialState,
  flattenTimer,
  getEventsBetween,
  getPhaseBoundaries,
  getPhaseRemainingMs,
  getSetStart,
  withSplitPhase,
  type FlattenResult,
  type TimerEngineState,
  type TimerEvent,
  type TimerStatus,
} from '../lib/timerEngine';

export interface UseTimerEngineOptions {
  nodes: TimerNode[];
  onEvent?: (event: TimerEvent) => void;
}

export interface UseTimerEngineReturn {
  state: TimerEngineState;
  flat: FlattenResult;
  start: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  skipPhase: () => void;
  restartSet: () => void;
  splitSet: () => void;
  phaseRemainingMs: number;
}

export function useTimerEngine({
  nodes,
  onEvent,
}: UseTimerEngineOptions): UseTimerEngineReturn {
  const [splitOverride, setSplitOverride] = useState<{
    nodes: TimerNode[];
    indices: ReadonlySet<number>;
  } | null>(null);

  const flat = useMemo(() => {
    let result = flattenTimer(nodes);
    if (splitOverride && splitOverride.nodes === nodes) {
      for (const index of splitOverride.indices) {
        result = withSplitPhase(result, index);
      }
    }
    return result;
  }, [nodes, splitOverride]);

  const flatRef = useRef(flat);
  flatRef.current = flat;
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;

  const [state, setState] = useState<TimerEngineState>(() =>
    createInitialState(flat),
  );

  const statusRef = useRef<TimerStatus>('idle');
  const startTimeRef = useRef<number>(0);
  const pausedElapsedRef = useRef<number>(0);
  const lastProcessedRef = useRef(0);
  const rafRef = useRef<number>(0);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  const tick = useCallback(() => {
    if (statusRef.current !== 'running') return;

    const activeFlat = flatRef.current;
    const now = performance.now();
    const elapsed = pausedElapsedRef.current + (now - startTimeRef.current);

    const events = getEventsBetween(activeFlat, lastProcessedRef.current, elapsed);
    lastProcessedRef.current = elapsed;
    for (const event of events) {
      onEventRef.current?.(event);
    }

    const { state: newState } = computeStateAtElapsed(
      activeFlat,
      elapsed,
      'running',
    );
    setState(newState);

    if (newState.status === 'complete') {
      statusRef.current = 'complete';
      onEventRef.current?.({
        type: 'timerComplete',
        atMs: activeFlat.totalDurationMs,
      });
      return;
    }

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const start = useCallback(() => {
    const baseFlat = flattenTimer(nodesRef.current);
    flatRef.current = baseFlat;
    setSplitOverride(null);
    statusRef.current = 'running';
    startTimeRef.current = performance.now();
    pausedElapsedRef.current = 0;
    lastProcessedRef.current = 0;

    const initial = createInitialState(baseFlat);
    setState({ ...initial, status: 'running' });

    rafRef.current = requestAnimationFrame(tick);
  }, [tick]);

  const pause = useCallback(() => {
    if (statusRef.current !== 'running') return;
    cancelAnimationFrame(rafRef.current);
    const now = performance.now();
    pausedElapsedRef.current += now - startTimeRef.current;
    statusRef.current = 'paused';
    setState((s: TimerEngineState) => ({ ...s, status: 'paused' }));
  }, []);

  const resume = useCallback(() => {
    if (statusRef.current !== 'paused') return;
    statusRef.current = 'running';
    startTimeRef.current = performance.now();
    setState((s: TimerEngineState) => ({ ...s, status: 'running' }));
    rafRef.current = requestAnimationFrame(tick);
  }, [tick]);

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    const baseFlat = flattenTimer(nodesRef.current);
    flatRef.current = baseFlat;
    setSplitOverride(null);
    statusRef.current = 'idle';
    pausedElapsedRef.current = 0;
    lastProcessedRef.current = 0;
    setState(createInitialState(baseFlat));
  }, []);

  const skipPhase = useCallback(() => {
    const activeFlat = flatRef.current;
    const currentElapsed =
      statusRef.current === 'running'
        ? pausedElapsedRef.current + (performance.now() - startTimeRef.current)
        : pausedElapsedRef.current;

    const { state: current } = computeStateAtElapsed(
      activeFlat,
      currentElapsed,
      statusRef.current,
    );

    if (!current.currentPhase) return;

    const { activeEndMs } = getPhaseBoundaries(
      activeFlat,
      current.currentPhaseIndex,
    );

    pausedElapsedRef.current = activeEndMs;
    lastProcessedRef.current = activeEndMs;

    if (statusRef.current === 'running') {
      startTimeRef.current = performance.now();
    }

    const { state: newState } = computeStateAtElapsed(
      activeFlat,
      activeEndMs,
      statusRef.current === 'idle' ? 'idle' : statusRef.current,
    );

    if (newState.status === 'complete') {
      statusRef.current = 'complete';
      onEventRef.current?.({
        type: 'timerComplete',
        atMs: activeFlat.totalDurationMs,
      });
    }

    setState(newState);
  }, []);

  const restartSet = useCallback(() => {
    if (statusRef.current !== 'running' && statusRef.current !== 'paused') {
      return;
    }

    const activeFlat = flatRef.current;
    const currentElapsed =
      statusRef.current === 'running'
        ? pausedElapsedRef.current + (performance.now() - startTimeRef.current)
        : pausedElapsedRef.current;

    const { state: current } = computeStateAtElapsed(
      activeFlat,
      currentElapsed,
      statusRef.current,
    );

    if (!current.currentPhase) return;

    const { startMs, phaseIndex } = getSetStart(
      activeFlat,
      current.currentPhaseIndex,
      currentElapsed,
    );

    pausedElapsedRef.current = startMs;
    lastProcessedRef.current = startMs;

    if (statusRef.current === 'running') {
      startTimeRef.current = performance.now();
      if (startMs > 0) {
        const entry = activeFlat.phases[phaseIndex];
        onEventRef.current?.({
          type: 'phaseStart',
          atMs: startMs,
          phase: entry.phase,
          repeatIndex: entry.repeatIndex,
          repeatTotal: entry.repeatTotal,
          roundLabel: entry.roundLabel,
        });
      }
    }

    const { state: newState } = computeStateAtElapsed(
      activeFlat,
      startMs,
      statusRef.current,
    );
    setState(newState);
  }, []);

  const splitSet = useCallback(() => {
    if (statusRef.current !== 'running' && statusRef.current !== 'paused') {
      return;
    }

    const activeFlat = flatRef.current;
    const currentElapsed =
      statusRef.current === 'running'
        ? pausedElapsedRef.current + (performance.now() - startTimeRef.current)
        : pausedElapsedRef.current;

    const { state: current } = computeStateAtElapsed(
      activeFlat,
      currentElapsed,
      statusRef.current,
    );

    if (!current.currentPhase) return;

    const phaseIndex = current.currentPhaseIndex;
    const nextFlat = withSplitPhase(activeFlat, phaseIndex);
    if (nextFlat === activeFlat) return;

    const activeNodes = nodesRef.current;
    flatRef.current = nextFlat;
    setSplitOverride((prev) => {
      const indices = new Set(
        prev && prev.nodes === activeNodes ? prev.indices : undefined,
      );
      indices.add(phaseIndex);
      return { nodes: activeNodes, indices };
    });

    const { state: newState } = computeStateAtElapsed(
      nextFlat,
      currentElapsed,
      statusRef.current,
    );
    setState(newState);
  }, []);

  useEffect(() => {
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  const phaseRemainingMs = state.currentPhase
    ? getPhaseRemainingMs(flat, state.elapsedMs, state.currentPhaseIndex)
    : 0;

  return {
    state,
    flat,
    start,
    pause,
    resume,
    stop,
    skipPhase,
    restartSet,
    splitSet,
    phaseRemainingMs,
  };
}
