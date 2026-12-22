import type { Request, Response } from 'express';

const sseClients = new Set<Response>();
const MAX_REPLAY_EVENTS = 50;
let nextEventId = 1;
const replayBuffer: Array<{ id: number; frame: string }> = [];

// 25s heartbeat keeps idle connections alive across reverse proxies
const heartbeat = setInterval(() => {
  for (const client of sseClients) {
    try {
      client.write(': ping\n\n');
    } catch {
      sseClients.delete(client);
    }
  }
}, 25_000);
heartbeat.unref();

export function sseHandler(req: Request, res: Response) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  (res as any).flushHeaders?.();

  res.write(
    `data: ${JSON.stringify({ type: 'CONNECTED', message: 'Live Civic Event Stream Active', timestamp: new Date().toISOString() })}\n\n`,
  );

  // Replay missed events if client reconnected with Last-Event-ID header
  const rawLastId = req.headers?.['last-event-id'];
  const lastId = typeof rawLastId === 'string' ? Number.parseInt(rawLastId, 10) : NaN;
  if (Number.isFinite(lastId) && lastId > 0) {
    for (const item of replayBuffer) {
      if (item.id > lastId) {
        try {
          res.write(item.frame);
        } catch {
          return;
        }
      }
    }
  }

  sseClients.add(res);

  req.on('close', () => {
    sseClients.delete(res);
  });
}

export function broadcastSse(event: { type: string; message?: string; payload?: Record<string, unknown> }) {
  const id = nextEventId++;
  const frame = `id: ${id}\ndata: ${JSON.stringify({ ...event, timestamp: new Date().toISOString() })}\n\n`;
  replayBuffer.push({ id, frame });
  if (replayBuffer.length > MAX_REPLAY_EVENTS) {
    replayBuffer.shift();
  }
  for (const client of sseClients) {
    try {
      client.write(frame);
    } catch {
      sseClients.delete(client);
    }
  }
}

export function resetSseReplayBuffer() {
  replayBuffer.length = 0;
}

export function closeSseClients() {
  clearInterval(heartbeat);
  for (const client of sseClients) {
    try {
      client.end();
    } catch {
      // ignore close errors
    }
  }
  sseClients.clear();
}
