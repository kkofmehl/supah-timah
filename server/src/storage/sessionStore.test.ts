import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import type { SessionData } from 'express-session';
import { JsonSessionStore } from './sessionStore.js';

function makeSession(expiresAtMs: number): SessionData {
  return {
    cookie: {
      originalMaxAge: Math.max(0, expiresAtMs - Date.now()),
      expires: new Date(expiresAtMs),
      httpOnly: true,
      path: '/',
    },
    authenticated: true,
  } as SessionData;
}

function getSession(store: JsonSessionStore, sid: string) {
  return new Promise<SessionData | null | undefined>((resolve, reject) => {
    store.get(sid, (err, sess) => (err ? reject(err) : resolve(sess)));
  });
}

function setSession(store: JsonSessionStore, sid: string, sess: SessionData) {
  return new Promise<void>((resolve, reject) => {
    store.set(sid, sess, (err) => (err ? reject(err) : resolve()));
  });
}

function destroySession(store: JsonSessionStore, sid: string) {
  return new Promise<void>((resolve, reject) => {
    store.destroy(sid, (err) => (err ? reject(err) : resolve()));
  });
}

function touchSession(store: JsonSessionStore, sid: string, sess: SessionData) {
  return new Promise<void>((resolve, reject) => {
    store.touch(sid, sess, (err) => (err ? reject(err) : resolve()));
  });
}

describe('JsonSessionStore', () => {
  let tmpDir: string;
  let filePath: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'timah-session-'));
    filePath = path.join(tmpDir, 'sessions.json');
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('persists sessions across store restarts', async () => {
    const store1 = new JsonSessionStore(filePath);
    const expires = Date.now() + 60_000;
    await setSession(store1, 'sid-1', makeSession(expires));

    const store2 = new JsonSessionStore(filePath);
    const loaded = await getSession(store2, 'sid-1');
    expect(loaded).toBeTruthy();
    expect((loaded as SessionData & { authenticated?: boolean }).authenticated).toBe(true);
  });

  it('returns null for expired sessions', async () => {
    const store1 = new JsonSessionStore(filePath);
    await setSession(store1, 'sid-expired', makeSession(Date.now() - 1_000));

    const store2 = new JsonSessionStore(filePath);
    expect(await getSession(store2, 'sid-expired')).toBeNull();
  });

  it('removes destroyed sessions across restarts', async () => {
    const store1 = new JsonSessionStore(filePath);
    await setSession(store1, 'sid-1', makeSession(Date.now() + 60_000));
    await destroySession(store1, 'sid-1');

    const store2 = new JsonSessionStore(filePath);
    expect(await getSession(store2, 'sid-1')).toBeNull();
  });

  it('updates cookie expiration on touch', async () => {
    const store1 = new JsonSessionStore(filePath);
    const initial = Date.now() + 10_000;
    const extended = Date.now() + 120_000;
    await setSession(store1, 'sid-1', makeSession(initial));
    await touchSession(store1, 'sid-1', makeSession(extended));

    const store2 = new JsonSessionStore(filePath);
    const loaded = await getSession(store2, 'sid-1');
    expect(Date.parse(String(loaded?.cookie.expires))).toBe(extended);
  });

  it('starts empty when the backing file is corrupt', async () => {
    await fs.writeFile(filePath, '{not-valid-json', 'utf-8');
    const store = new JsonSessionStore(filePath);
    expect(await getSession(store, 'sid-1')).toBeNull();
  });
});
