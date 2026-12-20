import { withTx } from '../../lib/prisma';
import { Errors } from '../../lib/errors';
import { broadcastSse } from '../../lib/sse';
import { audit } from '../audit/audit.service';
import { createNotification, dispatch } from '../notifications/notifications.service';
import { resolveSlaHours } from '../escalation/sla';
import { deleteStoredFiles, enqueueScans, recordAttachments, storeFiles, type ValidatedFile } from '../files/files.service';
import { revokeAccessToken } from '../tracking/accessTokens';

export async function processCitizenVerification(input: {
  ticketAccessTokenId: string;
  ticketId: string;
  outcome: 'RESOLVED' | 'NOT_RESOLVED';
  comment?: string;
  reviewDescription?: string;
  evidence?: ValidatedFile[];
  rating?: number;
  ip?: string;
}) {
  const storedReviewFiles = input.evidence?.length ? await storeFiles(input.evidence) : [];

  let ticket: Awaited<ReturnType<typeof withTx<{ ticket: any; notifId: string; attachmentIds: string[] }>>>['ticket'];
  let notifId: string;
  let attachmentIds: string[] = [];

  try {
    const res = await withTx(async (tx) => {
      const t = await tx.ticket.findUniqueOrThrow({
        where: { id: input.ticketId },
        include: { department: true },
      });

      if (t.status !== 'AWAITING_CITIZEN_VERIFICATION') {
        throw Errors.badRequest('This complaint is not currently awaiting citizen verification.');
      }

      const disputeText = (input.reviewDescription || input.comment || '').trim();

      await tx.citizenVerification.create({
        data: {
          ticketId: t.id,
          outcome: input.outcome,
          comment: disputeText || undefined,
        },
      });

      if (input.outcome === 'RESOLVED') {
        // Advance to RESOLVED
        const updated = await tx.ticket.update({
          where: { id: t.id, version: t.version },
          data: {
            status: 'RESOLVED',
            resolvedAt: new Date(),
            version: { increment: 1 },
          },
        });

        if (input.rating && input.rating >= 1 && input.rating <= 5) {
          await tx.feedback.create({
            data: {
              ticketId: t.id,
              rating: input.rating,
              comment: input.comment,
            },
          });
          await audit({ actor: { type: 'CITIZEN' }, action: 'FEEDBACK_SUBMITTED', ticketId: t.id, metadata: { rating: input.rating } }, tx);
        }

        await tx.ticketStatusHistory.create({
          data: {
            ticketId: t.id,
            fromStatus: 'AWAITING_CITIZEN_VERIFICATION',
            toStatus: 'RESOLVED',
            actorType: 'CITIZEN',
            publicNote: 'Citizen verified work as resolved.',
          },
        });

        const nId = await createNotification(tx, t.id, 'STATUS_UPDATED', `res_${t.version}`);

        await audit({ actor: { type: 'CITIZEN' }, action: 'CITIZEN_VERIFIED', ticketId: t.id, metadata: { outcome: 'RESOLVED' }, ip: input.ip }, tx);
        await revokeAccessToken(input.ticketAccessTokenId, tx);

        return { ticket: updated, notifId: nId, attachmentIds: [] as string[] };
      } else {
        // Citizen clicked NOT RESOLVED -> Reopen complaint & trigger escalation event
        const ids = storedReviewFiles.length
          ? await recordAttachments(tx, t.id, storedReviewFiles, 'REVIEW_EVIDENCE', { type: 'CITIZEN' })
          : [];

        const nextLevelOrder = Math.min(t.currentLevelOrder + 1, 4);
        let nextOfficer = await tx.authorityUser.findFirst({
          where: {
            departmentId: t.departmentId,
            role: { level: { levelOrder: nextLevelOrder } },
            status: 'ACTIVE',
          },
        });

        if (!nextOfficer) {
          nextOfficer = await tx.authorityUser.findFirst({
            where: { role: { code: 'SUPER_ADMIN' }, status: 'ACTIVE' },
          });
        }

        const nextSlaHours = await resolveSlaHours(tx, t.departmentId, t.priority, nextLevelOrder);
        const newDeadline = new Date(Date.now() + nextSlaHours * 3600_000);

        const updated = await tx.ticket.update({
          where: { id: t.id, version: t.version },
          data: {
            status: 'REOPENED',
            reopenCount: { increment: 1 },
            escalationLevel: { increment: 1 },
            currentLevelOrder: nextOfficer ? nextLevelOrder : t.currentLevelOrder,
            assignedOfficerId: nextOfficer ? nextOfficer.id : t.assignedOfficerId,
            slaDeadline: newDeadline,
            slaWarningSent: false,
            version: { increment: 1 },
          },
        });

        await tx.ticketStatusHistory.create({
          data: {
            ticketId: t.id,
            fromStatus: 'AWAITING_CITIZEN_VERIFICATION',
            toStatus: 'REOPENED',
            actorType: 'CITIZEN',
            publicNote: disputeText
              ? `Citizen disputed resolution: "${disputeText.slice(0, 150)}"`
              : 'Citizen disputed work completion and reopened complaint.',
          },
        });

        // Create Escalation event idempotently
        const escIdempotency = `reopen:${t.id}:${t.reopenCount + 1}`;
        await tx.escalation.create({
          data: {
            ticketId: t.id,
            sequence: t.reopenCount + 1,
            reason: 'CITIZEN_REOPENED',
            fromLevelOrder: t.currentLevelOrder,
            toLevelOrder: updated.currentLevelOrder,
            fromAuthorityId: t.assignedOfficerId,
            toAuthorityId: updated.assignedOfficerId,
            note: disputeText || 'Citizen disputed work completion.',
            idempotencyKey: escIdempotency,
          },
        });

        const nId = await createNotification(tx, t.id, 'COMPLAINT_REOPENED', `reopen_${t.version}`);

        await audit({ actor: { type: 'CITIZEN' }, action: 'COMPLAINT_REOPENED', ticketId: t.id, metadata: { outcome: 'NOT_RESOLVED' }, ip: input.ip }, tx);
        await revokeAccessToken(input.ticketAccessTokenId, tx);

        return { ticket: updated, notifId: nId, attachmentIds: ids };
      }
    });

    ticket = res.ticket;
    notifId = res.notifId;
    attachmentIds = res.attachmentIds;
  } catch (err) {
    await deleteStoredFiles(storedReviewFiles);
    throw err;
  }

  if (attachmentIds.length) enqueueScans(attachmentIds);
  dispatch([notifId]);
  broadcastSse({
    type: input.outcome === 'RESOLVED' ? 'TICKET_VERIFIED' : 'TICKET_REOPENED',
    message:
      input.outcome === 'RESOLVED'
        ? `Citizen verified & closed ${ticket.publicReference}`
        : `Citizen disputed & reopened ${ticket.publicReference} (Escalated to L${ticket.currentLevelOrder})`,
    payload: {
      ticketId: ticket.id,
      publicReference: ticket.publicReference,
      status: ticket.status,
      escalationLevel: ticket.escalationLevel,
    },
  });
  return ticket;
}
