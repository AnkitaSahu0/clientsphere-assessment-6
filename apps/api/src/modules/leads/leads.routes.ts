import crypto from 'node:crypto';
import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { getDb } from '../../db/client.js';
import { Errors } from '../../lib/errors.js';
import { authenticate, canAccessRecord } from '../../middleware/auth.js';
import { writeAuditLog } from '../../lib/audit.js';
import { computeFallbackScore } from '../../lib/intelligenceClient.js';
import { dispatchAutomationEvent } from '../automation/engine.js';
import { cache } from '../../lib/cache.js';

export const leadsRouter = Router();
leadsRouter.use(authenticate);

const createLeadSchema = z.object({
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  email: z.string().email().max(255),
  phone: z.string().max(40).optional().nullable(),
  companyName: z.string().max(160).optional().nullable(),
  companyDomain: z.string().max(160).optional().nullable(),
  jobTitle: z.string().max(120).optional().nullable(),
  industry: z.string().max(100).optional().nullable(),
  source: z.string().max(80).default('website'),
  estimatedBudget: z.number().nonnegative().optional().nullable(),
  ownerId: z.string().uuid().optional().nullable(),
});

const updateLeadSchema = createLeadSchema.partial().extend({
  status: z.enum(['new', 'contacted', 'qualified', 'unqualified', 'converted']).optional(),
  version: z.number().int().positive().optional(),
});

const convertLeadSchema = z.object({
  opportunityTitle: z.string().min(2).max(200),
  amount: z.number().nonnegative().default(0),
  expectedCloseDate: z.string().optional().nullable(),
  roleTitle: z.string().max(100).default('Primary Contact'),
});

leadsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const user = req.user!;
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20)));
    const offset = (page - 1) * limit;
    const status = typeof req.query.status === 'string' ? req.query.status : null;
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : null;

    const conditions = ['l.organization_id = $1'];
    const params: unknown[] = [user.organizationId];
    let idx = 2;

    if (user.role === 'sales_rep') {
      conditions.push(`(l.owner_id = $${idx} OR l.owner_id IS NULL)`);
      params.push(user.userId);
      idx++;
    } else if (user.role === 'sales_manager' && user.teamId) {
      conditions.push(`(l.team_id = $${idx} OR l.owner_id = $${idx + 1} OR l.team_id IS NULL)`);
      params.push(user.teamId, user.userId);
      idx += 2;
    }

    if (status) {
      conditions.push(`l.status = $${idx}`);
      params.push(status);
      idx++;
    }

    if (search) {
      conditions.push(
        `(LOWER(l.first_name || ' ' || l.last_name) LIKE $${idx} OR l.email_normalized LIKE $${idx} OR LOWER(COALESCE(l.company_name,'')) LIKE $${idx})`
      );
      params.push(`%${search}%`);
      idx++;
    }

    const where = conditions.join(' AND ');
    const countRes = await db.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM leads l WHERE ${where}`,
      params
    );

    const rowsRes = await db.query(
      `SELECT l.*, u.full_name AS owner_name
       FROM leads l
       LEFT JOIN users u ON u.id = l.owner_id
       WHERE ${where}
       ORDER BY l.score DESC, l.created_at DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...params, limit, offset]
    );

    res.json({
      data: rowsRes.rows,
      meta: { page, limit, total: Number(countRes.rows[0]?.total ?? 0) },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});

leadsRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const user = req.user!;
    const leadRes = await db.query<{
      id: string;
      owner_id: string | null;
      team_id: string | null;
    }>(
      `SELECT l.*, u.full_name AS owner_name
       FROM leads l
       LEFT JOIN users u ON u.id = l.owner_id
       WHERE l.organization_id = $1 AND l.id = $2`,
      [user.organizationId, req.params.id]
    );
    if (leadRes.rows.length === 0) throw Errors.notFound('Lead');

    const lead = leadRes.rows[0];
    const allowed = await canAccessRecord({
      user,
      entityType: 'lead',
      recordId: lead.id,
      ownerId: lead.owner_id,
      teamId: lead.team_id,
      mode: 'read',
    });
    if (!allowed) throw Errors.forbidden();

    const activities = await db.query(
      `SELECT a.*, u.full_name AS created_by_name
       FROM activities a LEFT JOIN users u ON u.id = a.created_by
       WHERE a.organization_id = $1 AND a.entity_type = 'lead' AND a.entity_id = $2
       ORDER BY a.occurred_at DESC`,
      [user.organizationId, lead.id]
    );

    res.json({ data: { ...lead, activities: activities.rows }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

leadsRouter.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = createLeadSchema.parse(req.body);
    const db = await getDb();
    const user = req.user!;
    const emailNorm = input.email.trim().toLowerCase();
    const dedupKey = `email:${emailNorm}`;

    const scored = computeFallbackScore({
      email: emailNorm,
      phone: input.phone,
      companyName: input.companyName,
      jobTitle: input.jobTitle,
      source: input.source,
      estimatedBudget: input.estimatedBudget ?? null,
    });

    const lead = await db.withTransaction(async (tx) => {
      let ownerId = input.ownerId ?? null;
      let teamId = user.teamId;

      // Deterministic transactional round-robin assignment when ownerId not specified (INC-02 fix)
      if (!ownerId) {
        const rr = await tx.query<{ id: string; team_id: string | null }>(
          `SELECT id, team_id FROM users
           WHERE organization_id = $1 AND is_active = TRUE AND role IN ('sales_rep', 'sales_manager')
           ORDER BY COALESCE(last_assigned_at, '1970-01-01'::timestamptz) ASC, round_robin_order ASC, id ASC
           LIMIT 1`,
          [user.organizationId]
        );
        if (rr.rows.length > 0) {
          ownerId = rr.rows[0].id;
          teamId = rr.rows[0].team_id;
          await tx.query('UPDATE users SET last_assigned_at = NOW() WHERE id = $1', [ownerId]);
        } else {
          ownerId = user.userId;
        }
      }

      const id = crypto.randomUUID();
      const inserted = await tx.query(
        `INSERT INTO leads
         (id, organization_id, owner_id, team_id, first_name, last_name, email, email_normalized, phone, phone_normalized,
          company_name, company_domain, job_title, industry, source, status, estimated_budget, score, score_factors, dedup_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'new', $16, $17, $18::jsonb, $19)
         RETURNING *`,
        [
          id,
          user.organizationId,
          ownerId,
          teamId,
          input.firstName.trim(),
          input.lastName.trim(),
          input.email.trim(),
          emailNorm,
          input.phone ?? null,
          input.phone ? input.phone.replace(/[^\d+]/g, '') : null,
          input.companyName ?? null,
          input.companyDomain?.toLowerCase() ?? (emailNorm.split('@')[1] || null),
          input.jobTitle ?? null,
          input.industry ?? null,
          input.source,
          input.estimatedBudget ?? null,
          scored.score,
          JSON.stringify(scored.factors),
          dedupKey,
        ]
      );

      await writeAuditLog(
        {
          organizationId: user.organizationId,
          actorUserId: user.userId,
          actorRole: user.role,
          action: 'LEAD_CREATED',
          entityType: 'lead',
          entityId: id,
          requestId: req.requestId,
          changes: { email: emailNorm, score: scored.score, ownerId },
        },
        tx
      );

      return inserted.rows[0] as Record<string, unknown>;
    });

    await cache.invalidatePrefix(`analytics:${user.organizationId}`);
    await dispatchAutomationEvent({
      organizationId: user.organizationId,
      triggerEvent: 'lead.created',
      entityType: 'lead',
      entityId: String(lead.id),
      actorUserId: user.userId,
      eventId: `lead.created:${lead.id}`,
      payload: lead,
    });

    res.status(201).json({ data: lead, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

leadsRouter.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = updateLeadSchema.parse(req.body);
    const db = await getDb();
    const user = req.user!;

    const existingRes = await db.query<{
      id: string;
      owner_id: string | null;
      team_id: string | null;
      version: number;
      email: string;
      phone: string | null;
      company_name: string | null;
      job_title: string | null;
      source: string;
      estimated_budget: number | null;
    }>('SELECT * FROM leads WHERE organization_id = $1 AND id = $2', [
      user.organizationId,
      req.params.id,
    ]);
    if (existingRes.rows.length === 0) throw Errors.notFound('Lead');
    const existing = existingRes.rows[0];

    const allowed = await canAccessRecord({
      user,
      entityType: 'lead',
      recordId: existing.id,
      ownerId: existing.owner_id,
      teamId: existing.team_id,
      mode: 'write',
    });
    if (!allowed) throw Errors.forbidden();

    if (input.version !== undefined && input.version !== existing.version) {
      throw Errors.conflict('Lead was modified by another user. Refresh and retry.', {
        expectedVersion: existing.version,
        providedVersion: input.version,
      });
    }

    const nextEmail = input.email ? input.email.trim().toLowerCase() : existing.email.toLowerCase();
    const scored = computeFallbackScore({
      email: nextEmail,
      phone: input.phone !== undefined ? input.phone : existing.phone,
      companyName: input.companyName !== undefined ? input.companyName : existing.company_name,
      jobTitle: input.jobTitle !== undefined ? input.jobTitle : existing.job_title,
      source: input.source ?? existing.source,
      estimatedBudget:
        input.estimatedBudget !== undefined
          ? input.estimatedBudget
          : Number(existing.estimated_budget ?? 0),
    });

    const updated = await db.query(
      `UPDATE leads SET
        first_name = COALESCE($1, first_name),
        last_name = COALESCE($2, last_name),
        email = COALESCE($3, email),
        email_normalized = COALESCE($4, email_normalized),
        phone = COALESCE($5, phone),
        company_name = COALESCE($6, company_name),
        job_title = COALESCE($7, job_title),
        status = COALESCE($8, status),
        estimated_budget = COALESCE($9, estimated_budget),
        owner_id = COALESCE($10, owner_id),
        score = $11,
        score_factors = $12::jsonb,
        version = version + 1,
        updated_at = NOW()
       WHERE organization_id = $13 AND id = $14 AND version = $15
       RETURNING *`,
      [
        input.firstName ?? null,
        input.lastName ?? null,
        input.email ?? null,
        input.email ? nextEmail : null,
        input.phone ?? null,
        input.companyName ?? null,
        input.jobTitle ?? null,
        input.status ?? null,
        input.estimatedBudget ?? null,
        input.ownerId ?? null,
        scored.score,
        JSON.stringify(scored.factors),
        user.organizationId,
        existing.id,
        existing.version,
      ]
    );

    if (updated.rows.length === 0) {
      throw Errors.conflict('Concurrent modification detected on Lead');
    }

    await writeAuditLog({
      organizationId: user.organizationId,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'LEAD_UPDATED',
      entityType: 'lead',
      entityId: existing.id,
      requestId: req.requestId,
      changes: input as Record<string, unknown>,
    });

    await cache.invalidatePrefix(`analytics:${user.organizationId}`);
    res.json({ data: updated.rows[0], requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

// Atomic conversion: Lead -> Company + Contact + M:N Link + Opportunity + Opportunity Team
leadsRouter.post('/:id/convert', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = convertLeadSchema.parse(req.body);
    const db = await getDb();
    const user = req.user!;

    const result = await db.withTransaction(async (tx) => {
      const leadRes = await tx.query<{
        id: string;
        owner_id: string | null;
        team_id: string | null;
        first_name: string;
        last_name: string;
        email: string;
        email_normalized: string;
        phone: string | null;
        phone_normalized: string | null;
        company_name: string | null;
        company_domain: string | null;
        job_title: string | null;
        industry: string | null;
        status: string;
        estimated_budget: number | null;
      }>('SELECT * FROM leads WHERE organization_id = $1 AND id = $2', [
        user.organizationId,
        req.params.id,
      ]);

      if (leadRes.rows.length === 0) throw Errors.notFound('Lead');
      const lead = leadRes.rows[0];

      const allowed = await canAccessRecord({
        user,
        entityType: 'lead',
        recordId: lead.id,
        ownerId: lead.owner_id,
        teamId: lead.team_id,
        mode: 'write',
      });
      if (!allowed) throw Errors.forbidden();

      if (lead.status === 'converted') {
        throw Errors.conflict('Lead has already been converted');
      }

      const ownerId = lead.owner_id ?? user.userId;
      const teamId = lead.team_id ?? user.teamId;

      // 1. Upsert or find Company
      const compName = lead.company_name || `${lead.first_name} ${lead.last_name} Account`;
      const domainNorm = (lead.company_domain || lead.email_normalized.split('@')[1] || `${compName.toLowerCase().replace(/[^a-z0-9]/g, '')}.local`).toLowerCase();
      const compDedup = `domain:${domainNorm}`;

      let companyId: string;
      const existingComp = await tx.query<{ id: string }>(
        'SELECT id FROM companies WHERE organization_id = $1 AND dedup_key = $2',
        [user.organizationId, compDedup]
      );
      if (existingComp.rows.length > 0) {
        companyId = existingComp.rows[0].id;
      } else {
        companyId = crypto.randomUUID();
        await tx.query(
          `INSERT INTO companies (id, organization_id, owner_id, team_id, name, domain, domain_normalized, industry, dedup_key)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [companyId, user.organizationId, ownerId, teamId, compName, domainNorm, domainNorm, lead.industry, compDedup]
        );
      }

      // 2. Upsert or find Contact
      const contactDedup = `email:${lead.email_normalized}`;
      let contactId: string;
      const existingContact = await tx.query<{ id: string }>(
        'SELECT id FROM contacts WHERE organization_id = $1 AND dedup_key = $2',
        [user.organizationId, contactDedup]
      );
      if (existingContact.rows.length > 0) {
        contactId = existingContact.rows[0].id;
      } else {
        contactId = crypto.randomUUID();
        await tx.query(
          `INSERT INTO contacts (id, organization_id, owner_id, team_id, first_name, last_name, email, email_normalized, phone, phone_normalized, job_title, dedup_key)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [
            contactId,
            user.organizationId,
            ownerId,
            teamId,
            lead.first_name,
            lead.last_name,
            lead.email,
            lead.email_normalized,
            lead.phone,
            lead.phone_normalized,
            lead.job_title,
            contactDedup,
          ]
        );
      }

      // 3. Create Many-to-Many Contact <-> Company link
      await tx.query(
        `INSERT INTO contact_companies (id, organization_id, contact_id, company_id, role_title, is_primary)
         VALUES ($1, $2, $3, $4, $5, TRUE)
         ON CONFLICT (contact_id, company_id) DO NOTHING`,
        [crypto.randomUUID(), user.organizationId, contactId, companyId, lead.job_title || input.roleTitle]
      );

      // 4. Find default pipeline and first stage
      const stageRes = await tx.query<{ pipeline_id: string; stage_id: string }>(
        `SELECT p.id AS pipeline_id, s.id AS stage_id
         FROM pipelines p
         JOIN pipeline_stages s ON s.pipeline_id = p.id
         WHERE p.organization_id = $1
         ORDER BY p.is_default DESC, s.position ASC
         LIMIT 1`,
        [user.organizationId]
      );
      if (stageRes.rows.length === 0) {
        throw Errors.badRequest('No sales pipeline stages configured for organization');
      }

      const opportunityId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO opportunities
         (id, organization_id, company_id, primary_contact_id, pipeline_id, stage_id, owner_id, team_id, title, amount, expected_close_date)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          opportunityId,
          user.organizationId,
          companyId,
          contactId,
          stageRes.rows[0].pipeline_id,
          stageRes.rows[0].stage_id,
          ownerId,
          teamId,
          input.opportunityTitle,
          input.amount || Number(lead.estimated_budget ?? 0),
          input.expectedCloseDate ?? null,
        ]
      );

      await tx.query(
        `INSERT INTO opportunity_team_members (id, organization_id, opportunity_id, user_id, role, split_pct, can_edit)
         VALUES ($1, $2, $3, $4, 'lead_owner', 100, TRUE)`,
        [crypto.randomUUID(), user.organizationId, opportunityId, ownerId]
      );

      // 5. Mark Lead converted
      await tx.query(
        `UPDATE leads SET
          status = 'converted',
          converted_contact_id = $1,
          converted_company_id = $2,
          converted_opportunity_id = $3,
          converted_at = NOW(),
          version = version + 1,
          updated_at = NOW()
         WHERE id = $4`,
        [contactId, companyId, opportunityId, lead.id]
      );

      await writeAuditLog(
        {
          organizationId: user.organizationId,
          actorUserId: user.userId,
          actorRole: user.role,
          action: 'LEAD_CONVERTED',
          entityType: 'lead',
          entityId: lead.id,
          requestId: req.requestId,
          changes: { companyId, contactId, opportunityId },
        },
        tx
      );

      return { leadId: lead.id, companyId, contactId, opportunityId };
    });

    await cache.invalidatePrefix(`analytics:${user.organizationId}`);
    res.status(201).json({ data: result, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
