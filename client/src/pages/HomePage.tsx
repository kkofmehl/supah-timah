import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { TimerSummary } from '@supah-timah/shared';
import { deleteTimer, listTimers, logout } from '../lib/api';
import { formatDurationLabel } from '../components/DurationStepper';

export function HomePage() {
  const [timers, setTimers] = useState<TimerSummary[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    document.title = 'Timers — Supah Timah';
    listTimers()
      .then(setTimers)
      .finally(() => setLoading(false));
  }, []);

  const filtered = timers.filter((t) =>
    t.name.toLowerCase().includes(search.toLowerCase()),
  );

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete "${name}"?`)) return;
    await deleteTimer(id);
    setTimers((prev) => prev.filter((t) => t.id !== id));
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-full flex flex-col">
      <header className="flex items-center justify-between px-5 py-4 border-b border-line bg-surface/70 backdrop-blur-sm">
        <h1 className="text-xl font-bold tracking-tight text-ink">Supah Timah</h1>
        <button
          onClick={handleLogout}
          className="px-3.5 py-1.5 rounded-full text-sm text-ink-muted hover:bg-surface-muted active:bg-surface-hover transition-colors"
        >
          Logout
        </button>
      </header>

      <div className="p-5 space-y-5 flex-1">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search timers…"
          className="w-full px-5 py-3 rounded-full bg-surface border border-line text-ink placeholder:text-ink-muted/70 shadow-[0_1px_6px_rgba(47,50,65,0.03)] focus:outline-none focus:border-accent-hover focus:ring-2 focus:ring-accent/40 transition-colors"
        />

        {loading ? (
          <p className="text-ink-muted text-center py-8">Loading…</p>
        ) : filtered.length === 0 ? (
          <p className="text-ink-muted text-center py-8">
            {timers.length === 0
              ? 'No timers yet. Create your first one!'
              : 'No matches found.'}
          </p>
        ) : (
          <ul className="space-y-3">
            {filtered.map((timer) => (
              <li
                key={timer.id}
                className="bg-surface border border-line rounded-3xl p-4 pl-5 flex items-center gap-3 shadow-[0_2px_12px_rgba(47,50,65,0.04)]"
              >
                <div className="flex-1 min-w-0">
                  <h2 className="font-semibold text-ink truncate">{timer.name}</h2>
                  <p className="text-sm text-ink-muted">
                    {formatDurationLabel(timer.totalDurationSeconds)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link
                    to={`/run/${timer.id}`}
                    className="px-4 py-2 rounded-full bg-mint text-mint-ink font-medium text-sm transition-colors hover:bg-mint-hover active:bg-mint-hover"
                  >
                    Run
                  </Link>
                  <Link
                    to={`/edit/${timer.id}`}
                    className="px-4 py-2 rounded-full bg-surface-muted text-ink font-medium text-sm transition-colors hover:bg-surface-hover active:bg-surface-hover"
                  >
                    Edit
                  </Link>
                  <button
                    onClick={() => handleDelete(timer.id, timer.name)}
                    className="px-3.5 py-2 rounded-full bg-rose/60 text-rose-ink font-medium text-sm transition-colors hover:bg-rose active:bg-rose-hover"
                  >
                    Del
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="p-5 border-t border-line bg-canvas/90 backdrop-blur-md">
        <Link
          to="/new"
          className="block w-full py-3.5 rounded-full bg-accent text-accent-ink font-semibold text-center text-lg transition-colors hover:bg-accent-hover active:bg-accent-hover"
        >
          + New Timer
        </Link>
      </div>
    </div>
  );
}
