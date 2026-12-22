import assert from 'node:assert/strict';
import { pickBestSlaRule } from '../modules/escalation/sla';
import { triageComplaint, verifyResolutionEvidence, chatCivicConcierge } from '../modules/ai/ai.service';
import { inScope, ticketScopeWhere, canWorkOn, type AuthUser } from '../modules/authority/rbac';
import { findTransition, manualTransitions } from '../modules/tickets/stateMachine';
import { passwordPolicy } from '../modules/authority/auth.service';
import { isDbConnectivityError, createDbWorkerGuard } from '../lib/dbGuard';
import { haversineMeters, evaluateGeofence } from '../lib/geo';
import { errorHandler } from '../lib/errors';
import { sseHandler, broadcastSse, closeSseClients, resetSseReplayBuffer } from '../lib/sse';
import { redactString } from '../lib/logger';
import { attachRequestId, apiNotFoundHandler } from '../lib/requestId';
import { supportInquirySchema, DEFAULT_PUBLIC_SLA_RULES } from '../routes/public.routes';
import { broadcastPreviewQuerySchema } from '../routes/authority.routes';
import { buildTargetFilter } from '../modules/broadcast/broadcast.service';

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 'user-1',
    name: 'Officer A',
    email: 'officer@samadhan.gov.in',
    roleCode: 'WARD_OFFICER',
    roleName: 'Ward Officer',
    scope: 'WARD',
    levelOrder: 1,
    levelName: 'Level 1',
    permissions: new Set(['ticket.view', 'ticket.accept']),
    departmentId: 'dept-roads',
    zoneId: 'zone-1',
    wardId: 'ward-12',
    sessionId: 'sess-1',
    totpEnabled: false,
    ...overrides,
  };
}

async function runTests() {
  console.log('====================================================');
  console.log('SAMADHAN SETU — CORE HARDENING UNIT TEST SUITE');
  console.log('====================================================\n');

  // 1. SLA rule specificity precedence (even when global NULL rule appears first)
  console.log('Test 1: SLA rule specificity precedence...');
  const globalRule = { id: 'global', departmentId: null, priority: null, slaHours: 72 };
  const priorityRule = { id: 'prio', departmentId: null, priority: 'CRITICAL' as const, slaHours: 12 };
  const deptRule = { id: 'dept', departmentId: 'dept-roads', priority: null, slaHours: 48 };
  const exactRule = { id: 'exact', departmentId: 'dept-roads', priority: 'CRITICAL' as const, slaHours: 6 };
  const unrelatedRule = { id: 'other', departmentId: 'dept-water', priority: 'CRITICAL' as const, slaHours: 2 };

  assert.equal(pickBestSlaRule([globalRule, unrelatedRule, priorityRule, deptRule, exactRule], 'dept-roads', 'CRITICAL')?.id, 'exact');
  assert.equal(pickBestSlaRule([globalRule, unrelatedRule, priorityRule, deptRule], 'dept-roads', 'CRITICAL')?.id, 'dept');
  assert.equal(pickBestSlaRule([globalRule, unrelatedRule, priorityRule], 'dept-roads', 'CRITICAL')?.id, 'prio');
  assert.equal(pickBestSlaRule([globalRule, unrelatedRule], 'dept-roads', 'CRITICAL')?.id, 'global');
  assert.equal(pickBestSlaRule([unrelatedRule], 'dept-roads', 'CRITICAL'), undefined);
  console.log('✓ Test 1 Passed: Specific SLA rules always outrank global defaults.\n');

  // 2. Multilingual triage (English + Hindi)
  console.log('Test 2: Multilingual triage classification...');
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const enCritical = await triageComplaint('There is a sparking live wire near the school gate');
  assert.equal(enCritical.priority, 'CRITICAL');

  const hiManhole = await triageComplaint('सड़क के बीच में खुला मेनहोल है, दुर्घटना हो सकती है');
  assert.equal(hiManhole.priority, 'CRITICAL');

  const hiWire = await triageComplaint('बिजली का तार टूटकर लटक रहा है, करंट आ रहा है');
  assert.equal(hiWire.priority, 'CRITICAL');

  const hiWater = await triageComplaint('नल में गंदा पानी आ रहा है');
  assert.equal(hiWater.priority, 'HIGH');
  assert.equal(hiWater.suggestedCategory, 'Water Supply & Drainage');

  const hiGarbage = await triageComplaint('कॉलोनी के बाहर कूड़ा और कचरा जमा है');
  assert.equal(hiGarbage.priority, 'MEDIUM');
  assert.equal(hiGarbage.suggestedCategory, 'Garbage & Sanitation');

  if (prevKey) process.env.GEMINI_API_KEY = prevKey;
  console.log('✓ Test 2 Passed: English and Hindi hazard triage works deterministically.\n');

  // 3. Honest fallback on verifyResolutionEvidence without real image bytes
  console.log('Test 3: Resolution verification honest fallback...');
  const fallbackVerify = await verifyResolutionEvidence({ issueDescription: 'Pothole repair on Main Road' });
  assert.equal(fallbackVerify.verifiedByAi, false);
  assert.equal(fallbackVerify.isAuthentic, false);
  assert.equal(fallbackVerify.confidenceScore, 0);
  assert.ok(fallbackVerify.flags.includes('MANUAL_REVIEW_REQUIRED'));
  console.log('✓ Test 3 Passed: Missing image/API key returns explicit manual review fallback.\n');

  // 4. RBAC scope isolation & work ownership
  console.log('Test 4: RBAC scope isolation and assignee checks...');
  const wardUser = makeUser({ scope: 'WARD', wardId: 'ward-12', departmentId: 'dept-roads' });
  assert.equal(inScope(wardUser, { departmentId: 'dept-roads', zoneId: 'zone-1', wardId: 'ward-12' }), true);
  assert.equal(inScope(wardUser, { departmentId: 'dept-roads', zoneId: 'zone-1', wardId: 'ward-99' }), false);
  assert.equal(inScope(wardUser, { departmentId: 'dept-water', zoneId: 'zone-1', wardId: 'ward-12' }), false);

  const zoneUser = makeUser({ scope: 'ZONE', zoneId: 'zone-1', wardId: null, departmentId: null });
  assert.equal(inScope(zoneUser, { departmentId: 'dept-water', zoneId: 'zone-1', wardId: 'ward-99' }), true);
  assert.equal(inScope(zoneUser, { departmentId: 'dept-water', zoneId: 'zone-2', wardId: 'ward-99' }), false);

  const deptUser = makeUser({ scope: 'DEPARTMENT', departmentId: 'dept-water', zoneId: null, wardId: null });
  assert.deepEqual(ticketScopeWhere(deptUser), { departmentId: 'dept-water' });

  const districtUser = makeUser({ scope: 'DISTRICT', departmentId: null, zoneId: null, wardId: null });
  assert.deepEqual(ticketScopeWhere(districtUser), {});

  assert.equal(canWorkOn(wardUser, { assignedOfficerId: 'user-1', currentLevelOrder: 1 }), true);
  assert.equal(canWorkOn(wardUser, { assignedOfficerId: 'user-2', currentLevelOrder: 1 }), false);
  assert.equal(canWorkOn(wardUser, { assignedOfficerId: null, currentLevelOrder: 2 }), false);
  assert.equal(canWorkOn(makeUser({ levelOrder: 2 }), { assignedOfficerId: null, currentLevelOrder: 2 }), true);
  console.log('✓ Test 4 Passed: RBAC ward/zone/department/district scoping & ownership enforced.\n');

  // 5. State machine transition rules
  console.log('Test 5: Ticket state machine transition guards...');
  assert.ok(findTransition('ASSIGNED', 'ACCEPTED', 'AUTHORITY'));
  assert.equal(findTransition('CLOSED', 'IN_PROGRESS', 'AUTHORITY'), null);
  assert.equal(findTransition('SUBMITTED', 'CLOSED', 'AUTHORITY'), null);
  assert.ok(findTransition('AWAITING_CITIZEN_VERIFICATION', 'REOPENED', 'CITIZEN'));
  assert.ok(manualTransitions('ACCEPTED').some((r) => r.to === 'IN_PROGRESS'));
  assert.equal(manualTransitions('IN_PROGRESS').some((r) => r.to === 'WORK_COMPLETED'), false);
  console.log('✓ Test 5 Passed: Illegal transitions rejected and manual transitions filtered.\n');

  // 6. Password policy enforcement
  console.log('Test 6: Authority password policy...');
  assert.throws(() => passwordPolicy('short123'));
  assert.throws(() => passwordPolicy('onlyletterslongpassword'));
  assert.throws(() => passwordPolicy('12345678901234'));
  assert.doesNotThrow(() => passwordPolicy('SamadhanSetu2026'));
  console.log('✓ Test 6 Passed: Weak passwords rejected and compliant passwords accepted.\n');

  // 7. DB outage worker backoff guard
  console.log('Test 7: DB outage worker backoff guard...');
  const connErr = Object.assign(new Error("Can't reach database server at `host:6543`"), {
    name: 'PrismaClientInitializationError',
  });
  assert.equal(isDbConnectivityError(connErr), true);
  assert.equal(isDbConnectivityError(new Error('Validation error')), false);

  let fakeNow = 10_000;
  let calls = 0;
  const guard = createDbWorkerGuard('test-worker', {
    baseBackoffMs: 1000,
    maxBackoffMs: 4000,
    now: () => fakeNow,
  });

  await guard.run(async () => {
    calls += 1;
    throw connErr;
  });
  assert.equal(calls, 1);
  assert.equal(guard.getState().consecutiveFailures, 1);
  assert.equal(guard.getState().nextAttemptAt, 11_000);

  // Within backoff window: should skip without invoking fn
  fakeNow = 10_500;
  await guard.run(async () => {
    calls += 1;
  });
  assert.equal(calls, 1);

  // After backoff expires, fail again -> 2x backoff (2000ms)
  fakeNow = 11_000;
  await guard.run(async () => {
    calls += 1;
    throw connErr;
  });
  assert.equal(calls, 2);
  assert.equal(guard.getState().consecutiveFailures, 2);
  assert.equal(guard.getState().nextAttemptAt, 13_000);

  // Recover cleanly on success after backoff
  fakeNow = 13_000;
  const recovered = await guard.run(async () => {
    calls += 1;
    return 'ok';
  });
  assert.equal(recovered, 'ok');
  assert.equal(guard.getState().consecutiveFailures, 0);

  // Non-connectivity error must still propagate
  await assert.rejects(
    guard.run(async () => {
      throw new Error('Unexpected bug');
    }),
    /Unexpected bug/,
  );
  console.log('✓ Test 7 Passed: DB backoff guard skips during outages, recovers cleanly, and re-throws logic bugs.\n');

  // 8. Server-side geofence Haversine distance & audit threshold check
  console.log('Test 8: Server-side geofence evaluation...');
  assert.equal(haversineMeters(28.5912, 77.0423, 28.5912, 77.0423), 0);
  const hundredMeterShift = haversineMeters(28.5912, 77.0423, 28.5921, 77.0423);
  assert.ok(hundredMeterShift > 90 && hundredMeterShift < 120, `Expected ~100m, got ${hundredMeterShift}`);

  const inside = evaluateGeofence(28.5912, 77.0423, 28.5921, 77.0423, 250);
  assert.ok(inside && inside.withinGeofence === true && inside.maxMeters === 250);

  const outside = evaluateGeofence(28.5912, 77.0423, 28.6012, 77.0423, 250);
  assert.ok(outside && outside.withinGeofence === false && outside.distanceMeters > 1000);

  assert.equal(evaluateGeofence(null, 77.0423, 28.5912, 77.0423), null);
  assert.equal(evaluateGeofence(28.5912, 77.0423, undefined, 77.0423), null);
  console.log('✓ Test 8 Passed: Haversine geofence verification computes meter distances accurately.\n');

  // 9. Hindi & English Concierge fallback classification
  console.log('Test 9: Bilingual Civic Concierge fallback...');
  const prevConciergeKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const hiWaterChat = await chatCivicConcierge({
    message: 'हमारे वार्ड में खुला मेनहोल और गंदा पानी है',
    language: 'hi',
  });
  assert.ok(/[\u0900-\u097F]/.test(hiWaterChat.reply), 'Expected Hindi reply');
  assert.equal(hiWaterChat.prefill?.categoryId, 'water_drainage');
  assert.equal(hiWaterChat.prefill?.priority, 'critical');

  const hiRoadChat = await chatCivicConcierge({
    message: 'सड़क पर बड़ा गड्ढा है',
    language: 'hi',
  });
  assert.ok(/[\u0900-\u097F]/.test(hiRoadChat.reply), 'Expected Hindi reply for road query');
  assert.equal(hiRoadChat.prefill?.categoryId, 'roads_potholes');

  const enLightChat = await chatCivicConcierge({
    message: 'Sparking electric wire near park pole',
    language: 'en',
  });
  assert.equal(enLightChat.prefill?.categoryId, 'street_lights');
  assert.equal(enLightChat.prefill?.priority, 'critical');

  if (prevConciergeKey) process.env.GEMINI_API_KEY = prevConciergeKey;
  console.log('✓ Test 9 Passed: Bilingual Concierge fallback produces localized Hindi & English guidance.\n');

  // 10. HTTP errorHandler maps DB outages to 503 SERVICE_UNAVAILABLE without leaking internals
  console.log('Test 10: HTTP errorHandler 503 DB outage mapping...');
  let capturedStatus = 0;
  let capturedBody: any = null;
  const mockRes = {
    status(code: number) {
      capturedStatus = code;
      return this;
    },
    json(payload: unknown) {
      capturedBody = payload;
      return this;
    },
  } as any;
  const mockReq = { path: '/api/authority/dashboard' } as any;

  errorHandler(
    Object.assign(new Error("Can't reach database server at `host:6543`"), { name: 'PrismaClientInitializationError' }),
    mockReq,
    mockRes,
    () => {},
  );
  assert.equal(capturedStatus, 503);
  assert.equal(capturedBody?.error?.code, 'DATABASE_UNAVAILABLE');

  errorHandler(new Error('sensitive internal stack detail'), mockReq, mockRes, () => {});
  assert.equal(capturedStatus, 500);
  assert.equal(capturedBody?.error?.code, 'INTERNAL');
  assert.ok(!String(capturedBody?.error?.message).includes('sensitive'));
  console.log('✓ Test 10 Passed: errorHandler maps DB outages to 503 and redacts internal 500 errors.\n');

  // 11. Structured logger redaction preserves public ticket IDs while masking phones & secret URLs
  console.log('Test 11: Logger redaction preserves ticket refs & masks PII...');
  const logSample = redactString('Ticket SS-2026-004921 and SS2025012343 for +91 98765 43210 at /verify/secret-tok-123');
  assert.ok(logSample.includes('SS-2026-004921'), `Expected SS-2026-004921 preserved, got: ${logSample}`);
  assert.ok(logSample.includes('SS2025012343'), `Expected SS2025012343 preserved, got: ${logSample}`);
  assert.ok(!logSample.includes('98765'), `Expected phone masked, got: ${logSample}`);
  assert.ok(logSample.includes('+91 ******3210'), `Expected masked phone suffix, got: ${logSample}`);
  assert.ok(logSample.includes('/verify/[redacted]'), `Expected token path redacted, got: ${logSample}`);
  console.log('✓ Test 11 Passed: Logger preserves public ticket references while redacting PII.\n');

  // 12. Public support inquiry schema & Citizen Charter SLA defaults
  console.log('Test 12: Support inquiry validation & public SLA defaults...');
  assert.equal(supportInquirySchema.safeParse({ name: 'A', email: 'bad', message: 'short' }).success, false);
  const validInquiry = supportInquirySchema.safeParse({
    name: 'Ramesh Kumar',
    email: 'ramesh@example.com',
    message: 'Need assistance checking status of my road repair grievance.',
    complaintRef: 'SS-2026-004921',
  });
  assert.equal(validInquiry.success, true);
  assert.equal(DEFAULT_PUBLIC_SLA_RULES.length, 4);
  assert.deepEqual(
    DEFAULT_PUBLIC_SLA_RULES.map((r) => [r.priority, r.slaHours]),
    [
      ['CRITICAL', 6],
      ['HIGH', 24],
      ['MEDIUM', 48],
      ['LOW', 72],
    ],
  );
  console.log('✓ Test 12 Passed: Support inquiry schema and Citizen Charter SLA defaults validated.\n');

  // 13. Request ID correlation middleware sanitizes untrusted headers & preserves safe IDs
  console.log('Test 13: X-Request-Id correlation middleware...');
  const echoedHeaders: Record<string, string> = {};
  const mockReqSafe = { headers: { 'x-request-id': 'req_abc-123.45' } } as any;
  const mockResSafe = {
    setHeader(k: string, v: string) {
      echoedHeaders[k] = v;
    },
  } as any;
  let nextCalled = false;
  attachRequestId(mockReqSafe, mockResSafe, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(mockReqSafe.requestId, 'req_abc-123.45');
  assert.equal(echoedHeaders['X-Request-Id'], 'req_abc-123.45');

  const unsafeHeaders: Record<string, string> = {};
  const mockReqUnsafe = { headers: { 'x-request-id': 'bad<script>header\r\n' } } as any;
  attachRequestId(
    mockReqUnsafe,
    {
      setHeader(k: string, v: string) {
        unsafeHeaders[k] = v;
      },
    } as any,
    () => {},
  );
  assert.notEqual(mockReqUnsafe.requestId, 'bad<script>header\r\n');
  assert.match(unsafeHeaders['X-Request-Id'], /^[0-9a-f-]{36}$/i);
  console.log('✓ Test 13 Passed: X-Request-Id echoes safe IDs and replaces unsafe headers with UUIDs.\n');

  // 14. Unmatched /api/* JSON 404 handler
  console.log('Test 14: Unmatched /api/* 404 JSON handler...');
  let notFoundStatus = 0;
  let notFoundBody: any = null;
  apiNotFoundHandler(
    { method: 'GET', originalUrl: '/api/nonexistent', path: '/nonexistent', requestId: 'req-404' } as any,
    {
      status(code: number) {
        notFoundStatus = code;
        return this;
      },
      json(body: unknown) {
        notFoundBody = body;
        return this;
      },
    } as any,
  );
  assert.equal(notFoundStatus, 404);
  assert.equal(notFoundBody?.error?.code, 'NOT_FOUND');
  assert.equal(notFoundBody?.error?.requestId, 'req-404');
  console.log('✓ Test 14 Passed: Unknown /api routes return structured 404 JSON with requestId.\n');

  // 15. Authority broadcast preview query UUID & boolean validation
  console.log('Test 15: Broadcast preview query UUID validation...');
  assert.equal(broadcastPreviewQuerySchema.safeParse({ wardId: 'not-a-uuid' }).success, false);
  const validPreview = broadcastPreviewQuerySchema.safeParse({
    wardId: '550e8400-e29b-41d4-a716-446655440000',
    zoneId: '',
    includeResolved: 'true',
  });
  assert.equal(validPreview.success, true);
  if (validPreview.success) {
    assert.equal(validPreview.data.wardId, '550e8400-e29b-41d4-a716-446655440000');
    assert.equal(validPreview.data.zoneId, undefined);
    assert.equal(validPreview.data.includeResolved, true);
  }
  console.log('✓ Test 15 Passed: Broadcast preview schema validates UUIDs and coerces includeResolved.\n');

  // 16. errorHandler maps Prisma P2002/P2025, Multer count/field errors, and malformed JSON with requestId
  console.log('Test 16: errorHandler Prisma/Multer/JSON mappings & requestId tracing...');
  let errStatus = 0;
  let errBody: any = null;
  const errRes = {
    status(code: number) {
      errStatus = code;
      return this;
    },
    json(payload: unknown) {
      errBody = payload;
      return this;
    },
  } as any;
  const errReq = { path: '/api/public/complaints', requestId: 'req-trace-16' } as any;

  errorHandler({ code: 'P2002', message: 'Unique constraint failed' }, errReq, errRes, () => {});
  assert.equal(errStatus, 409);
  assert.equal(errBody?.error?.code, 'CONFLICT');
  assert.equal(errBody?.error?.requestId, 'req-trace-16');

  errorHandler({ code: 'P2025', message: 'Record to update not found' }, errReq, errRes, () => {});
  assert.equal(errStatus, 409);
  assert.equal(errBody?.error?.code, 'CONFLICT');
  assert.equal(errBody?.error?.requestId, 'req-trace-16');

  errorHandler({ code: 'LIMIT_FILE_COUNT' }, errReq, errRes, () => {});
  assert.equal(errStatus, 400);
  assert.equal(errBody?.error?.code, 'TOO_MANY_FILES');
  assert.equal(errBody?.error?.requestId, 'req-trace-16');

  errorHandler({ code: 'LIMIT_UNEXPECTED_FILE' }, errReq, errRes, () => {});
  assert.equal(errStatus, 400);
  assert.equal(errBody?.error?.code, 'TOO_MANY_FILES');

  errorHandler({ type: 'entity.parse.failed', message: 'Unexpected token' }, errReq, errRes, () => {});
  assert.equal(errStatus, 400);
  assert.equal(errBody?.error?.code, 'INVALID_JSON');
  assert.equal(errBody?.error?.requestId, 'req-trace-16');
  console.log('✓ Test 16 Passed: Prisma P2002/P2025, Multer limits, and malformed JSON return structured errors with requestId.\n');

  // 17. Unified SSE message broadcasting & client lifecycle cleanup
  console.log('Test 17: Unified SSE broadcast message contract & client cleanup...');
  const makeMockSseClient = () => {
    const headers: Record<string, string> = {};
    const frames: string[] = [];
    const closeHandlers: Array<() => void> = [];
    let ended = false;
    const req = {
      on(event: string, fn: () => void) {
        if (event === 'close') closeHandlers.push(fn);
      },
    } as any;
    const res = {
      setHeader(k: string, v: string) {
        headers[k] = v;
      },
      flushHeaders() {},
      write(chunk: string) {
        frames.push(chunk);
        return true;
      },
      end() {
        ended = true;
      },
    } as any;
    return {
      req,
      res,
      headers,
      frames,
      triggerClose: () => closeHandlers.forEach((fn) => fn()),
      isEnded: () => ended,
    };
  };

  resetSseReplayBuffer();
  const clientA = makeMockSseClient();
  const clientB = makeMockSseClient();
  sseHandler(clientA.req, clientA.res);
  sseHandler(clientB.req, clientB.res);

  assert.equal(clientA.headers['Content-Type'], 'text/event-stream');
  assert.equal(clientA.frames.length, 1);
  const parseSseFrame = (frame: string) => {
    const dataLine = frame.split('\n').find((line) => line.startsWith('data:'));
    return JSON.parse((dataLine ?? '').replace(/^data:\s*/, '').trim());
  };
  const initialFrame = parseSseFrame(clientA.frames[0]);
  assert.equal(initialFrame.type, 'CONNECTED');
  assert.ok(typeof initialFrame.message === 'string' && initialFrame.message.length > 0);

  broadcastSse({
    type: 'TICKET_CREATED',
    message: 'New complaint SS-2026-000101 lodged',
    payload: { ticketId: 't-101', priority: 'CRITICAL' },
  });
  assert.equal(clientA.frames.length, 2);
  assert.equal(clientB.frames.length, 2);
  const createdIdMatch = clientA.frames[1].match(/^id:\s*(\d+)/m);
  assert.ok(createdIdMatch, 'Expected SSE frame id header');
  const createdId = createdIdMatch[1];
  const createdFrame = parseSseFrame(clientA.frames[1]);
  assert.equal(createdFrame.type, 'TICKET_CREATED');
  assert.equal(createdFrame.message, 'New complaint SS-2026-000101 lodged');
  assert.equal(createdFrame.payload?.ticketId, 't-101');
  assert.ok(typeof createdFrame.timestamp === 'string');

  // Disconnect clientA and verify only clientB receives subsequent broadcasts
  clientA.triggerClose();
  broadcastSse({
    type: 'COMMUNITY_UPVOTE',
    message: 'Citizen upvote on SS-2026-000101 (4 affected)',
    payload: { ticketId: 't-101', upvotes: 4 },
  });
  assert.equal(clientA.frames.length, 2);
  assert.equal(clientB.frames.length, 3);

  // Reconnect with Last-Event-ID and verify missed event is replayed
  const clientC = makeMockSseClient();
  clientC.req.headers = { 'last-event-id': createdId };
  sseHandler(clientC.req, clientC.res);
  assert.equal(clientC.frames.length, 2);
  const replayed = parseSseFrame(clientC.frames[1]);
  assert.equal(replayed.type, 'COMMUNITY_UPVOTE');

  closeSseClients();
  assert.equal(clientB.isEnded(), true);
  assert.equal(clientC.isEnded(), true);
  console.log('✓ Test 17 Passed: SSE streams deliver unified message frames, replay missed events, and clean up disconnected clients.\n');

  // 18. Broadcast target filter never widens scope on misconfigured accounts with null IDs
  console.log('Test 18: Broadcast filter RBAC fail-closed scope guard...');
  const misconfiguredWardUser = makeUser({ scope: 'WARD', wardId: null, zoneId: null, departmentId: null });
  const wardFilter = buildTargetFilter({ wardId: 'ward-99', zoneId: 'zone-9', departmentId: 'dept-other' }, misconfiguredWardUser);
  assert.equal(wardFilter.id, '00000000-0000-0000-0000-000000000000');

  const validWardUser = makeUser({ scope: 'WARD', wardId: 'ward-12', departmentId: 'dept-roads' });
  const scopedFilter = buildTargetFilter({ wardId: 'ward-99', departmentId: 'dept-other' }, validWardUser);
  assert.equal(scopedFilter.wardId, 'ward-12');
  assert.equal(scopedFilter.departmentId, 'dept-roads');

  const districtFilter = buildTargetFilter({ wardId: 'ward-99', departmentId: 'dept-water' }, makeUser({ scope: 'DISTRICT', wardId: null, zoneId: null, departmentId: null }));
  assert.equal(districtFilter.wardId, 'ward-99');
  assert.equal(districtFilter.departmentId, 'dept-water');
  console.log('✓ Test 18 Passed: Broadcast target filter cannot be widened beyond actor RBAC scope.\n');

  console.log('====================================================');
  console.log('CORE HARDENING SUMMARY: 18/18 TESTS PASSED CLEANLY.');
  console.log('====================================================');
}

runTests().catch((err) => {
  console.error('Core hardening tests failed:', err);
  process.exit(1);
});
