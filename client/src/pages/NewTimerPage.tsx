import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  TEMPLATE_INFO,
  type TemplateType,
  createBlankTimer,
  createSimpleTimer,
  createHiitTimer,
  createTabataTimer,
  createCircuitTimer,
  createEmomTimer,
} from '../lib/templates';
import { createTimer } from '../lib/api';
import { DurationStepper } from '../components/DurationStepper';

export function NewTimerPage() {
  const navigate = useNavigate();
  const [template, setTemplate] = useState<TemplateType | null>(null);
  const [name, setName] = useState('My Timer');
  const [saving, setSaving] = useState(false);

  // Simple / HIIT params
  const [workSeconds, setWorkSeconds] = useState(40);
  const [restSeconds, setRestSeconds] = useState(20);
  const [rounds, setRounds] = useState(5);
  const [warmupSeconds, setWarmupSeconds] = useState(300);
  const [cooldownSeconds, setCooldownSeconds] = useState(300);
  const [roundRestSeconds, setRoundRestSeconds] = useState(60);

  // Circuit params
  const [exercises, setExercises] = useState([
    { name: 'Exercise 1', durationSeconds: 30 },
    { name: 'Exercise 2', durationSeconds: 30 },
  ]);
  const [restBetweenExercises, setRestBetweenExercises] = useState(10);
  const [restBetweenRounds, setRestBetweenRounds] = useState(60);

  // EMOM params
  const [intervalSeconds, setIntervalSeconds] = useState(60);
  const [emomWorkSeconds, setEmomWorkSeconds] = useState(40);
  const [exerciseLabel, setExerciseLabel] = useState('Work');

  const handleCreate = async () => {
    if (!template) return;
    setSaving(true);

    let timer;
    switch (template) {
      case 'blank':
        timer = createBlankTimer(name);
        break;
      case 'simple':
        timer = createSimpleTimer({ name, workSeconds, restSeconds, rounds });
        break;
      case 'hiit':
        timer = createHiitTimer({
          name,
          warmupSeconds,
          workSeconds,
          restSeconds,
          rounds,
          roundRestSeconds,
          cooldownSeconds,
        });
        break;
      case 'tabata':
        timer = createTabataTimer({ name, rounds });
        break;
      case 'circuit':
        timer = createCircuitTimer({
          name,
          exercises,
          rounds,
          restBetweenExercisesSeconds: restBetweenExercises,
          restBetweenRoundsSeconds: restBetweenRounds,
        });
        break;
      case 'emom':
        timer = createEmomTimer({
          name,
          intervalSeconds,
          rounds,
          exerciseLabel,
          workSeconds: emomWorkSeconds,
        });
        break;
    }

    const saved = await createTimer(timer);
    setSaving(false);
    navigate(`/edit/${saved.id}`);
  };

  if (!template) {
    return (
      <div className="min-h-full p-5">
        <header className="mb-6">
          <button
            onClick={() => navigate('/')}
            className="text-ink-muted text-sm mb-3 px-3.5 py-1.5 -ml-3.5 rounded-full hover:bg-surface-muted transition-colors"
          >
            ← Back
          </button>
          <h1 className="text-2xl font-bold tracking-tight text-ink">New Timer</h1>
          <p className="text-ink-muted mt-1">Choose a template</p>
        </header>

        <div className="grid gap-3">
          {(Object.keys(TEMPLATE_INFO) as TemplateType[]).map((key) => (
            <button
              key={key}
              onClick={() => setTemplate(key)}
              className="text-left p-5 rounded-3xl bg-surface border border-line shadow-[0_2px_12px_rgba(47,50,65,0.04)] transition-colors hover:border-accent-hover active:bg-surface-muted"
            >
              <h2 className="font-semibold text-ink">{TEMPLATE_INFO[key].label}</h2>
              <p className="text-sm text-ink-muted mt-0.5">
                {TEMPLATE_INFO[key].description}
              </p>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full p-5 pb-28">
      <header className="mb-6">
        <button
          onClick={() => setTemplate(null)}
          className="text-ink-muted text-sm mb-3 px-3.5 py-1.5 -ml-3.5 rounded-full hover:bg-surface-muted transition-colors"
        >
          ← Back
        </button>
        <h1 className="text-2xl font-bold tracking-tight text-ink">
          {TEMPLATE_INFO[template].label} Timer
        </h1>
      </header>

      <div className="space-y-6">
        <div>
          <label className="text-sm text-ink-muted">Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full mt-1.5 px-4 py-2.5 rounded-2xl bg-surface border border-line text-ink focus:outline-none focus:border-accent-hover focus:ring-2 focus:ring-accent/40 transition-colors"
          />
        </div>

        {(template === 'simple' || template === 'hiit') && (
          <>
            {template === 'hiit' && (
              <DurationStepper
                label="Warmup"
                valueSeconds={warmupSeconds}
                onChange={setWarmupSeconds}
              />
            )}
            <DurationStepper
              label="Work"
              valueSeconds={workSeconds}
              onChange={setWorkSeconds}
            />
            <DurationStepper
              label="Rest"
              valueSeconds={restSeconds}
              onChange={setRestSeconds}
            />
            <div>
              <label className="text-sm text-ink-muted">Rounds</label>
              <input
                type="number"
                min={1}
                value={rounds}
                onChange={(e) => setRounds(Number(e.target.value))}
                className="w-full mt-1.5 px-4 py-2.5 rounded-2xl bg-surface border border-line text-ink focus:outline-none focus:border-accent-hover focus:ring-2 focus:ring-accent/40 transition-colors"
              />
            </div>
            {template === 'hiit' && (
              <>
                <DurationStepper
                  label="Rest between rounds"
                  valueSeconds={roundRestSeconds}
                  onChange={setRoundRestSeconds}
                />
                <DurationStepper
                  label="Cooldown"
                  valueSeconds={cooldownSeconds}
                  onChange={setCooldownSeconds}
                />
              </>
            )}
          </>
        )}

        {template === 'tabata' && (
          <div>
            <label className="text-sm text-ink-muted">Rounds</label>
            <input
              type="number"
              min={1}
              value={rounds}
              onChange={(e) => setRounds(Number(e.target.value))}
              className="w-full mt-1.5 px-4 py-2.5 rounded-2xl bg-surface border border-line text-ink focus:outline-none focus:border-accent-hover focus:ring-2 focus:ring-accent/40 transition-colors"
            />
            <p className="text-sm text-ink-muted mt-2">20s work / 10s rest</p>
          </div>
        )}

        {template === 'circuit' && (
          <>
            <div className="space-y-3">
              <label className="text-sm text-ink-muted">Exercises</label>
              {exercises.map((ex, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    value={ex.name}
                    onChange={(e) => {
                      const next = [...exercises];
                      next[i] = { ...ex, name: e.target.value };
                      setExercises(next);
                    }}
                    className="flex-1 px-4 py-2.5 rounded-2xl bg-surface border border-line text-ink focus:outline-none focus:border-accent-hover focus:ring-2 focus:ring-accent/40 transition-colors"
                  />
                  <input
                    type="number"
                    min={5}
                    value={ex.durationSeconds}
                    onChange={(e) => {
                      const next = [...exercises];
                      next[i] = {
                        ...ex,
                        durationSeconds: Number(e.target.value),
                      };
                      setExercises(next);
                    }}
                    className="w-20 px-3 py-2.5 rounded-2xl bg-surface border border-line text-ink focus:outline-none focus:border-accent-hover focus:ring-2 focus:ring-accent/40 transition-colors"
                  />
                </div>
              ))}
              <button
                onClick={() =>
                  setExercises([
                    ...exercises,
                    {
                      name: `Exercise ${exercises.length + 1}`,
                      durationSeconds: 30,
                    },
                  ])
                }
                className="text-sm font-medium text-accent-text px-3.5 py-1.5 rounded-full bg-accent/35 hover:bg-accent/55 transition-colors"
              >
                + Add exercise
              </button>
            </div>
            <div>
              <label className="text-sm text-ink-muted">Rounds</label>
              <input
                type="number"
                min={1}
                value={rounds}
                onChange={(e) => setRounds(Number(e.target.value))}
                className="w-full mt-1.5 px-4 py-2.5 rounded-2xl bg-surface border border-line text-ink focus:outline-none focus:border-accent-hover focus:ring-2 focus:ring-accent/40 transition-colors"
              />
            </div>
            <DurationStepper
              label="Rest between exercises"
              valueSeconds={restBetweenExercises}
              onChange={setRestBetweenExercises}
            />
            <DurationStepper
              label="Rest between rounds"
              valueSeconds={restBetweenRounds}
              onChange={setRestBetweenRounds}
            />
          </>
        )}

        {template === 'emom' && (
          <>
            <div>
              <label className="text-sm text-ink-muted">Exercise</label>
              <input
                value={exerciseLabel}
                onChange={(e) => setExerciseLabel(e.target.value)}
                className="w-full mt-1.5 px-4 py-2.5 rounded-2xl bg-surface border border-line text-ink focus:outline-none focus:border-accent-hover focus:ring-2 focus:ring-accent/40 transition-colors"
              />
            </div>
            <DurationStepper
              label="Interval length"
              valueSeconds={intervalSeconds}
              onChange={setIntervalSeconds}
            />
            <DurationStepper
              label="Work duration"
              valueSeconds={emomWorkSeconds}
              onChange={setEmomWorkSeconds}
            />
            <div>
              <label className="text-sm text-ink-muted">Rounds</label>
              <input
                type="number"
                min={1}
                value={rounds}
                onChange={(e) => setRounds(Number(e.target.value))}
                className="w-full mt-1.5 px-4 py-2.5 rounded-2xl bg-surface border border-line text-ink focus:outline-none focus:border-accent-hover focus:ring-2 focus:ring-accent/40 transition-colors"
              />
            </div>
          </>
        )}
      </div>

      <div className="fixed bottom-0 left-0 right-0 p-5 bg-canvas/90 backdrop-blur-md border-t border-line">
        <button
          onClick={handleCreate}
          disabled={saving || !name}
          className="w-full py-3.5 rounded-full bg-accent text-accent-ink font-semibold text-lg transition-colors hover:bg-accent-hover active:bg-accent-hover disabled:opacity-50"
        >
          {saving
            ? 'Creating…'
            : template === 'blank'
              ? 'Create & Edit'
              : 'Create Timer'}
        </button>
      </div>
    </div>
  );
}
