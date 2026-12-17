import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  createId,
  isPhase,
  type Phase,
  type PhaseType,
  type RepeatBlock,
  type Timer,
  type TimerNode,
} from '@supah-timah/shared';
import { ApiError, getTimer, updateTimer } from '../lib/api';
import { DEFAULT_PHASE_COLORS } from '../lib/colors';
import { moveItem } from '../lib/moveItem';
import { saveAndNavigate } from '../lib/saveTimer';
import { calculateTotalDurationAccurate } from '../lib/timerEngine';
import { DurationStepper, formatDurationLabel } from '../components/DurationStepper';
import { ColorPicker } from '../components/ColorPicker';
import { SoundSettingsEditor } from '../components/SoundSettingsEditor';

const PHASE_TYPES: { value: PhaseType; label: string }[] = [
  { value: 'get_ready', label: 'Get Ready' },
  { value: 'warmup', label: 'Warmup' },
  { value: 'work', label: 'Work' },
  { value: 'rest', label: 'Rest' },
  { value: 'switch', label: 'Switch' },
  { value: 'cooldown', label: 'Cooldown' },
];

const PHASE_TYPE_LABELS = Object.fromEntries(
  PHASE_TYPES.map((t) => [t.value, t.label]),
) as Record<PhaseType, string>;

function cloneTimerNode(node: TimerNode): TimerNode {
  if (isPhase(node)) {
    return { ...node, id: createId() };
  }
  return {
    ...node,
    id: createId(),
    children: node.children.map(cloneTimerNode),
  };
}

function createDefaultPhase(): Phase {
  return {
    kind: 'phase',
    id: createId(),
    type: 'work',
    label: 'Work',
    durationSeconds: 30,
    color: DEFAULT_PHASE_COLORS.work,
    halfwayNotification: false,
  };
}

function createDefaultRepeat(): RepeatBlock {
  return {
    kind: 'repeat',
    id: createId(),
    label: 'Round',
    repeatCount: 3,
    children: [createDefaultPhase()],
  };
}

interface MoveControlsProps {
  index: number;
  total: number;
  onMove: (direction: -1 | 1) => void;
}

function MoveControls({ index, total, onMove }: MoveControlsProps) {
  return (
    <div className="flex flex-col gap-1 shrink-0">
      <button
        type="button"
        aria-label="Move up"
        disabled={index === 0}
        onClick={() => onMove(-1)}
        className="w-7 h-7 rounded-full bg-surface-muted border border-line text-ink text-xs leading-none flex items-center justify-center disabled:opacity-30 disabled:pointer-events-none active:bg-surface-hover transition-colors"
      >
        ▲
      </button>
      <button
        type="button"
        aria-label="Move down"
        disabled={index >= total - 1}
        onClick={() => onMove(1)}
        className="w-7 h-7 rounded-full bg-surface-muted border border-line text-ink text-xs leading-none flex items-center justify-center disabled:opacity-30 disabled:pointer-events-none active:bg-surface-hover transition-colors"
      >
        ▼
      </button>
    </div>
  );
}

interface PhaseEditorProps {
  phase: Phase;
  onChange: (phase: Phase) => void;
  onDelete: () => void;
  onDuplicate: () => void;
}

function PhaseEditor({ phase, onChange, onDelete, onDuplicate }: PhaseEditorProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <select
          value={phase.type}
          onChange={(e) => {
            const type = e.target.value as PhaseType;
            onChange({
              ...phase,
              type,
              label: PHASE_TYPE_LABELS[type],
            });
          }}
          className="px-3.5 py-1.5 rounded-full bg-canvas border border-line text-ink text-sm focus:outline-none focus:border-accent-hover"
        >
          {PHASE_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-2">
          <button
            onClick={onDuplicate}
            className="text-accent-text text-sm font-medium px-3 py-1 rounded-full hover:bg-accent/30 transition-colors"
          >
            Duplicate
          </button>
          <button
            onClick={onDelete}
            className="text-rose-ink text-sm font-medium px-3 py-1 rounded-full hover:bg-rose/60 transition-colors"
          >
            Remove
          </button>
        </div>
      </div>

      <input
        value={phase.label}
        onChange={(e) => onChange({ ...phase, label: e.target.value })}
        placeholder="Label"
        className="w-full px-4 py-2 rounded-2xl bg-canvas border border-line text-ink placeholder:text-ink-muted/70 focus:outline-none focus:border-accent-hover focus:ring-2 focus:ring-accent/40 transition-colors"
      />

      <DurationStepper
        valueSeconds={phase.durationSeconds}
        onChange={(s) => onChange({ ...phase, durationSeconds: s })}
      />

      <ColorPicker
        value={phase.color}
        onChange={(color) => onChange({ ...phase, color })}
      />

      <label className="flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={phase.halfwayNotification}
          onChange={(e) =>
            onChange({ ...phase, halfwayNotification: e.target.checked })
          }
          className="accent-accent-text"
        />
        Halfway notification
      </label>

      <label className="flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={!!phase.splitSides?.enabled}
          onChange={(e) =>
            onChange({
              ...phase,
              splitSides: e.target.checked
                ? { enabled: true, switchDurationSeconds: 5 }
                : undefined,
              halfwayNotification: e.target.checked
                ? false
                : phase.halfwayNotification,
            })
          }
          className="accent-accent-text"
        />
        Split L/R
      </label>

      {phase.splitSides?.enabled && (
        <DurationStepper
          label="Switch duration"
          valueSeconds={phase.splitSides.switchDurationSeconds}
          onChange={(s) =>
            onChange({
              ...phase,
              splitSides: { enabled: true, switchDurationSeconds: s },
            })
          }
          step={1}
        />
      )}
    </div>
  );
}

interface RepeatEditorProps {
  block: RepeatBlock;
  onChange: (block: RepeatBlock) => void;
  onDelete: () => void;
  onDuplicate: () => void;
}

function RepeatEditor({ block, onChange, onDelete, onDuplicate }: RepeatEditorProps) {
  const updateChild = (index: number, child: TimerNode) => {
    const children = [...block.children];
    children[index] = child;
    onChange({ ...block, children });
  };

  const deleteChild = (index: number) => {
    onChange({
      ...block,
      children: block.children.filter((_, i) => i !== index),
    });
  };

  const moveChild = (index: number, direction: -1 | 1) => {
    onChange({ ...block, children: moveItem(block.children, index, direction) });
  };

  const addPhase = () => {
    onChange({ ...block, children: [...block.children, createDefaultPhase()] });
  };

  return (
    <div className="space-y-3 border-l-2 border-accent pl-3.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-accent-text bg-accent/35 px-2.5 py-1 rounded-full">
          Repeat Block
        </span>
        <div className="flex items-center gap-2">
          <button
            onClick={onDuplicate}
            className="text-accent-text text-sm font-medium px-3 py-1 rounded-full hover:bg-accent/30 transition-colors"
          >
            Duplicate
          </button>
          <button
            onClick={onDelete}
            className="text-rose-ink text-sm font-medium px-3 py-1 rounded-full hover:bg-rose/60 transition-colors"
          >
            Remove
          </button>
        </div>
      </div>

      <input
        value={block.label}
        onChange={(e) => onChange({ ...block, label: e.target.value })}
        placeholder="Block label"
        className="w-full px-4 py-2 rounded-2xl bg-canvas border border-line text-ink placeholder:text-ink-muted/70 focus:outline-none focus:border-accent-hover focus:ring-2 focus:ring-accent/40 transition-colors"
      />

      <div>
        <label className="text-sm text-ink-muted">Repeat count</label>
        <input
          type="number"
          min={1}
          value={block.repeatCount}
          onChange={(e) =>
            onChange({ ...block, repeatCount: Number(e.target.value) })
          }
          className="w-full mt-1.5 px-4 py-2 rounded-2xl bg-canvas border border-line text-ink focus:outline-none focus:border-accent-hover focus:ring-2 focus:ring-accent/40 transition-colors"
        />
      </div>

      <DurationStepper
        label="Rest between repeats"
        valueSeconds={block.restBetweenRepeatsSeconds ?? 0}
        onChange={(s) =>
          onChange({
            ...block,
            restBetweenRepeatsSeconds: s > 0 ? s : undefined,
          })
        }
      />

      <div className="space-y-2.5 pl-1">
        {block.children.map((child, i) => (
          <div
            key={child.id}
            className="bg-canvas/80 border border-line rounded-2xl p-3.5 flex items-start gap-2.5"
          >
            <MoveControls
              index={i}
              total={block.children.length}
              onMove={(direction) => moveChild(i, direction)}
            />
            <div className="flex-1 min-w-0">
              {isPhase(child) ? (
                <PhaseEditor
                  phase={child}
                  onChange={(p) => updateChild(i, p)}
                  onDelete={() => deleteChild(i)}
                  onDuplicate={() =>
                    onChange({
                      ...block,
                      children: [
                        ...block.children.slice(0, i + 1),
                        cloneTimerNode(child),
                        ...block.children.slice(i + 1),
                      ],
                    })
                  }
                />
              ) : (
                <RepeatEditor
                  block={child}
                  onChange={(b) => updateChild(i, b)}
                  onDelete={() => deleteChild(i)}
                  onDuplicate={() =>
                    onChange({
                      ...block,
                      children: [
                        ...block.children.slice(0, i + 1),
                        cloneTimerNode(child),
                        ...block.children.slice(i + 1),
                      ],
                    })
                  }
                />
              )}
            </div>
          </div>
        ))}
        <button
          onClick={addPhase}
          className="text-sm font-medium text-accent-text px-3.5 py-1.5 rounded-full bg-accent/35 hover:bg-accent/55 transition-colors"
        >
          + Add phase
        </button>
      </div>
    </div>
  );
}

interface NodeEditorProps {
  node: TimerNode;
  onChange: (node: TimerNode) => void;
  onDelete: () => void;
  onDuplicate: () => void;
}

function NodeEditor({ node, onChange, onDelete, onDuplicate }: NodeEditorProps) {
  if (isPhase(node)) {
    return (
      <PhaseEditor
        phase={node}
        onChange={onChange}
        onDelete={onDelete}
        onDuplicate={onDuplicate}
      />
    );
  }
  return (
    <RepeatEditor
      block={node}
      onChange={onChange}
      onDelete={onDelete}
      onDuplicate={onDuplicate}
    />
  );
}

export function EditTimerPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [timer, setTimer] = useState<Timer | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [showSounds, setShowSounds] = useState(false);

  useEffect(() => {
    if (!id) return;
    getTimer(id).then(setTimer);
  }, [id]);

  useEffect(() => {
    if (timer) document.title = `Edit ${timer.name} — Supah Timah`;
  }, [timer]);

  const updateNodes = useCallback((nodes: TimerNode[]) => {
    setTimer((t) => (t ? { ...t, nodes } : t));
  }, []);

  const handleSaveAndNavigate = async (to: string) => {
    if (!timer || saving) return;
    setSaveError('');
    setSaving(true);
    try {
      await saveAndNavigate(timer, updateTimer, navigate, to);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setSaveError('Session expired. Please sign in again.');
      } else if (err instanceof Error && err.name === 'AbortError') {
        setSaveError('Save timed out. Please try again.');
      } else {
        setSaveError('Failed to save timer. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  if (!timer) {
    return <p className="p-5 text-ink-muted">Loading…</p>;
  }

  const totalSeconds = calculateTotalDurationAccurate(timer.nodes);

  return (
    <div className="min-h-full pb-28">
      <header className="p-5 border-b border-line bg-surface/70 backdrop-blur-sm space-y-3">
        <button
          onClick={() => navigate('/')}
          className="text-ink-muted text-sm px-3.5 py-1.5 -ml-3.5 rounded-full hover:bg-surface-muted transition-colors"
        >
          ← Back
        </button>
        <input
          value={timer.name}
          onChange={(e) => setTimer({ ...timer, name: e.target.value })}
          className="w-full text-2xl font-bold tracking-tight text-ink bg-transparent focus:outline-none"
        />
        <p className="text-sm text-ink-muted">
          Total: {formatDurationLabel(totalSeconds)}
        </p>
        <button
          type="button"
          onClick={() => handleSaveAndNavigate(`/run/${timer.id}`)}
          disabled={saving}
          className="inline-block px-5 py-2 rounded-full bg-mint text-mint-ink text-sm font-semibold transition-colors hover:bg-mint-hover active:bg-mint-hover disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Run Timer'}
        </button>
      </header>

      <div className="p-5 space-y-4">
        <button
          onClick={() => setShowSounds(!showSounds)}
          className="text-sm font-medium text-accent-text px-4 py-1.5 rounded-full bg-accent/35 hover:bg-accent/55 transition-colors"
        >
          {showSounds ? 'Hide' : 'Show'} sound settings
        </button>
        {showSounds && (
          <SoundSettingsEditor
            settings={timer.globalSounds}
            onChange={(globalSounds) => setTimer({ ...timer, globalSounds })}
          />
        )}

        <div className="space-y-3.5">
          {timer.nodes.map((node, i) => (
            <div
              key={node.id}
              className="bg-surface border border-line rounded-3xl p-4 shadow-[0_2px_12px_rgba(47,50,65,0.04)] flex items-start gap-3"
            >
              <MoveControls
                index={i}
                total={timer.nodes.length}
                onMove={(direction) =>
                  updateNodes(moveItem(timer.nodes, i, direction))
                }
              />
              <div className="flex-1 min-w-0 space-y-3">
                <NodeEditor
                  node={node}
                  onChange={(updated) => {
                    const nodes = [...timer.nodes];
                    nodes[i] = updated;
                    updateNodes(nodes);
                  }}
                  onDelete={() =>
                    updateNodes(timer.nodes.filter((_, j) => j !== i))
                  }
                  onDuplicate={() => {
                    const nodes = [...timer.nodes];
                    nodes.splice(i + 1, 0, cloneTimerNode(node));
                    updateNodes(nodes);
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex gap-3 pt-1">
          <button
            onClick={() => updateNodes([...timer.nodes, createDefaultPhase()])}
            className="flex-1 py-2.5 rounded-full bg-surface-muted border border-line text-ink text-sm font-medium transition-colors hover:bg-surface-hover active:bg-surface-hover"
          >
            + Phase
          </button>
          <button
            onClick={() => updateNodes([...timer.nodes, createDefaultRepeat()])}
            className="flex-1 py-2.5 rounded-full bg-surface-muted border border-line text-ink text-sm font-medium transition-colors hover:bg-surface-hover active:bg-surface-hover"
          >
            + Repeat Block
          </button>
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 p-5 bg-canvas/90 backdrop-blur-md border-t border-line">
        {saveError && (
          <p className="text-rose-ink text-sm mb-2 text-center">{saveError}</p>
        )}
        <button
          onClick={() => handleSaveAndNavigate('/')}
          disabled={saving}
          className="w-full py-3.5 rounded-full bg-accent text-accent-ink font-semibold text-lg transition-colors hover:bg-accent-hover active:bg-accent-hover disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save Timer'}
        </button>
      </div>
    </div>
  );
}
