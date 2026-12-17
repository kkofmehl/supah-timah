import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { login, ApiError } from '../lib/api';

export function LoginPage() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    document.title = 'Login — Supah Timah';
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(password);
      navigate('/');
    } catch (err) {
      if (err instanceof ApiError && err.status === 500) {
        setError('Server not configured. Check APP_PASSWORD_HASH in .env.');
      } else if (err instanceof ApiError) {
        setError(err.message || 'Invalid password');
      } else {
        setError('Invalid password');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-full flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-6 bg-surface border border-line rounded-3xl p-8 shadow-[0_4px_24px_rgba(47,50,65,0.05)]">
        <div className="text-center">
          <h1 className="text-3xl font-bold tracking-tight text-ink">Supah Timah</h1>
          <p className="text-ink-muted mt-2">Workout timers</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            autoFocus
            className="w-full px-5 py-3.5 rounded-full bg-canvas border border-line text-ink placeholder:text-ink-muted/70 focus:outline-none focus:border-accent-hover focus:ring-2 focus:ring-accent/40 text-lg transition-colors"
          />
          {error && <p className="text-rose-ink text-sm text-center">{error}</p>}
          <button
            type="submit"
            disabled={loading || !password}
            className="w-full py-3.5 rounded-full bg-accent text-accent-ink font-semibold text-lg transition-colors hover:bg-accent-hover active:bg-accent-hover disabled:opacity-50"
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
