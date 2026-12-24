import type { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { endpoints } from '@/db/schema';
import { ApiError, handleApiError, parseIdParam } from '@/lib/api';
import { requireApiUser } from '@/lib/auth';
import { createRedis, redis } from '@/lib/redis';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireApiUser(request);
    const { id: rawId } = await context.params;
    const endpointId = parseIdParam(rawId);

    const [endpoint] = await db
      .select({ id: endpoints.id })
      .from(endpoints)
      .where(and(eq(endpoints.id, endpointId), eq(endpoints.userId, auth.user.id)))
      .limit(1);
    if (!endpoint) throw new ApiError(404, '端点不存在');

    const encoder = new TextEncoder();
    let cleanup: (() => Promise<void>) | null = null;

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        let heartbeat: ReturnType<typeof setInterval> | null = null;
        const subscriber = createRedis();

        const enqueue = (chunk: string) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(chunk));
          } catch {
            // controller already closed
          }
        };

        cleanup = async () => {
          if (closed) return;
          closed = true;
          if (heartbeat) clearInterval(heartbeat);
          request.signal.removeEventListener('abort', onAbort);
          try {
            await subscriber.unsubscribe(`hook:new:${endpointId}`);
          } catch {
            // ignore
          }
          subscriber.disconnect();
          try {
            controller.close();
          } catch {
            // already closed
          }
        };

        const onAbort = () => {
          void cleanup?.();
        };

        enqueue(`event: connected\ndata: ${JSON.stringify({ endpointId, ts: Date.now() })}\n\n`);
        request.signal.addEventListener('abort', onAbort);

        try {
          await subscriber.subscribe(`hook:new:${endpointId}`);
        } catch {
          enqueue(`event: error\ndata: ${JSON.stringify({ message: 'stream unavailable' })}\n\n`);
          await cleanup();
          return;
        }

        subscriber.on('message', (_channel: string, message: string) => {
          enqueue(`event: request\ndata: ${message}\n\n`);
        });
        subscriber.on('error', () => {
          void cleanup?.();
        });

        heartbeat = setInterval(() => {
          void (async () => {
            if (closed) return;
            try {
              const alive = await redis.exists(`sess:${auth.sid}`);
              if (!alive) {
                enqueue(`event: error\ndata: ${JSON.stringify({ message: 'session expired' })}\n\n`);
                await cleanup?.();
                return;
              }
            } catch {
              // keep connection alive across transient redis blips
            }
            enqueue(`event: ping\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
          })();
        }, 15000);
      },
      cancel() {
        void cleanup?.();
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
