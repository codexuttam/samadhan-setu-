import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { asyncHandler, parse, Errors } from '../lib/errors';
import { authenticate, csrfProtect, login, logout, completeMfa, beginTotp, confirmTotp, activateAccount } from '../modules/authority/auth.service';
import { requirePermission, ticketScopeWhere, canWorkOn, inScope, PERMISSIONS } from '../modules/authority/rbac';
import { prisma } from '../lib/prisma';
import { manualTransitions } from '../modules/tickets/stateMachine';
import { transitionTicket } from '../modules/tickets/tickets.service';
import { manualEscalateTicket } from '../modules/escalation/escalation.service';
import { validateFiles, presentAttachments } from '../modules/files/files.service';
import { previewBroadcastRecipients, createWardBroadcast } from '../modules/broadcast/broadcast.service';
import { maskPhone } from '../lib/logger';

const upload = multer({ limits: { fileSize: 50 * 1024 * 1024, files: 5 } });
export const authorityRouter = Router();

const ticketIdParamSchema = z.object({ id: z.string().uuid('Invalid ticket UUID') });

const optionalUuidQuery = z.preprocess((v) => (v === '' || v === undefined ? undefined : v), z.string().uuid().optional()) as z.ZodType<string | undefined>;

export const broadcastPreviewQuerySchema = z.object({
  wardId: optionalUuidQuery,
  zoneId: optionalUuidQuery,
  departmentId: optionalUuidQuery,
  categoryId: optionalUuidQuery,
  includeResolved: z.preprocess((v) => v === 'true' || v === true, z.boolean().default(false)) as z.ZodType<boolean>,
});

// Auth routes (unauthenticated)
authorityRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = parse(z.object({ email: z.string().email(), password: z.string() }), req.body);
    const result = await login(email, password, req, res);
    res.json(result);
  }),
);

authorityRouter.post(
  '/mfa/complete',
  asyncHandler(async (req, res) => {
    const { mfaToken, code } = parse(z.object({ mfaToken: z.string(), code: z.string().length(6) }), req.body);
    const result = await completeMfa(mfaToken, code, req, res);
    res.json(result);
  }),
);

authorityRouter.post(
  '/activate',
  asyncHandler(async (req, res) => {
    const { token, password } = parse(
      z.object({
        token: z.string().min(16),
        password: z.string().min(12),
      }),
      req.body,
    );
    await activateAccount(token, password, req.ip);
    res.json({ success: true });
  }),
);

// Protected routes middleware
authorityRouter.use(authenticate, csrfProtect);

authorityRouter.post(
  '/mfa/setup',
  asyncHandler(async (req, res) => {
    const result = await beginTotp(req.authUser!);
    res.json(result);
  }),
);

authorityRouter.post(
  '/mfa/confirm',
  asyncHandler(async (req, res) => {
    const { code } = parse(z.object({ code: z.string().length(6) }), req.body);
    await confirmTotp(req.authUser!, code);
    res.json({ success: true, totpEnabled: true });
  }),
);

authorityRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    await logout(req, res);
    res.json({ success: true });
  }),
);

authorityRouter.get('/me', (req, res) => {
  const u = req.authUser!;
  res.json({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.roleCode,
    roleName: u.roleName,
    scope: u.scope,
    levelOrder: u.levelOrder,
    permissions: Array.from(u.permissions),
    departmentId: u.departmentId,
    zoneId: u.zoneId,
    wardId: u.wardId,
    totpEnabled: u.totpEnabled,
  });
});

// Authority Dashboard Metrics
authorityRouter.get(
  '/dashboard',
  requirePermission('ticket.view'),
  asyncHandler(async (req, res) => {
    const u = req.authUser!;
    const scopeWhere = ticketScopeWhere(u);

    const [assignedToMe, pending, inProgress, slaApproaching, slaBreached, totalEscalated, resolved, closed, totalComplaints] = await Promise.all([
      prisma.ticket.count({ where: { assignedOfficerId: u.id, status: { notIn: ['RESOLVED', 'CLOSED'] } } }),
      prisma.ticket.count({ where: { ...scopeWhere, status: 'SUBMITTED' } }),
      prisma.ticket.count({ where: { ...scopeWhere, status: 'IN_PROGRESS' } }),
      prisma.ticket.count({
        where: {
          ...scopeWhere,
          status: { in: ['SUBMITTED', 'ASSIGNED', 'ACCEPTED', 'INSPECTION', 'IN_PROGRESS', 'REOPENED', 'ESCALATED'] },
          slaDeadline: { lte: new Date(Date.now() + 12 * 3600_000), gte: new Date() },
        },
      }),
      prisma.ticket.count({
        where: {
          ...scopeWhere,
          status: { in: ['SUBMITTED', 'ASSIGNED', 'ACCEPTED', 'INSPECTION', 'IN_PROGRESS', 'REOPENED'] },
          slaDeadline: { lte: new Date() },
        },
      }),
      prisma.ticket.count({
        where: {
          ...scopeWhere,
          OR: [{ status: 'ESCALATED' }, { escalationLevel: { gt: 0 } }],
        },
      }),
      prisma.ticket.count({ where: { ...scopeWhere, status: 'RESOLVED' } }),
      prisma.ticket.count({ where: { ...scopeWhere, status: 'CLOSED' } }),
      prisma.ticket.count({ where: scopeWhere }),
    ]);

    const recentEscalated = await prisma.escalation.findMany({
      where: { ticket: scopeWhere },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: {
        ticket: {
          select: {
            id: true,
            publicReference: true,
            title: true,
            priority: true,
            status: true,
            slaDeadline: true,
            department: { select: { name: true } },
            assignedOfficer: { select: { name: true } },
          },
        },
        fromAuthority: { select: { name: true } },
        toAuthority: { select: { name: true } },
      },
    });

    res.json({
      metrics: {
        totalComplaints,
        assignedToMe,
        pending,
        inProgress,
        slaApproaching,
        slaBreached,
        escalated: totalEscalated,
        resolved,
        closed,
      },
      recentEscalated,
    });
  }),
);

// Complaints List with filtering
authorityRouter.get(
  '/complaints',
  requirePermission('ticket.view'),
  asyncHandler(async (req, res) => {
    const u = req.authUser!;
    const {
      status,
      priority,
      search,
      page,
      limit,
    } = parse(
      z.object({
        status: z
          .enum([
            'SUBMITTED',
            'ASSIGNED',
            'ACCEPTED',
            'INSPECTION',
            'IN_PROGRESS',
            'WORK_COMPLETED',
            'AWAITING_CITIZEN_VERIFICATION',
            'RESOLVED',
            'REOPENED',
            'ESCALATED',
            'CLOSED',
          ])
          .optional(),
        priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
        search: z.string().max(120).optional(),
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(50).default(20),
      }),
      req.query,
    );
    const pageNum = page ?? 1;
    const limitNum = limit ?? 20;

    const where: any = {
      ...ticketScopeWhere(u),
      ...(status ? { status } : {}),
      ...(priority ? { priority } : {}),
      ...(search?.trim()
        ? {
            OR: [
              { publicReference: { contains: search.trim(), mode: 'insensitive' } },
              { title: { contains: search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, tickets] = await Promise.all([
      prisma.ticket.count({ where }),
      prisma.ticket.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
        include: {
          category: { select: { name: true } },
          assignedOfficer: { select: { name: true } },
          ward: { select: { name: true, number: true } },
        },
      }),
    ]);

    res.json({
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      tickets: tickets.map((t) => ({
        id: t.id,
        publicReference: t.publicReference,
        category: t.category.name,
        title: t.title,
        status: t.status,
        priority: t.priority,
        assignedOfficer: t.assignedOfficer?.name || 'Unassigned',
        ward: t.ward ? `Ward ${t.ward.number}` : 'City-wide',
        slaDeadline: t.slaDeadline,
        createdAt: t.createdAt,
      })),
    });
  }),
);

// Single Complaint View (Masked Citizen Info)
authorityRouter.get(
  '/complaints/:id',
  requirePermission('ticket.view'),
  asyncHandler(async (req, res) => {
    const { id } = parse(ticketIdParamSchema, req.params);
    const u = req.authUser!;
    const ticket = await prisma.ticket.findUnique({
      where: { id },
      include: {
        category: true,
        department: true,
        ward: true,
        zone: true,
        contact: true,
        assignedOfficer: { select: { id: true, name: true, email: true } },
        attachments: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        internalNotes: { include: { author: { select: { name: true } } }, orderBy: { createdAt: 'desc' } },
        escalations: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!ticket) throw Errors.notFound('Ticket');

    if (!inScope(u, ticket)) throw Errors.forbidden('Outside scope');

    const attachments = await presentAttachments(ticket.attachments);
    const availableTransitions = manualTransitions(ticket.status).map((t) => t.to);

    res.json({
      ticket: {
        id: ticket.id,
        publicReference: ticket.publicReference,
        category: ticket.category.name,
        title: ticket.title,
        description: ticket.description,
        address: ticket.address,
        area: ticket.area,
        city: ticket.city,
        pincode: ticket.pincode,
        latitude: ticket.latitude,
        longitude: ticket.longitude,
        ward: ticket.ward ? `Ward ${ticket.ward.number} - ${ticket.ward.name}` : null,
        status: ticket.status,
        priority: ticket.priority,
        slaDeadline: ticket.slaDeadline,
        assignedOfficer: ticket.assignedOfficer,
        maskedPhone: maskPhone(ticket.contact?.phoneLast4 ? `+91000000${ticket.contact.phoneLast4}` : null),
        createdAt: ticket.createdAt,
        updatedAt: ticket.updatedAt,
        attachments,
        timeline: ticket.statusHistory.map((h) => ({
          status: h.toStatus,
          note: h.publicNote,
          timestamp: h.createdAt,
          actor: h.actorLabel || h.actorType,
        })),
        internalNotes: ticket.internalNotes.map((n) => ({ id: n.id, author: n.author.name, body: n.body, createdAt: n.createdAt })),
        escalations: ticket.escalations,
      },
      availableTransitions,
      canAct: canWorkOn(u, ticket),
    });
  }),
);

// Update Ticket Status / Mark Work Completed
authorityRouter.post(
  '/complaints/:id/transition',
  upload.array('evidence', 5),
  asyncHandler(async (req, res) => {
    const { id } = parse(ticketIdParamSchema, req.params);
    const files = await validateFiles(req.files as any);
    const { toStatus, publicNote, internalNote, resolutionNote, newAssigneeId, officerLat, officerLng } = parse(
      z.object({
        toStatus: z.string(),
        publicNote: z.string().optional(),
        internalNote: z.string().optional(),
        resolutionNote: z.string().optional(),
        newAssigneeId: z.string().uuid().optional(),
        officerLat: z.coerce.number().min(-90).max(90).optional(),
        officerLng: z.coerce.number().min(-180).max(180).optional(),
      }),
      req.body,
    );

    const updated = await transitionTicket({
      ticketId: id,
      toStatus: toStatus as any,
      actor: { type: 'AUTHORITY', user: req.authUser },
      publicNote,
      internalNote,
      resolutionNote,
      newAssigneeId,
      officerLat,
      officerLng,
      evidence: files,
      ip: req.ip,
    });

    res.json({ success: true, status: updated.status });
  }),
);

// Escalations List View
authorityRouter.get(
  '/escalations',
  requirePermission('ticket.view'),
  asyncHandler(async (req, res) => {
    const u = req.authUser!;
    const scopeWhere = ticketScopeWhere(u);
    const {
      departmentId,
      reason,
      level,
      priority,
      search,
      page,
      limit,
    } = parse(
      z.object({
        departmentId: z.string().uuid().optional(),
        reason: z.enum(['SLA_BREACHED', 'CITIZEN_REOPENED', 'MANUAL']).optional(),
        level: z.coerce.number().int().min(1).max(10).optional(),
        priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
        search: z.string().max(120).optional(),
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(50).default(20),
      }),
      req.query,
    );
    const pageNum = page ?? 1;
    const limitNum = limit ?? 20;

    const where: any = {
      ticket: {
        ...scopeWhere,
        ...(departmentId ? { departmentId } : {}),
        ...(priority ? { priority } : {}),
        ...(search?.trim()
          ? {
              OR: [
                { publicReference: { contains: search.trim(), mode: 'insensitive' } },
                { title: { contains: search.trim(), mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      ...(reason ? { reason } : {}),
      ...(level ? { toLevelOrder: level } : {}),
    };

    const [total, escalations] = await Promise.all([
      prisma.escalation.count({ where }),
      prisma.escalation.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
        include: {
          ticket: {
            select: {
              id: true,
              publicReference: true,
              title: true,
              status: true,
              priority: true,
              slaDeadline: true,
              createdAt: true,
              department: { select: { id: true, name: true, code: true } },
              assignedOfficer: { select: { id: true, name: true, email: true } },
            },
          },
          fromAuthority: { select: { id: true, name: true } },
          toAuthority: { select: { id: true, name: true } },
        },
      }),
    ]);

    res.json({
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      escalations: escalations.map((e) => ({
        id: e.id,
        ticketId: e.ticketId,
        publicReference: e.ticket.publicReference,
        title: e.ticket.title,
        department: e.ticket.department.name,
        currentAuthority: e.ticket.assignedOfficer?.name || 'Unassigned / System Admin',
        fromLevel: e.fromLevelOrder,
        toLevel: e.toLevelOrder,
        reason: e.reason,
        note: e.note,
        status: e.ticket.status,
        priority: e.ticket.priority,
        slaDeadline: e.ticket.slaDeadline,
        escalatedAt: e.createdAt,
      })),
    });
  }),
);

// Manual Escalation API
authorityRouter.post(
  '/complaints/:id/escalate',
  requirePermission('ticket.escalate'),
  asyncHandler(async (req, res) => {
    const { id } = parse(ticketIdParamSchema, req.params);
    const { reason, targetOfficerId } = parse(
      z.object({
        reason: z.string().min(5).max(500),
        targetOfficerId: z.string().uuid().optional(),
      }),
      req.body,
    );

    const ticket = await manualEscalateTicket({
      ticketId: id,
      actor: req.authUser!,
      reason,
      targetOfficerId,
      ip: req.ip,
    });

    res.json({ success: true, ticketId: ticket.id, status: ticket.status });
  }),
);

// Civic WhatsApp Broadcast APIs
authorityRouter.get(
  '/broadcasts/preview',
  requirePermission('ticket.update_status'),
  asyncHandler(async (req, res) => {
    const filters = parse(broadcastPreviewQuerySchema, req.query);
    const preview = await previewBroadcastRecipients(filters, req.authUser!);
    res.json(preview);
  }),
);

authorityRouter.post(
  '/broadcasts',
  requirePermission('ticket.update_status'),
  asyncHandler(async (req, res) => {
    const body = parse(
      z.object({
        title: z.string().min(5).max(100),
        message: z.string().min(10).max(500),
        wardId: z.string().uuid().optional(),
        zoneId: z.string().uuid().optional(),
        departmentId: z.string().uuid().optional(),
        categoryId: z.string().uuid().optional(),
        includeResolved: z.boolean().optional(),
      }),
      req.body,
    );

    const result = await createWardBroadcast(body, req.authUser!, req.ip);
    res.status(201).json(result);
  }),
);
