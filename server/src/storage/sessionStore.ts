import fs from 'fs/promises';
import path from 'path';
import session, { type SessionData } from 'express-session';

const SESSION_FILE_NAME = 'sessions.json';

type SessionMap = Record<string, SessionData>;

function getDefaultSessionFile(): string {
  const dataDir = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');
  return path.join(dataDir, SESSION_FILE_NAME);
}

function isExpired(data: SessionData, now = Date.now()): boolean {
  const expires = data.cookie?.expires;
  if (!expires) return false;
  const expiresMs =
    expires instanceof Date ? expires.getTime() : Date.parse(String(expires));
  return !Number.isNaN(expiresMs) && expiresMs <= now;
}

/**
 * File-backed express-session store on DATA_DIR so sessions survive Fly.io
 * auto-stop restarts and redeploys instead of being wiped with MemoryStore.
 */
export class JsonSessionStore extends session.Store {
  private cache: SessionMap | null = null;
  private readPromise: Promise<SessionMap> | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(private readonly filePath?: string) {
    super();
  }

  private getFilePath(): string {
    return this.filePath ?? getDefaultSessionFile();
  }

  private async readSessions(): Promise<SessionMap> {
    if (this.cache) return this.cache;
    if (this.readPromise) return this.readPromise;

    this.readPromise = (async () => {
      try {
        const raw = await fs.readFile(this.getFilePath(), 'utf-8');
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          this.cache = parsed as SessionMap;
        } else {
          this.cache = {};
        }
      } catch {
        this.cache = {};
      }
      return this.cache;
    })();

    try {
      return await this.readPromise;
    } finally {
      this.readPromise = null;
    }
  }

  private persist(data: SessionMap): Promise<void> {
    const snapshot = JSON.stringify(data, null, 2);
    const filePath = this.getFilePath();
    const tmpPath = `${filePath}.tmp`;

    const write = this.writeQueue
      .catch(() => {})
      .then(async () => {
        await fs.mkdir(path.dirname(filePath), { recursive: true });
        await fs.writeFile(tmpPath, snapshot, { encoding: 'utf-8', mode: 0o600 });
        await fs.rename(tmpPath, filePath);
      });

    this.writeQueue = write;
    return write;
  }

  override get(
    sid: string,
    callback: (err: unknown, session?: SessionData | null) => void,
  ): void {
    this.readSessions()
      .then((sessions) => {
        const data = sessions[sid];
        if (!data) {
          callback(null, null);
          return;
        }
        if (isExpired(data)) {
          delete sessions[sid];
          void this.persist(sessions).catch(() => {});
          callback(null, null);
          return;
        }
        callback(null, data);
      })
      .catch((err) => callback(err));
  }

  override set(
    sid: string,
    sessionData: SessionData,
    callback?: (err?: unknown) => void,
  ): void {
    this.readSessions()
      .then((sessions) => {
        sessions[sid] = sessionData;
        return this.persist(sessions);
      })
      .then(() => callback?.())
      .catch((err) => callback?.(err));
  }

  override destroy(sid: string, callback?: (err?: unknown) => void): void {
    this.readSessions()
      .then((sessions) => {
        if (!(sid in sessions)) return;
        delete sessions[sid];
        return this.persist(sessions);
      })
      .then(() => callback?.())
      .catch((err) => callback?.(err));
  }

  override touch(
    sid: string,
    sessionData: SessionData,
    callback?: (err?: unknown) => void,
  ): void {
    this.readSessions()
      .then((sessions) => {
        const existing = sessions[sid];
        if (!existing) return;
        existing.cookie = sessionData.cookie;
        return this.persist(sessions);
      })
      .then(() => callback?.())
      .catch((err) => callback?.(err));
  }
}
