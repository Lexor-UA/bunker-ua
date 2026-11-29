// ============================================================================
// Real-Time Server-Sent Events (SSE) EventBus for BUNKER ARENA OS 2.0
// Broadcasts live updates (< 15ms) across Browser, Telegram Mini App & OBS Overlays
// ============================================================================

export type RealtimeEventType =
  | 'match:update'
  | 'jar:update'
  | 'ready:update'
  | 'bracket:update'
  | 'pickem:update'
  | 'tournament:update';

export interface RealtimeEventPayload {
  type: RealtimeEventType;
  tournamentId?: string;
  matchId?: string;
  data?: Record<string, unknown>;
  ts: string;
}

type Listener = (event: RealtimeEventPayload) => void;

interface GlobalEventBus {
  listeners: Set<Listener>;
}

declare global {
  // eslint-disable-next-line no-var
  var __bunkerEventBus: GlobalEventBus | undefined;
}

function getBus(): GlobalEventBus {
  if (!global.__bunkerEventBus) {
    global.__bunkerEventBus = {
      listeners: new Set<Listener>(),
    };
  }
  return global.__bunkerEventBus;
}

export function subscribeRealtimeEvents(listener: Listener): () => void {
  const bus = getBus();
  bus.listeners.add(listener);
  return () => {
    bus.listeners.delete(listener);
  };
}

export function emitRealtimeEvent(
  type: RealtimeEventType,
  extra: Omit<RealtimeEventPayload, 'type' | 'ts'> = {}
): void {
  const bus = getBus();
  const payload: RealtimeEventPayload = {
    type,
    ...extra,
    ts: new Date().toISOString(),
  };
  for (const fn of bus.listeners) {
    try {
      fn(payload);
    } catch {
      // Ignore individual closed stream errors
    }
  }
}

export function getActiveRealtimeSubscriberCount(): number {
  return getBus().listeners.size;
}
