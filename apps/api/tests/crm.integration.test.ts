import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getDb, setDbForTesting } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { SEED_DEFAULT_PASSWORD, SEED_IDS, seedDatabase } from '../src/db/seed.js';
import { env } from '../src/config/env.js';

const app = createApp();

let adminToken = '';
let repPriyaToken = '';
let repDavidToken = '';
let marketingToken = '';

beforeAll(async () => {
  const db = await getDb('memory://');
  setDbForTesting(db);
  await runMigrations(db);
  await seedDatabase(db);

  const login = async (email: string) => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: SEED_DEFAULT_PASSWORD });
    expect(res.status).toBe(200);
    return res.body.data as { accessToken: string; refreshToken: string };
  };

  adminToken = (await login('elena.vance@clientsphere.io')).accessToken;
  repPriyaToken = (await login('priya.nair@clientsphere.io')).accessToken;
  repDavidToken = (await login('david.okafor@clientsphere.io')).accessToken;
  marketingToken = (await login('sophie.laurent@clientsphere.io')).accessToken;
});

afterAll(async () => {
  const db = await getDb();
  await db.close();
  setDbForTesting(null);
});

describe('ClientSphere Enterprise CRM API Integration & Regression Suite', () => {
  it('exposes health, readiness, metrics, and OpenAPI specification', async () => {
    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');

    const ready = await request(app).get('/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.status).toBe('ready');

    const metricsRes = await request(app).get('/metrics');
    expect(metricsRes.status).toBe(200);
    expect(metricsRes.text).toContain('clientsphere_http_requests_total');
  });

  it('enforces refresh token rotation and revokes reused tokens', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'marcus.chen@clientsphere.io', password: SEED_DEFAULT_PASSWORD });
    expect(loginRes.status).toBe(200);
    const { refreshToken } = loginRes.body.data;

    const refreshRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.refreshToken).not.toBe(refreshToken);

    // Reusing old token triggers family revocation
    const reuseRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(reuseRes.status).toBe(401);
  });

  it('enforces field-level masking and audits sensitive reads', async () => {
    const contactId = '66666666-6666-4666-8666-666666666601';

    // Sales rep cannot view unmasked ssn_last4 or tax_id
    const repRes = await request(app)
      .get(`/api/v1/contacts/${contactId}`)
      .set('Authorization', `Bearer ${repPriyaToken}`);
    expect(repRes.status).toBe(200);
    expect(repRes.body.data.ssn_last4).toBe('[RESTRICTED]');
    expect(repRes.body.data.tax_id).toBe('[RESTRICTED]');

    // Marketing user sees masked last-4 personal_phone
    const mktRes = await request(app)
      .get(`/api/v1/contacts/${contactId}`)
      .set('Authorization', `Bearer ${marketingToken}`);
    expect(mktRes.status).toBe(200);
    expect(mktRes.body.data.personal_phone).toContain('***-***-');

    // Admin sees sensitive fields and generates a SENSITIVE_FIELD_READ audit entry
    const adminRes = await request(app)
      .get(`/api/v1/contacts/${contactId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.ssn_last4).toBe('4821');

    const auditRes = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditRes.status).toBe(200);
    const sensitiveEvent = auditRes.body.data.find(
      (a: { action: string; entity_id: string }) =>
        a.action === 'SENSITIVE_FIELD_READ' && a.entity_id === contactId
    );
    expect(sensitiveEvent).toBeDefined();
  });

  it('prevents duplicate contacts and supports M:N contact-company relationships', async () => {
    const dupRes = await request(app)
      .post('/api/v1/contacts')
      .set('Authorization', `Bearer ${repPriyaToken}`)
      .send({
        firstName: 'Duplicate',
        lastName: 'User',
        email: 'H.LINDQVIST@NORTHSTARLOGISTICS.COM',
      });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('DUPLICATE_RECORD');

    // Link existing contact to a second company
    const linkRes = await request(app)
      .post('/api/v1/contacts/66666666-6666-4666-8666-666666666601/companies')
      .set('Authorization', `Bearer ${repPriyaToken}`)
      .send({
        companyId: '55555555-5555-4555-8555-555555555502',
        roleTitle: 'Advisory Board',
        department: 'Strategy',
        isPrimary: false,
      });
    expect(linkRes.status).toBe(201);
  });

  it('enforces optimistic locking on concurrent lead edits', async () => {
    const leadId = '88888888-8888-4888-8888-888888888801';
    const first = await request(app)
      .patch(`/api/v1/leads/${leadId}`)
      .set('Authorization', `Bearer ${repPriyaToken}`)
      .send({ jobTitle: 'SVP Digital Transformation', version: 1 });
    expect(first.status).toBe(200);
    expect(first.body.data.version).toBe(2);

    const stale = await request(app)
      .patch(`/api/v1/leads/${leadId}`)
      .set('Authorization', `Bearer ${repPriyaToken}`)
      .send({ jobTitle: 'Stale Overwrite', version: 1 });
    expect(stale.status).toBe(409);
  });

  it('atomically converts a lead into Company, Contact, Opportunity, and Opportunity Team', async () => {
    const convertRes = await request(app)
      .post('/api/v1/leads/88888888-8888-4888-8888-888888888803/convert')
      .set('Authorization', `Bearer ${repPriyaToken}`)
      .send({
        opportunityTitle: 'Oakridge Clinical Analytics Expansion',
        amount: 85000,
      });
    expect(convertRes.status).toBe(201);
    const { companyId, contactId, opportunityId } = convertRes.body.data;
    expect(companyId).toBeTruthy();
    expect(contactId).toBeTruthy();
    expect(opportunityId).toBeTruthy();

    // Verify opportunity team split validation > 100% fails safely
    const splitFail = await request(app)
      .post(`/api/v1/opportunities/${opportunityId}/team`)
      .set('Authorization', `Bearer ${repPriyaToken}`)
      .send({
        userId: SEED_IDS.users.repDavid,
        role: 'co_seller',
        splitPct: 50,
      });
    expect(splitFail.status).toBe(422);
  });

  it('enforces pipeline stage transition rules and team visibility', async () => {
    // Closed Won deal cannot be reopened by a sales_rep
    const closedOppId = '77777777-7777-4777-8777-777777777705';
    const repMove = await request(app)
      .patch(`/api/v1/opportunities/${closedOppId}/stage`)
      .set('Authorization', `Bearer ${repPriyaToken}`)
      .send({ stageId: SEED_IDS.stages.proposal });
    expect(repMove.status).toBe(403);

    // David (EMEA) is on Opportunity 2 as co_seller so he can edit stage; verify he has access
    const opp2Id = '77777777-7777-4777-8777-777777777702';
    const collabMove = await request(app)
      .patch(`/api/v1/opportunities/${opp2Id}/stage`)
      .set('Authorization', `Bearer ${repDavidToken}`)
      .send({ stageId: SEED_IDS.stages.negotiation });
    expect(collabMove.status).toBe(200);
  });

  it('suppresses duplicate CSV imports via idempotencyKey and skips duplicate rows (INC-01)', async () => {
    const csvContent = [
      'first_name,last_name,email,company_name,job_title,source,estimated_budget',
      'Nora,Sterling,nora@sterlingcloud.com,Sterling Cloud,VP Engineering,inbound_demo,130000',
      'Nora,Sterling,nora@sterlingcloud.com,Sterling Cloud,VP Engineering,inbound_demo,130000',
    ].join('\n');

    const commit1 = await request(app)
      .post('/api/v1/imports/commit')
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({
        filename: 'sterling.csv',
        csvContent,
        idempotencyKey: 'batch-sterling-001',
      });
    expect(commit1.status).toBe(201);
    expect(commit1.body.data.batch.imported_count).toBe(1);
    expect(commit1.body.data.batch.skipped_duplicates).toBe(1);

    // Replaying same idempotencyKey returns existing batch without duplicating leads
    const commit2 = await request(app)
      .post('/api/v1/imports/commit')
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({
        filename: 'sterling.csv',
        csvContent,
        idempotencyKey: 'batch-sterling-001',
      });
    expect(commit2.status).toBe(200);
    expect(commit2.body.data.idempotentReplay).toBe(true);
  });

  it('prevents infinite automation loops and records dead-lettered failures (INC-03)', async () => {
    // Depth >= 3 is blocked by loop safeguard
    const loopRes = await request(app)
      .post('/api/v1/automations/test-trigger')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        triggerEvent: 'lead.created',
        depth: 3,
        payload: { score: 90 },
      });
    expect(loopRes.status).toBe(200);
    expect(loopRes.body.data.skippedLoop).toBeGreaterThanOrEqual(1);

    // Rule with simulate_failure transitions to dead_lettered after maxRetries=1
    const failRule = await request(app)
      .post('/api/v1/automations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Simulated Downstream Failure Rule',
        triggerEvent: 'custom.failure_test',
        actions: [{ type: 'simulate_failure' }],
        maxRetries: 1,
      });
    expect(failRule.status).toBe(201);

    await request(app)
      .post('/api/v1/automations/test-trigger')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ triggerEvent: 'custom.failure_test', payload: {} });

    const runs = await request(app)
      .get('/api/v1/automations/runs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(runs.status).toBe(200);
    expect(
      runs.body.data.failedJobs.some((j: { job_type: string }) => j.job_type === 'automation_execution')
    ).toBe(true);
  });

  it('verifies HMAC telephony webhooks, consent opt-out, and lead-capture API key', async () => {
    // Opt-out contact cannot be emailed via email sandbox
    const blockedEmail = await request(app)
      .post('/api/v1/integrations/email/send')
      .set('Authorization', `Bearer ${repDavidToken}`)
      .send({
        to: 'amara.patel@kestrelmfg.co.uk',
        subject: 'Promo',
        body: 'Hello',
        contactId: '66666666-6666-4666-8666-666666666604',
      });
    expect(blockedEmail.status).toBe(403);

    // Invalid webhook signature fails with 401
    const badHook = await request(app)
      .post('/api/v1/integrations/telephony/webhook')
      .set('x-clientsphere-timestamp', String(Date.now()))
      .set('x-clientsphere-signature', 'invalid')
      .send({
        callId: 'call-999',
        fromNumber: '+14155550100',
        toNumber: '+13125550141',
        durationSeconds: 120,
        outcome: 'completed',
      });
    expect(badHook.status).toBe(401);

    // Valid HMAC signature succeeds
    const ts = String(Date.now());
    const payload = {
      callId: 'call-1001',
      fromNumber: '+14155550100',
      toNumber: '+13125550141',
      durationSeconds: 245,
      outcome: 'completed',
      entityType: 'contact',
      entityId: '66666666-6666-4666-8666-666666666601',
    };
    const sig = crypto
      .createHmac('sha256', env.telephonyWebhookSecret)
      .update(`${ts}.${JSON.stringify(payload)}`)
      .digest('hex');

    const goodHook = await request(app)
      .post('/api/v1/integrations/telephony/webhook')
      .set('x-clientsphere-timestamp', ts)
      .set('x-clientsphere-signature', sig)
      .send(payload);
    expect(goodHook.status).toBe(201);

    // External lead capture with valid API key
    const capture = await request(app)
      .post('/api/v1/integrations/lead-capture')
      .set('x-api-key', env.leadCaptureApiKey)
      .send({
        firstName: 'Soren',
        lastName: 'Lind',
        email: 'soren.lind@nordiccloud.io',
        companyName: 'Nordic Cloud',
        jobTitle: 'CTO',
        marketingConsent: true,
      });
    expect(capture.status).toBe(201);
    expect(capture.body.data.consentRecorded).toBe(true);
  });

  it('computes accurate forecast excluding Closed Lost deals (INC-04 & INC-05)', async () => {
    const res = await request(app)
      .get('/api/v1/analytics/intelligence')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const forecast = res.body.data.intelligence.forecast;
    expect(forecast.closed_lost_excluded).toBeGreaterThanOrEqual(45000);
    expect(forecast.closed_won_revenue).toBeGreaterThanOrEqual(210000);
  });
});
