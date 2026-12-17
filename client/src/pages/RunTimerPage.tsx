import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Timer } from '@supah-timah/shared';
import { getTimer } from '../lib/api';
import { useTimerEngine } from '../hooks/useTimerEngine';
import { useWakeLock } from '../hooks/useWakeLock';
import { useKeepAlive } from '../hooks/useKeepAlive';
import { soundManager } from '../lib/soundManager';
import { formatTimeMs } from '../lib/timerEngine';
import { CANVAS_COLOR, isLightColor } from '../lib/colors';

export function RunTimerPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [timer, setTimer] = useState<Timer | null>(null);
  const [started, setStarted] = useState(false);
  const [audioReady, setAudioReady] = useState(false);

  useEffect(() => {
    if (!id) return;
    getTimer(id).then(setTimer);
  }, [id]);

  useEffect(() => {
    if (timer) document.title = `${timer.name} — Supah Timah`;
  }, [timer]);

  const handleEvent = useCallback(
    (event: Parameters<typeof soundManager.handleEvent>[0]) => {
      if (!timer) return;
      soundManager.handleEvent(
        event,
        timer.globalSounds,
        event.phase?.soundOverrides,
      );
    },
    [timer],
  );

  const {
    state,
    start,
    pause,
    resume,
    stop,
    skipPhase,
    restartSet,
    splitSet,
    phaseRemainingMs,
  } = useTimerEngine({
      nodes: timer?.nodes ?? [],
      onEvent: handleEvent,
    });

  const isActive =
    state.status === 'running' ||
    state.status === 'paused' ||
    state.status === 'switchHold';

  useWakeLock(isActive);
  useKeepAlive(isActive);

  const handleStart = async () => {
    await soundManager.init();
    setAudioReady(true);
    setStarted(true);
    start();
  };

  const handleStop = () => {
    stop();
    setStarted(false);
    navigate('/');
  };

  if (!timer) {
    return (
      <div className="min-h-full flex items-center justify-center">
        <p className="text-ink-muted">Loading…</p>
      </div>
    );
  }

  if (!started) {
    return (
      <div className="min-h-full flex flex-col items-center justify-center p-6 bg-canvas text-ink">
        <h1 className="text-3xl font-bold tracking-tight mb-2">{timer.name}</h1>
        <p className="text-ink-muted mb-8">Ready to start?</p>
        <button
          onClick={handleStart}
          className="w-full max-w-xs py-4 rounded-full bg-mint text-mint-ink text-2xl font-bold shadow-[0_4px_16px_rgba(31,77,55,0.12)] transition-colors hover:bg-mint-hover active:bg-mint-hover"
        >
          Start
        </button>
        <button
          onClick={() => navigate('/')}
          className="mt-4 px-5 py-2 rounded-full text-ink-muted text-sm transition-colors hover:bg-surface-muted"
        >
          Cancel
        </button>
      </div>
    );
  }

  if (state.status === 'complete') {
    return (
      <div className="min-h-full flex flex-col items-center justify-center p-6 bg-mint-surface text-mint-ink">
        <h1 className="text-4xl font-bold tracking-tight mb-4">Complete!</h1>
        <p className="text-xl mb-8 opacity-80">{timer.name}</p>
        <button
          onClick={handleStop}
          className="w-full max-w-xs py-4 rounded-full bg-surface/80 border border-mint-ink/10 text-mint-ink text-xl font-bold transition-colors hover:bg-surface"
        >
          Done
        </button>
      </div>
    );
  }

  const phase = state.currentPhase?.phase;
  const bgColor = phase?.color ?? CANVAS_COLOR;
  const lightBg = isLightColor(bgColor);
  const fgClass = lightBg ? 'text-ink' : 'text-white';
  const pillClass = lightBg
    ? 'bg-surface/65 border border-ink/10 text-ink backdrop-blur-sm active:bg-surface/85'
    : 'bg-black/25 text-white active:bg-black/35';
  const subtlePillClass = lightBg
    ? 'bg-surface/55 border border-ink/10 text-ink/80 backdrop-blur-sm'
    : 'bg-black/20 text-white/85';
  const trackClass = lightBg ? 'bg-ink/10' : 'bg-black/20';
  const barClass = lightBg ? 'bg-ink/35' : 'bg-white/50';
  const hintClass = lightBg ? 'text-ink/50' : 'text-white/40';

  const displayTime = state.isInSwitchHold
    ? formatTimeMs(state.switchRemainingMs)
    : state.countdownValue !== null
      ? String(state.countdownValue)
      : formatTimeMs(phaseRemainingMs);

  return (
    <div
      className={`min-h-full flex flex-col transition-colors duration-300 ${fgClass}`}
      style={{ backgroundColor: bgColor }}
    >
      <div className="p-5 flex justify-between items-start">
        <button
          onClick={handleStop}
          className={`text-sm font-medium px-4 py-1.5 rounded-full transition-colors ${subtlePillClass}`}
        >
          Stop
        </button>
        {state.currentPhase && state.currentPhase.repeatTotal > 1 && (
          <span className={`text-sm font-medium px-4 py-1.5 rounded-full ${subtlePillClass}`}>
            Round {state.currentPhase.repeatIndex}/
            {state.currentPhase.repeatTotal}
          </span>
        )}
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-4">
        {state.isInSwitchHold ? (
          <>
            <p className="text-2xl font-bold uppercase tracking-widest mb-4">
              Switch Sides
            </p>
            <p className="text-8xl font-mono font-bold tabular-nums">
              {displayTime}
            </p>
          </>
        ) : (
          <>
            <p className="text-xl font-medium uppercase tracking-wide mb-2 opacity-90">
              {state.isPrePhaseCountdown ? 'Get Ready' : phase?.label}
            </p>
            {phase?.splitSides?.enabled && (
              <p className="text-lg font-bold uppercase tracking-widest mb-4 opacity-80">
                {state.isOnRightSide ? 'RIGHT' : 'LEFT'}
              </p>
            )}
            <p className="text-8xl font-mono font-bold tabular-nums">
              {displayTime}
            </p>
            <p className="text-sm mt-4 opacity-60 capitalize">
              {phase?.type.replace('_', ' ')}
            </p>
          </>
        )}
      </div>

      <div className="p-6 flex flex-col gap-3 items-center">
        <div className="flex gap-3 justify-center w-full">
          {state.status === 'running' ? (
            <button
              onClick={pause}
              className={`flex-1 max-w-[160px] py-4 rounded-full text-lg font-semibold transition-colors ${pillClass}`}
            >
              Pause
            </button>
          ) : (
            <button
              onClick={resume}
              className={`flex-1 max-w-[160px] py-4 rounded-full text-lg font-semibold transition-colors ${pillClass}`}
            >
              Resume
            </button>
          )}
          <button
            onClick={skipPhase}
            className={`flex-1 max-w-[160px] py-4 rounded-full text-lg font-semibold transition-colors ${pillClass}`}
          >
            Skip
          </button>
        </div>
        <div className="flex gap-3 justify-center w-full">
          <button
            onClick={restartSet}
            aria-label="Restart current sub timer"
            className={`flex-1 max-w-[160px] py-4 rounded-full text-lg font-semibold transition-colors ${pillClass}`}
          >
            Restart Set
          </button>
          <button
            onClick={splitSet}
            disabled={!!phase?.splitSides?.enabled}
            aria-label="Split current set into L/R sides"
            className={`flex-1 max-w-[160px] py-4 rounded-full text-lg font-semibold transition-colors disabled:opacity-40 ${pillClass}`}
          >
            Split Set
          </button>
        </div>
      </div>

      <div className={`h-1.5 ${trackClass}`}>
        <div
          className={`h-full transition-all duration-200 ${barClass}`}
          style={{ width: `${state.progress * 100}%` }}
        />
      </div>

      {!audioReady && (
        <p className={`text-center text-xs pb-2 ${hintClass}`}>
          Tap start to enable sounds
        </p>
      )}
    </div>
  );
}
