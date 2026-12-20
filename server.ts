import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { fileTypeFromBuffer } from 'file-type';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';

import { config } from './server/config';
import { errorHandler, Errors, parse } from './server/lib/errors';
import { attachRequestId, apiNotFoundHandler } from './server/lib/requestId';
import { logger } from './server/lib/logger';
import { prisma } from './server/lib/prisma';
import { sseHandler, closeSseClients } from './server/lib/sse';
import { authenticate, csrfProtect } from './server/modules/authority/auth.service';
import { inScope } from './server/modules/authority/rbac';
import { initQueue, closeQueue } from './server/modules/queue/queue';
import { registerNotificationWorkers } from './server/modules/notifications/notifications.service';
import { registerFileWorkers, localStorage } from './server/modules/files/files.service';
import { registerEscalationWorkers } from './server/modules/escalation/escalation.service';
import { registerBroadcastWorkers } from './server/modules/broadcast/broadcast.service';
import { transcribeAudio, triageComplaint, verifyResolutionEvidence, chatCivicConcierge } from './server/modules/ai/ai.service';

import { publicRouter } from './server/routes/public.routes';
import { authorityRouter } from './server/routes/authority.routes';
import { adminRouter } from './server/routes/admin.routes';
import { whatsappRouter } from './server/routes/whatsapp.routes';
import { devOutbox } from './server/modules/whatsapp/provider';
import { processWebhookEvents } from './server/modules/whatsapp/webhook.service';

const app = express();
app.set('trust proxy', config.TRUST_PROXY);
app.use(attachRequestId);

// Security Headers & Middlewares
app.use(
  helmet({
    contentSecurityPolicy: config.isProd
      ? {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
            fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
            imgSrc: [
              "'self'",
              'data:',
              'blob:',
              'https://*.tile.openstreetmap.org',
              'https://images.unsplash.com',
              'https://api.qrserver.com',
            ],
            connectSrc: ["'self'", 'https://nominatim.openstreetmap.org'],
            objectSrc: ["'none'"],
            frameAncestors: ["'none'"],
          },
        }
      : false,
  }),
);
app.use(cookieParser());
app.use(
  express.json({
    limit: '10mb',
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

// Health & Readiness Probes (unthrottled)
app.get('/healthz', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'samadhan-setu',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.get('/readyz', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: 'ready' });
  } catch {
    res.status(503).json({ status: 'not_ready' });
  }
});

// CORS origin enforcement on /api
app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (!origin) return next();

  if (config.allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    return next();
  }

  if (config.isProd) {
    return res.status(403).json({ error: { code: 'CORS_FORBIDDEN', message: 'Origin not allowed.' } });
  }
  return next();
});

// Global, Auth, OTP, Support & AI Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Too many requests from this IP. Please try again later.' } },
});
app.use('/api', limiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_AUTH_ATTEMPTS', message: 'Too many authentication attempts. Please wait 15 minutes and try again.' } },
});
app.use('/api/authority/login', authLimiter);
app.use('/api/authority/mfa/complete', authLimiter);
app.use('/api/authority/activate', authLimiter);

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_OTP_REQUESTS', message: 'Too many OTP requests. Please wait a few minutes before retrying.' } },
});
app.use('/api/public/otp/request', otpLimiter);

const supportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Too many support inquiries submitted. Please try again shortly.' } },
});
app.use('/api/public/support', supportLimiter);

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'AI rate limit exceeded. Please try again later.' } },
});
app.use('/api/transcribe', aiLimiter);
app.use('/api/ai', aiLimiter);

const complaintSubmitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Too many complaints submitted from this IP. Please try again shortly.' } },
});
app.post('/api/public/complaints', complaintSubmitLimiter);

const upvoteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Too many support actions from this IP. Please try again shortly.' } },
});
app.post('/api/public/complaints/:id/upvote', upvoteLimiter);

// API Routes
app.use('/api/public', publicRouter);
app.use('/api/authority', authorityRouter);
app.use('/api/admin', adminRouter);
app.use('/api/whatsapp', whatsappRouter);

// AI Voice-to-Text Transcription & Triage API
app.post('/api/transcribe', async (req, res, next) => {
  try {
    const body = parse(
      z.object({
        audioData: z.string().min(1).max(8_000_000),
        mimeType: z.string().max(80).optional(),
        language: z.enum(['en', 'hi']).optional(),
      }),
      req.body,
    );
    const result = await transcribeAudio(body.audioData, body.mimeType, body.language);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.post('/api/ai/triage', async (req, res, next) => {
  try {
    const body = parse(
      z.object({
        text: z.string().trim().min(1).max(2000),
      }),
      req.body,
    );
    const result = await triageComplaint(body.text);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

const inlineImageSchema = z
  .object({
    data: z.string().min(1).max(8_000_000),
    mimeType: z.string().regex(/^image\//, 'mimeType must be an image/* type'),
  })
  .optional();

app.post('/api/ai/verify-resolution', authenticate, csrfProtect, async (req, res, next) => {
  try {
    const body = parse(
      z.object({
        ticketId: z.string().uuid().optional(),
        issueDescription: z.string().min(3).max(2000).optional(),
        beforeImageUrl: z.string().max(1000).optional(),
        afterImageUrl: z.string().max(1000).optional(),
        beforeImageBase64: inlineImageSchema,
        afterImageBase64: inlineImageSchema,
      }),
      req.body,
    );
    if (body.ticketId && req.authUser) {
      const ticket = await prisma.ticket.findUnique({
        where: { id: body.ticketId },
        select: { departmentId: true, zoneId: true, wardId: true },
      });
      if (!ticket) return next(Errors.notFound('Ticket'));
      if (!inScope(req.authUser, ticket)) {
        return next(Errors.forbidden('This complaint is outside your assigned ward, zone, or department.'));
      }
    }
    const result = await verifyResolutionEvidence({
      ticketId: body.ticketId,
      issueDescription: body.issueDescription || 'Civic infrastructure repair',
      beforeImageUrl: body.beforeImageUrl,
      afterImageUrl: body.afterImageUrl,
      beforeImageBase64: body.beforeImageBase64,
      afterImageBase64: body.afterImageBase64,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// AI Civic Concierge Chat API ("Samadhan Sahayak")
app.post('/api/ai/chat', async (req, res, next) => {
  try {
    const body = parse(
      z.object({
        messages: z
          .array(
            z.object({
              role: z.enum(['user', 'assistant']),
              content: z.string().max(2000),
            }),
          )
          .max(20)
          .optional(),
        message: z.string().trim().min(1).max(2000).optional(),
        language: z.enum(['en', 'hi']).optional(),
      }),
      req.body,
    );
    const messages = body.messages || [];
    if (!body.message && messages.length === 0) {
      return next(Errors.badRequest('message or messages required'));
    }
    const currentMessage = body.message || messages[messages.length - 1]?.content || '';
    const result = await chatCivicConcierge({
      messages,
      message: currentMessage,
      language: body.language,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Secure File Server (Signed local file links)
app.get('/api/files/:token', async (req, res, next) => {
  try {
    const verified = localStorage.verify(req.params.token);
    if (!verified || !verified.k) return res.status(403).send('Invalid or expired file link');
    const buf = await localStorage.get(verified.k);
    const sniffed = await fileTypeFromBuffer(buf);
    const mime = sniffed?.mime || 'application/octet-stream';
    const isSafeInline = mime.startsWith('image/') || mime === 'application/pdf';
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', isSafeInline ? 'inline' : 'attachment');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

// Real-Time Server-Sent Events (SSE) Live Feed
app.get('/api/events', sseHandler);
export { broadcastSse } from './server/lib/sse';

// Dev Outbox Endpoint (Development Mode Only)
if (!config.isProd) {
  app.get('/api/dev/outbox', (_req, res) => {
    res.json(devOutbox);
  });

  app.post('/api/dev/whatsapp/simulate-status', async (req, res) => {
    const { providerMessageId, status } = req.body;
    if (!providerMessageId || !status) {
      return res.status(400).json({ error: 'providerMessageId and status are required' });
    }
    const result = await processWebhookEvents({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'dev_account',
          changes: [
            {
              value: {
                messaging_product: 'whatsapp',
                metadata: { display_phone_number: '1234567890', phone_number_id: 'dev_phone' },
                statuses: [
                  {
                    id: providerMessageId,
                    status: status.toLowerCase(),
                    timestamp: `${Math.floor(Date.now() / 1000)}`,
                    recipient_id: '919999999999',
                  },
                ],
              },
              field: 'messages',
            },
          ],
        },
      ],
    });
    res.json({ success: true, result });
  });
}

// Unmatched /api/* JSON 404 Handler & Global Express Error Handler
app.use('/api', apiNotFoundHandler);
app.use(errorHandler);

// Vite / Production Static File Server
async function startServer() {
  await initQueue();
  await registerNotificationWorkers();
  await registerFileWorkers();
  await registerEscalationWorkers();
  await registerBroadcastWorkers();

  if (!config.isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve('dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve('dist/index.html'));
    });
  }

  const PORT = config.PORT;
  const server = app.listen(PORT, '0.0.0.0', () => {
    logger.info(`Samadhan Setu Grievance Engine listening on port ${PORT}`);
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`Received ${signal}, shutting down gracefully...`);

    const forceTimer = setTimeout(() => {
      logger.error('Graceful shutdown timed out; forcing exit');
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    closeSseClients();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeQueue().catch((err) => logger.warn('Error closing queue', { err }));
    await prisma.$disconnect().catch((err) => logger.warn('Error disconnecting Prisma', { err }));
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

startServer().catch((err) => {
  logger.error('Failed to start server', { err });
  process.exit(1);
});
