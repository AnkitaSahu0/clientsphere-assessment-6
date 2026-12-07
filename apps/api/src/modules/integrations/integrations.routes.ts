import crypto from 'node:crypto';
import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { getDb } from '../../db/client.js';
import { env } from '../../config/env.js';
import { Errors } from '../../lib/errors.js';
import { authenticate } from '../../middleware/auth.js';
import { writeAuditLog } from '../../lib/audit.js';
import { SEED_IDS } from '../../db/seed.js';
import { computeFallbackScore } from '../../lib/intelligenceClient.js';

export const integrationsRouter = Router();

const emailSandboxSchema = z.object({
  to: z.string().email(),
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(8000),
  contactId: z.string().uuid().optional().nullable(),
  idempotencyKey: z.string().min(4).max(160).optional(),
  simulateFailure: z.boolean().optional(),
});

const calendarSandboxSchema = z.object({
  title: z.string().min(2).max(200),
  attendeeEmail: z.string().email(),
  startsAt: z.string(),
  durationMinutes: z.number().int().min(10).max(240).default(30),
  opportunityId: z.string().uuid().optional().nullable(),
  contactId: z.string().uuid().optional().nullable(),
});

const telephonyWebhookSchema = z.object({
  callId: z.string().min(3).max(120),
  fromNumber: z.string().min(5).max(40),
  toNumber: z.string().min(5).max(40),
  durationSeconds: z.number().int().nonnegative(),
  outcome: z.enum(['completed', 'voicemail', 'missed', 'busy']),
  summary: z.string().max(1000).optional(),
  entityType: z.enum(['lead', 'contact', 'opportunity']).default('contact'),
  entityId: z.string().uuid().optional(),
  organizationId: z.string().uuid().optional(),
});

const leadCaptureSchema = z.object({
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  email: z.string().email().max(255),
  companyName: z.string().max(160).optional(),
  jobTitle: z.string().max(120).optional(),
  source: z.string().max(80).default('external_web_form'),
  marketingConsent: z.boolean(),
  consentSource: z.string().max(100).default('web_lead_form'),
  organizationId: z.string().uuid().optional(),
  idempotencyKey: z.string().min(4).max(160).optional(),
});

const consentSchema = z.object({
  contactId: z.string().uuid().optional().nullable(),
  leadId: z.string().uuid().optional().nullable(),
  channel: z.enum(['email', 'sms', 'phone', 'marketing']),
  status: z.enum(['opted_in', 'opted_out', 'pending']),
  source: z.string().min(2).max(120),
});

// Public External Telephony Webhook (HMAC-SHA256 verified + idempotent)
integrationsRouter.post('/telephony/webhook', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signature = req.header('x-clientsphere-signature');
    const timestamp = req.header('x-clientsphere-timestamp');
    if (!signature || !timestamp) {
      throw Errors.unauthorized('Missing webhook HMAC signature or timestamp headers');
    }

    const tsNum = Number(timestamp);
    if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > 5 * 60 * 1000) {
      throw Errors.unauthorized('Webhook timestamp outside allowed 5-minute replay window');
    }

    const expected = crypto
      .createHmac('sha256', env.telephonyWebhookSecret)
      .update(`${timestamp}.${JSON.stringify(req.body)}`)
      .digest('hex');

    if (
      signature.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
    ) {
      throw Errors.unauthorized('Invalid webhook HMAC signature');
    }

    const input = telephonyWebhookSchema.parse(req.body);
    const db = await getDb();
    const orgId = input.organizationId ?? SEED_IDS.orgId;
    const idempKey = `tel:${input.callId}`;

    const existing = await db.query(
      `SELECT id FROM integration_events
       WHERE organization_id = $1 AND provider = 'telephony_webhook' AND idempotency_key = $2`,
      [orgId, idempKey]
    );
    if (existing.rows.length > 0) {
      res.status(200).json({ data: { duplicate: true, callId: input.callId }, requestId: req.requestId });
      return;
    }

    const eventId = crypto.randomUUID();
    await db.withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO integration_events (id, organization_id, provider, direction, idempotency_key, status, request_payload, response_payload)
         VALUES ($1, $2, 'telephony_webhook', 'inbound', $3, 'delivered', $4::jsonb, $5::jsonb)`,
        [
          eventId,
          orgId,
          idempKey,
          JSON.stringify(input),
          JSON.stringify({ recordedAt: new Date().toISOString() }),
        ]
      );

      if (input.entityId) {
        await tx.query(
          `INSERT INTO activities (id, organization_id, entity_type, entity_id, activity_type, subject, body, duration_seconds)
           VALUES ($1, $2, $3, $4, 'call', $5, $6, $7)`,
          [
            crypto.randomUUID(),
            orgId,
            input.entityType,
            input.entityId,
            `Telephony call (${input.outcome}): ${input.fromNumber} -> ${input.toNumber}`,
            input.summary ?? 'Logged via telephony webhook',
            input.durationSeconds,
          ]
        );
      }
    });

    res.status(201).json({ data: { eventId, recorded: true }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

// Public External Lead-Capture Endpoint (API key + consent storage + idempotency)
integrationsRouter.post('/lead-capture', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const apiKey = req.header('x-api-key');
    if (!apiKey || apiKey !== env.leadCaptureApiKey) {
      throw Errors.unauthorized('Invalid or missing X-API-Key');
    }

    const input = leadCaptureSchema.parse(req.body);
    const db = await getDb();
    const orgId = input.organizationId ?? SEED_IDS.orgId;
    const emailNorm = input.email.trim().toLowerCase();
    const idempKey = input.idempotencyKey ?? `capture:${emailNorm}`;

    const existingEvent = await db.query(
      `SELECT response_payload FROM integration_events
       WHERE organization_id = $1 AND provider = 'lead_capture' AND idempotency_key = $2`,
      [orgId, idempKey]
    );
    if (existingEvent.rows.length > 0) {
      res.status(200).json({
        data: existingEvent.rows[0].response_payload,
        idempotentReplay: true,
        requestId: req.requestId,
      });
      return;
    }

    const scored = computeFallbackScore({
      email: emailNorm,
      companyName: input.companyName,
      jobTitle: input.jobTitle,
      source: input.source,
    });

    const leadId = await db.withTransaction(async (tx) => {
      const existingLead = await tx.query<{ id: string }>(
        'SELECT id FROM leads WHERE organization_id = $1 AND dedup_key = $2',
        [orgId, `email:${emailNorm}`]
      );

      let targetLeadId: string;
      if (existingLead.rows.length > 0) {
        targetLeadId = existingLead.rows[0].id;
      } else {
        targetLeadId = crypto.randomUUID();
        await tx.query(
          `INSERT INTO leads
           (id, organization_id, first_name, last_name, email, email_normalized, company_name, job_title, source, status, score, score_factors, dedup_key)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'new', $10, $11::jsonb, $12)`,
          [
            targetLeadId,
            orgId,
            input.firstName.trim(),
            input.lastName.trim(),
            input.email.trim(),
            emailNorm,
            input.companyName ?? null,
            input.jobTitle ?? null,
            input.source,
            scored.score,
            JSON.stringify(scored.factors),
            `email:${emailNorm}`,
          ]
        );
      }

      await tx.query(
        `INSERT INTO consent_records (id, organization_id, lead_id, channel, status, source)
         VALUES ($1, $2, $3, 'marketing', $4, $5)`,
        [
          crypto.randomUUID(),
          orgId,
          targetLeadId,
          input.marketingConsent ? 'opted_in' : 'opted_out',
          input.consentSource,
        ]
      );

      await tx.query(
        `INSERT INTO integration_events (id, organization_id, provider, direction, idempotency_key, status, request_payload, response_payload)
         VALUES ($1, $2, 'lead_capture', 'inbound', $3, 'delivered', $4::jsonb, $5::jsonb)`,
        [
          crypto.randomUUID(),
          orgId,
          idempKey,
          JSON.stringify(input),
          JSON.stringify({ leadId: targetLeadId, consentRecorded: true }),
        ]
      );

      return targetLeadId;
    });

    res.status(201).json({ data: { leadId, consentRecorded: true }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

// Authenticated CRM Integration endpoints
integrationsRouter.use(authenticate);

integrationsRouter.get('/logs', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const events = await db.query(
      `SELECT * FROM integration_events WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [req.user!.organizationId]
    );
    const consents = await db.query(
      `SELECT cr.*, c.email AS contact_email, l.email AS lead_email
       FROM consent_records cr
       LEFT JOIN contacts c ON c.id = cr.contact_id
       LEFT JOIN leads l ON l.id = cr.lead_id
       WHERE cr.organization_id = $1
       ORDER BY cr.recorded_at DESC LIMIT 50`,
      [req.user!.organizationId]
    );
    res.json({
      data: { events: events.rows, consents: consents.rows },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});

integrationsRouter.post('/email/send', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = emailSandboxSchema.parse(req.body);
    const db = await getDb();
    const user = req.user!;

    if (input.contactId) {
      const consent = await db.query<{ status: string }>(
        `SELECT status FROM consent_records
         WHERE organization_id = $1 AND contact_id = $2 AND channel IN ('email', 'marketing')
         ORDER BY recorded_at DESC LIMIT 1`,
        [user.organizationId, input.contactId]
      );
      if (consent.rows[0]?.status === 'opted_out') {
        throw Errors.forbidden('Contact has opted out of email communications');
      }
    }

    const idempKey = input.idempotencyKey ?? crypto.randomUUID();
    const status = input.simulateFailure ? 'failed' : 'delivered';
    const eventId = crypto.randomUUID();

    await db.query(
      `INSERT INTO integration_events (id, organization_id, provider, direction, idempotency_key, status, request_payload, response_payload, error_message)
       VALUES ($1, $2, 'email_sandbox', 'outbound', $3, $4, $5::jsonb, $6::jsonb, $7)
       ON CONFLICT (organization_id, provider, idempotency_key) DO NOTHING`,
      [
        eventId,
        user.organizationId,
        idempKey,
        status,
        JSON.stringify({ to: input.to, subject: input.subject }),
        JSON.stringify({ messageId: `sandbox-${eventId}` }),
        input.simulateFailure ? 'Simulated SMTP sandbox timeout' : null,
      ]
    );

    if (input.contactId && !input.simulateFailure) {
      await db.query(
        `INSERT INTO activities (id, organization_id, entity_type, entity_id, activity_type, subject, body, created_by)
         VALUES ($1, $2, 'contact', $3, 'email', $4, $5, $6)`,
        [crypto.randomUUID(), user.organizationId, input.contactId, input.subject, input.body, user.userId]
      );
    }

    if (input.simulateFailure) {
      throw Errors.serviceUnavailable('Email sandbox gateway timed out (logged in integration_events)');
    }

    res.status(201).json({ data: { eventId, status: 'delivered' }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

integrationsRouter.post('/calendar/events', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = calendarSandboxSchema.parse(req.body);
    const db = await getDb();
    const user = req.user!;
    const eventId = crypto.randomUUID();

    await db.query(
      `INSERT INTO integration_events (id, organization_id, provider, direction, idempotency_key, status, request_payload, response_payload)
       VALUES ($1, $2, 'calendar_sandbox', 'outbound', $3, 'delivered', $4::jsonb, $5::jsonb)`,
      [
        eventId,
        user.organizationId,
        `cal:${eventId}`,
        JSON.stringify(input),
        JSON.stringify({ calendarInviteUrl: `https://sandbox.clientsphere.local/cal/${eventId}` }),
      ]
    );

    if (input.opportunityId || input.contactId) {
      await db.query(
        `INSERT INTO activities (id, organization_id, entity_type, entity_id, activity_type, subject, body, duration_seconds, created_by)
         VALUES ($1, $2, $3, $4, 'meeting', $5, $6, $7, $8)`,
        [
          crypto.randomUUID(),
          user.organizationId,
          input.opportunityId ? 'opportunity' : 'contact',
          input.opportunityId ?? input.contactId,
          `Calendar invite: ${input.title}`,
          `Scheduled with ${input.attendeeEmail} at ${input.startsAt}`,
          input.durationMinutes * 60,
          user.userId,
        ]
      );
    }

    res.status(201).json({ data: { eventId, status: 'delivered' }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

integrationsRouter.post('/consent', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = consentSchema.parse(req.body);
    if (!input.contactId && !input.leadId) {
      throw Errors.badRequest('Either contactId or leadId must be provided');
    }
    const db = await getDb();
    const user = req.user!;
    const id = crypto.randomUUID();
    const inserted = await db.query(
      `INSERT INTO consent_records (id, organization_id, contact_id, lead_id, channel, status, source, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [
        id,
        user.organizationId,
        input.contactId ?? null,
        input.leadId ?? null,
        input.channel,
        input.status,
        input.source,
        user.userId,
      ]
    );
    await writeAuditLog({
      organizationId: user.organizationId,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'CONSENT_UPDATED',
      entityType: input.contactId ? 'contact' : 'lead',
      entityId: input.contactId ?? input.leadId ?? null,
      requestId: req.requestId,
      changes: input,
    });
    res.status(201).json({ data: inserted.rows[0], requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
