import { getDb } from './db';
import { emitRealtimeEvent } from './event-bus';

declare global {
  // eslint-disable-next-line no-var
  var __bunkerWorkersStarted: boolean | undefined;
}

export function ensureBackgroundWorkersRunning(): void {
  if (global.__bunkerWorkersStarted) {
    return;
  }
  global.__bunkerWorkersStarted = true;

  // Worker 1 (every 45s): Auto-confirm expired PENDING_CONFIRM matches & prune expired ready_queue
  const matchTimer = setInterval(async () => {
    try {
      const db = getDb();
      const nowIso = new Date().toISOString();

      const pruned = db
        .prepare('DELETE FROM ready_queue WHERE expires_at <= ?')
        .run(nowIso);
      if (Number(pruned.changes) > 0) {
        emitRealtimeEvent('ready:update');
      }

      const { autoConfirmExpiredMatches } = await import('./tournament-engine');
      autoConfirmExpiredMatches();
    } catch {
      // Non-fatal background tick error
    }
  }, 45_000);

  if (typeof matchTimer.unref === 'function') {
    matchTimer.unref();
  }

  // Worker 2 (every 65s): Sync Monobank ZSU Jar when MONOBANK_TOKEN is configured
  const monoTimer = setInterval(async () => {
    if (!process.env.MONOBANK_TOKEN) return;
    try {
      const { syncMonobankJarFromApi } = await import('./monobank');
      await syncMonobankJarFromApi();
    } catch {
      // Ignore rate-limit or transient network errors
    }
  }, 65_000);

  if (typeof monoTimer.unref === 'function') {
    monoTimer.unref();
  }
}
