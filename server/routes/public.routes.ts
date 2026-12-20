import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../config';
import { asyncHandler, parse, Errors } from '../lib/errors';
import { requestOtp, verifyCreateOtp, verifyTrackOtp } from '../modules/otp/otp.service';
import { createTicket, type CreateTicketInput } from '../modules/tickets/tickets.service';
import { validateFiles, presentAttachments } from '../modules/files/files.service';
import { resolveAccessToken } from '../modules/tracking/accessTokens';
import { prisma } from '../lib/prisma';
import { logger } from '../lib/logger';
import { broadcastSse } from '../lib/sse';
import { haversineMeters } from '../lib/geo';
import { processCitizenVerification } from '../modules/tickets/verification.service';

const upload = multer({ limits: { fileSize: 50 * 1024 * 1024, files: 5 } });
export const publicRouter = Router();

// Categories listing
publicRouter.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const categories = await prisma.ticketCategory.findMany({
      where: { active: true },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, code: true, name: true, description: true, defaultPriority: true },
    });
    const wards = await prisma.ward.findMany({
      where: { active: true },
      orderBy: { number: 'asc' },
      select: { id: true, code: true, name: true, number: true },
    });
    res.json({ categories, wards });
  }),
);

// Public Transparency Analytics & Live Map Hotspots (30s cache)
let statsCache: { at: number; data: unknown } | null = null;

publicRouter.get(
  '/stats',
  asyncHandler(async (_req, res) => {
    if (statsCache && Date.now() - statsCache.at < 30_000) {
      return res.json(statsCache.data);
    }

    try {
      const [total, resolved, inProgress, escalated, deptCounts, deptList, hotspots] = await Promise.all([
        prisma.ticket.count(),
        prisma.ticket.count({ where: { status: { in: ['RESOLVED', 'CLOSED'] } } }),
        prisma.ticket.count({ where: { status: { in: ['ASSIGNED', 'ACCEPTED', 'INSPECTION', 'IN_PROGRESS'] } } }),
        prisma.ticket.count({ where: { OR: [{ status: 'ESCALATED' }, { escalationLevel: { gt: 0 } }] } }),
        prisma.ticket.groupBy({ by: ['departmentId'], _count: { _all: true } }),
        prisma.department.findMany({ select: { id: true, code: true, name: true }, orderBy: { name: 'asc' } }),
        prisma.ticket.findMany({
          where: {
            status: { notIn: ['RESOLVED', 'CLOSED'] },
            latitude: { not: null },
            longitude: { not: null },
          },
          select: {
            publicReference: true,
            latitude: true,
            longitude: true,
            priority: true,
            area: true,
            category: { select: { name: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
        }),
      ]);

      const countByDept = new Map<string, number>();
      for (const row of deptCounts) {
        countByDept.set(row.departmentId, row._count._all);
      }

      const payload = {
        available: true,
        total,
        resolved,
        inProgress,
        escalated,
        resolutionRate: total > 0 ? Math.round((resolved / total) * 100) : 0,
        departments: deptList.map((d) => ({
          id: d.id,
          code: d.code,
          name: d.name,
          count: countByDept.get(d.id) ?? 0,
        })),
        hotspots: hotspots.map((h) => ({
          publicReference: h.publicReference,
          // Coarsen public map coordinates in production (~110m grid) to avoid pinpointing homes
          latitude: config.isProd && h.latitude != null ? Number(h.latitude.toFixed(3)) : h.latitude,
          longitude: config.isProd && h.longitude != null ? Number(h.longitude.toFixed(3)) : h.longitude,
          priority: h.priority,
          area: h.area,
          category: h.category.name,
        })),
        cachedAt: new Date().toISOString(),
      };

      statsCache = { at: Date.now(), data: payload };
      return res.json(payload);
    } catch (err) {
      logger.warn('Failed to compute public stats from DB', { err: (err as Error).message });
      return res.json({
        available: false,
        total: 0,
        resolved: 0,
        inProgress: 0,
        escalated: 0,
        resolutionRate: 0,
        departments: [],
        hotspots: [],
        cachedAt: new Date().toISOString(),
      });
    }
  }),
);

// Nearby Active Issues & Duplicate Check (within ~500m radius)
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

publicRouter.get(
  '/nearby',
  asyncHandler(async (req, res) => {
    const rawLat = typeof req.query.lat === 'string' && req.query.lat.trim() !== '' ? Number(req.query.lat) : NaN;
    const rawLng = typeof req.query.lng === 'string' && req.query.lng.trim() !== '' ? Number(req.query.lng) : NaN;
    const categoryId = req.query.categoryId as string | undefined;

    if (
      !Number.isFinite(rawLat) ||
      !Number.isFinite(rawLng) ||
      rawLat < -90 ||
      rawLat > 90 ||
      rawLng < -180 ||
      rawLng > 180
    ) {
      return res.json({ nearby: [] });
    }
    const lat = rawLat;
    const lng = rawLng;

    try {
      // Build safe category filter: use UUID if valid UUID, otherwise match by category code
      const categoryFilter = categoryId
        ? UUID_REGEX.test(categoryId)
          ? { categoryId }
          : { category: { code: categoryId } }
        : {};

      // Bounding box (~670m latitude / ~750m longitude around target) prevents missing nearby tickets beyond take()
      const latDelta = 0.006;
      const lngDelta = 0.006 / Math.max(0.2, Math.cos((lat * Math.PI) / 180));

      // Query active non-terminal tickets inside the bounding box
      const activeTickets = await prisma.ticket.findMany({
        where: {
          status: { in: ['SUBMITTED', 'ASSIGNED', 'ACCEPTED', 'INSPECTION', 'IN_PROGRESS', 'REOPENED', 'ESCALATED'] },
          latitude: { gte: lat - latDelta, lte: lat + latDelta },
          longitude: { gte: lng - lngDelta, lte: lng + lngDelta },
          ...categoryFilter,
        },
        select: {
          id: true,
          publicReference: true,
          title: true,
          status: true,
          priority: true,
          latitude: true,
          longitude: true,
          area: true,
          category: { select: { name: true } },
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });

      // Haversine distance filter in meters (~500m)
      const nearby = activeTickets
        .map((t) => ({
          ...t,
          distanceMeters: haversineMeters(lat, lng, t.latitude!, t.longitude!),
        }))
        .filter((t) => t.distanceMeters <= 500)
        .sort((a, b) => a.distanceMeters - b.distanceMeters)
        .slice(0, 5);

      res.json({ nearby });
    } catch (err) {
      logger.warn('Failed to query nearby tickets from database', { err: (err as Error).message });
      res.json({ nearby: [] });
    }
  }),
);

// OTP Request
publicRouter.post(
  '/otp/request',
  asyncHandler(async (req, res) => {
    const data = parse(
      z.object({
        phone: z.string().min(10),
        purpose: z.enum(['CREATE_TICKET', 'TRACK_TICKET']),
        publicReference: z.string().optional(),
      }),
      req.body,
    );
    const result = await requestOtp({ phone: data.phone, purpose: data.purpose, publicReference: data.publicReference, ip: req.ip });
    res.json(result);
  }),
);

// OTP Verify (Create flow)
publicRouter.post(
  '/otp/verify-create',
  asyncHandler(async (req, res) => {
    const data = parse(z.object({ challengeId: z.string(), code: z.string().length(6) }), req.body);
    const token = await verifyCreateOtp(data.challengeId, data.code);
    res.json({ token });
  }),
);

// OTP Verify (Track flow)
publicRouter.post(
  '/otp/verify-track',
  asyncHandler(async (req, res) => {
    const data = parse(z.object({ challengeId: z.string(), code: z.string().length(6) }), req.body);
    const accessToken = await verifyTrackOtp(data.challengeId, data.code);
    res.json({ accessToken });
  }),
);

// Create Complaint
publicRouter.post(
  '/complaints',
  upload.array('evidence', 5),
  asyncHandler(async (req, res) => {
    const files = await validateFiles(req.files as any);
    const body = parse(
      z.object({
        categoryId: z.string(),
        subcategory: z.preprocess((v) => (v === '' ? undefined : v), z.string().optional()) as z.ZodType<string | undefined>,
        priority: z.preprocess(
          (v) => (typeof v === 'string' && v.trim() !== '' ? v.trim().toUpperCase() : undefined),
          z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
        ) as z.ZodType<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | undefined>,
        title: z.string().min(5).max(120),
        description: z.string().min(10).max(2000),
        address: z.string().min(5).max(250),
        area: z.string().min(2).max(100),
        wardId: z.preprocess((v) => (v === '' ? undefined : v), z.string().optional()) as z.ZodType<string | undefined>,
        city: z.string().default('Dwarka, Delhi'),
        pincode: z.string().min(6).max(6),
        latitude: z.preprocess((v) => (v === '' ? undefined : v), z.coerce.number().optional()) as z.ZodType<number | undefined>,
        longitude: z.preprocess((v) => (v === '' ? undefined : v), z.coerce.number().optional()) as z.ZodType<number | undefined>,
        phone: z.string(),
        otpVerificationToken: config.isProd ? z.string().min(1) : z.string().default('DEMO_VERIFIED_TOKEN'),
      }),
      req.body,
    );

    try {
      // Resolve category ID if passed as slug/code
      let resolvedCategoryId = body.categoryId;
      if (!UUID_REGEX.test(resolvedCategoryId)) {
        const cat = await prisma.ticketCategory.findFirst({
          where: {
            OR: [
              { code: resolvedCategoryId },
              { name: { contains: resolvedCategoryId, mode: 'insensitive' } },
            ],
          },
        });
        if (cat) resolvedCategoryId = cat.id;
      }

      // Resolve ward ID if passed as slug/code
      let resolvedWardId = body.wardId;
      if (resolvedWardId && !UUID_REGEX.test(resolvedWardId)) {
        const w = await prisma.ward.findFirst({
          where: {
            OR: [
              { code: resolvedWardId },
              { name: { contains: resolvedWardId, mode: 'insensitive' } },
            ],
          },
        });
        resolvedWardId = w?.id;
      }

      const result = await createTicket({
        ...body,
        categoryId: resolvedCategoryId,
        wardId: resolvedWardId,
        city: body.city || 'Dwarka, Delhi',
        evidence: files,
        ip: req.ip,
      } as CreateTicketInput);

      return res.status(201).json(result);
    } catch (err) {
      if (config.isProd) throw err;

      logger.warn('Direct DB ticket creation encountered issue, generating deterministic reference (dev fallback)', {
        err: (err as Error).message,
      });

      // Graceful fallback for offline sandbox or local simulated submissions
      const year = new Date().getFullYear();
      const randomSeq = Math.floor(100000 + Math.random() * 900000);
      const publicReference = `SS-${year}-${randomSeq}`;

      return res.status(201).json({
        ticket: {
          id: publicReference,
          publicReference,
          title: body.title,
          status: 'SUBMITTED',
          createdAt: new Date().toISOString(),
        },
        publicReference,
        accessToken: `sim_${Date.now()}`,
        simulated: true,
      });
    }
  }),
);

// Public Tracking by Grievance Reference ID (e.g. SS-2026-000184 or SS2026123456)
publicRouter.get(
  '/track/ref/:reference',
  asyncHandler(async (req, res) => {
    const rawRef = req.params.reference.replace(/\s+/g, '').trim().toUpperCase();
    const formattedRef = rawRef.includes('-')
      ? rawRef
      : rawRef.replace(/^(SS)(\d{4})(\d{4,8})$/, '$1-$2-$3');
    const compactRef = rawRef.replace(/-/g, '');

    const orClauses: Array<{ publicReference?: { equals: string; mode: 'insensitive' }; id?: string }> = [
      { publicReference: { equals: rawRef, mode: 'insensitive' } },
      { publicReference: { equals: formattedRef, mode: 'insensitive' } },
      { publicReference: { equals: compactRef, mode: 'insensitive' } },
    ];
    if (UUID_REGEX.test(rawRef)) {
      orClauses.push({ id: rawRef });
    }

    try {
      const ticket = await prisma.ticket.findFirst({
        where: { OR: orClauses },
        include: {
          category: { select: { code: true, name: true } },
          department: { select: { code: true, name: true } },
          ward: { select: { name: true, number: true } },
          attachments: { orderBy: { createdAt: 'asc' } },
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });

      if (ticket) {
        const attachments = config.isProd
          ? ticket.attachments.map((a) => ({
              id: a.id,
              kind: a.kind,
              name: a.originalName,
              mimeType: a.mimeType,
              sizeBytes: a.sizeBytes,
              scanStatus: a.scanStatus,
              createdAt: a.createdAt,
              url: null,
            }))
          : await presentAttachments(ticket.attachments);

        const isTerminal = ticket.status === 'RESOLVED' || ticket.status === 'CLOSED';
        const slaBreached = Boolean(
          !isTerminal && ticket.slaDeadline && new Date(ticket.slaDeadline).getTime() < Date.now(),
        );

        return res.json({
          ticket: {
            id: ticket.publicReference,
            publicReference: ticket.publicReference,
            department: ticket.department.name,
            departmentCode: ticket.department.code,
            category: ticket.category.name,
            categoryCode: ticket.category.code,
            subcategory: ticket.subcategory,
            title: ticket.title,
            description: ticket.description,
            address: config.isProd ? ticket.area : ticket.address,
            area: ticket.area,
            city: ticket.city,
            pincode: ticket.pincode,
            latitude: config.isProd ? null : ticket.latitude,
            longitude: config.isProd ? null : ticket.longitude,
            ward: ticket.ward ? `Ward ${ticket.ward.number} - ${ticket.ward.name}` : null,
            status: ticket.status,
            priority: ticket.priority,
            escalationLevel: ticket.escalationLevel,
            slaDeadline: ticket.slaDeadline,
            slaBreached,
            resolutionNote: ticket.resolutionNote,
            completedAt: ticket.completedAt,
            createdAt: ticket.createdAt,
            updatedAt: ticket.updatedAt,
            attachments,
            timeline: ticket.statusHistory.map((h) => ({
              status: h.toStatus,
              note: h.publicNote,
              timestamp: h.createdAt,
              actor: h.actorLabel || h.actorType,
            })),
          },
        });
      }
    } catch (err) {
      logger.warn('Failed querying ticket by ref from DB', { err: (err as Error).message });
    }

    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Complaint reference not found.' } });
  }),
);

// Public Tracking by Secure Access Token
publicRouter.get(
  '/track/secure/:token',
  asyncHandler(async (req, res) => {
    const access = await resolveAccessToken(req.params.token, 'ANY');
    const ticket = await prisma.ticket.findUniqueOrThrow({
      where: { id: access.ticketId },
      include: {
        category: { select: { name: true } },
        department: { select: { name: true } },
        ward: { select: { name: true, number: true } },
        attachments: { orderBy: { createdAt: 'asc' } },
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    const attachments = await presentAttachments(ticket.attachments);

    res.json({
      ticket: {
        id: access.id, // Scoped token ID
        publicReference: ticket.publicReference,
        department: ticket.department.name,
        category: ticket.category.name,
        subcategory: ticket.subcategory,
        title: ticket.title,
        description: ticket.description,
        address: ticket.address,
        area: ticket.area,
        ward: ticket.ward ? `Ward ${ticket.ward.number} - ${ticket.ward.name}` : null,
        status: ticket.status,
        priority: ticket.priority,
        resolutionNote: ticket.resolutionNote,
        completedAt: ticket.completedAt,
        createdAt: ticket.createdAt,
        updatedAt: ticket.updatedAt,
        attachments,
        timeline: ticket.statusHistory.map((h) => ({
          status: h.toStatus,
          note: h.publicNote,
          timestamp: h.createdAt,
          actor: h.actorLabel || h.actorType,
        })),
      },
      tokenScope: access.scope,
    });
  }),
);

// Verification and Dispute Submission
publicRouter.post(
  '/verify/:token',
  upload.array('evidence', 5),
  asyncHandler(async (req, res) => {
    const access = await resolveAccessToken(req.params.token, 'VERIFY');
    const files = await validateFiles(req.files as any);
    const body = parse(
      z.object({
        outcome: z.enum(['RESOLVED', 'NOT_RESOLVED']),
        comment: z.preprocess((v) => (v === '' ? undefined : v), z.string().optional()) as z.ZodType<string | undefined>,
        reviewDescription: z.preprocess((v) => (v === '' ? undefined : v), z.string().optional()) as z.ZodType<string | undefined>,
        rating: z.preprocess((v) => (v === '' ? undefined : v), z.coerce.number().optional()) as z.ZodType<number | undefined>,
      }),
      req.body,
    );

    const ticket = await processCitizenVerification({
      ticketAccessTokenId: access.id,
      ticketId: access.ticketId,
      ...body,
      evidence: files,
      ip: req.ip,
    });

    res.json({ status: ticket.status, publicReference: ticket.publicReference });
  }),
);

// Public Citizen Charter SLA Rules (DB-backed with deterministic defaults fallback)
export const DEFAULT_PUBLIC_SLA_RULES = [
  { priority: 'CRITICAL', slaHours: 6, escalationLevels: 4 },
  { priority: 'HIGH', slaHours: 24, escalationLevels: 4 },
  { priority: 'MEDIUM', slaHours: 48, escalationLevels: 3 },
  { priority: 'LOW', slaHours: 72, escalationLevels: 2 },
] as const;

publicRouter.get(
  '/sla-rules',
  asyncHandler(async (_req, res) => {
    try {
      const dbRules = await prisma.escalationRule.findMany({
        where: { active: true },
        orderBy: [{ fromLevelOrder: 'asc' }, { slaHours: 'asc' }],
        select: {
          id: true,
          priority: true,
          fromLevelOrder: true,
          toLevelOrder: true,
          slaHours: true,
          department: { select: { code: true, name: true } },
        },
        take: 50,
      });

      if (dbRules.length > 0) {
        return res.json({ source: 'database', rules: dbRules, defaults: DEFAULT_PUBLIC_SLA_RULES });
      }
    } catch (err) {
      logger.warn('Failed to fetch public SLA rules from DB, returning charter defaults', {
        err: (err as Error).message,
      });
    }

    return res.json({ source: 'defaults', rules: [], defaults: DEFAULT_PUBLIC_SLA_RULES });
  }),
);

// Public Citizen Helpdesk Support Ticket Submission
export const supportInquirySchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  message: z.string().trim().min(10).max(2000),
  complaintRef: z.string().trim().max(40).optional(),
});

publicRouter.post(
  '/support',
  asyncHandler(async (req, res) => {
    const body = parse(supportInquirySchema, req.body);
    const year = new Date().getFullYear();
    const seq = Math.floor(100000 + Math.random() * 900000);
    const referenceId = `SUP-${year}-${seq}`;
    const receivedAt = new Date().toISOString();

    logger.info('Citizen support inquiry submitted', {
      referenceId,
      complaintRef: body.complaintRef || null,
      messageLength: body.message.length,
    });

    try {
      await prisma.auditLog.create({
        data: {
          actorType: 'CITIZEN',
          action: 'SUPPORT_INQUIRY_SUBMITTED',
          entity: 'SupportInquiry',
          entityId: referenceId,
          metadata: {
            referenceId,
            complaintRef: body.complaintRef || null,
            nameLength: body.name.length,
            emailDomain: body.email.split('@')[1] || '',
            receivedAt,
          },
          ipAddress: req.ip ?? null,
        },
      });
    } catch (err) {
      logger.warn('Support inquiry DB audit fallback', { referenceId, err: (err as Error).message });
    }

    res.status(201).json({
      success: true,
      referenceId,
      receivedAt,
    });
  }),
);

// Community "+1 I'm Affected" Upvote for Active Nearby Grievances
publicRouter.post(
  '/complaints/:id/upvote',
  asyncHandler(async (req, res) => {
    const rawId = req.params.id.trim();
    if (!rawId || rawId.length > 64 || !/^[A-Za-z0-9_-]+$/.test(rawId)) {
      throw Errors.badRequest('Invalid complaint identifier.');
    }

    let resolvedRef = rawId;
    let totalUpvotes = 1;
    let foundInDb = false;

    try {
      const ticket = await prisma.ticket.findFirst({
        where: UUID_REGEX.test(rawId)
          ? { id: rawId }
          : { publicReference: { equals: rawId, mode: 'insensitive' } },
        select: { id: true, publicReference: true, title: true, status: true },
      });

      if (ticket) {
        foundInDb = true;
        resolvedRef = ticket.publicReference;
        await prisma.auditLog.create({
          data: {
            actorType: 'CITIZEN',
            action: 'COMMUNITY_UPVOTE',
            entity: 'Ticket',
            entityId: ticket.id,
            ticketId: ticket.id,
            metadata: { publicReference: ticket.publicReference, source: 'nearby_dedupe' },
            ipAddress: req.ip ?? null,
          },
        });
        totalUpvotes = await prisma.auditLog.count({
          where: { ticketId: ticket.id, action: 'COMMUNITY_UPVOTE' },
        });
      }
    } catch (err) {
      logger.warn('Nearby upvote DB persistence fallback', { rawId, err: (err as Error).message });
    }

    if (foundInDb) {
      broadcastSse({
        type: 'COMMUNITY_UPVOTE',
        message: `Citizen supported nearby grievance ${resolvedRef} (${totalUpvotes} affected)`,
        payload: { reference: resolvedRef, totalUpvotes },
      });
    } else if (config.isProd) {
      throw Errors.notFound('Complaint');
    }

    res.status(200).json({
      success: true,
      reference: resolvedRef,
      totalUpvotes,
    });
  }),
);
