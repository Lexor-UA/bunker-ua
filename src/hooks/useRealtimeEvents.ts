'use client';

import { useEffect, useRef } from 'react';
import type { RealtimeEventPayload, RealtimeEventType } from '@/lib/event-bus';

export function useRealtimeEvents(
  onEvent: (payload: RealtimeEventPayload) => void,
  filterTypes?: RealtimeEventType[]
) {
  const callbackRef = useRef(onEvent);
  callbackRef.current = onEvent;

  const filterKey = filterTypes ? filterTypes.join(',') : '*';

  useEffect(() => {
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      es = new EventSource('/api/events');
      es.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data) as
            | RealtimeEventPayload
            | { type: 'connected'; ts: string };
          if (parsed.type === 'connected') return;
          if (
            filterTypes &&
            !filterTypes.includes(parsed.type)
          ) {
            return;
          }
          callbackRef.current(parsed);
        } catch {
          // Ignore malformed keepalive
        }
      };
      es.onerror = () => {
        es?.close();
        if (!unmounted) {
          reconnectTimer = setTimeout(connect, 3500);
        }
      };
    };

    connect();

    return () => {
      unmounted = true;
      es?.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey]);
}
