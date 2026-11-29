import {
  emitRealtimeEvent,
  subscribeRealtimeEvents,
} from '@/lib/event-bus';
import { ensureBackgroundWorkersRunning } from '@/lib/background-workers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  ensureBackgroundWorkersRunning();

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;
  let keepAliveTimer: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const send = (obj: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(obj)}\n\n`)
          );
        } catch {
          // Stream closed
        }
      };

      send({ type: 'connected', ts: new Date().toISOString() });

      cleanup = subscribeRealtimeEvents((event) => {
        send(event);
      });

      keepAliveTimer = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': ping\n\n'));
        } catch {
          // Ignore closed stream
        }
      }, 20000);

      req.signal.addEventListener('abort', () => {
        if (cleanup) cleanup();
        if (keepAliveTimer) clearInterval(keepAliveTimer);
        try {
          controller.close();
        } catch {
          // Ignore
        }
      });
    },
    cancel() {
      if (cleanup) cleanup();
      if (keepAliveTimer) clearInterval(keepAliveTimer);
    },
  });

  // Reference emitRealtimeEvent so module stays linked
  void emitRealtimeEvent;

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
