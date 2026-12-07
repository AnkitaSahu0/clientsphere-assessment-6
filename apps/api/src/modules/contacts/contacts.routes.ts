import crypto from 'node:crypto';
import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { getDb } from '../../db/client.js';
import { Errors } from '../../lib/errors.js';
import { applyFieldPolicies, authenticate, canAccessRecord } from '../../middleware/auth.js';
import { writeAuditLog } from '../../lib/audit.js';

export const contactsRouter = Router();
contactsRouter.use(authenticate);

const createContactSchema = z.object({
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  email: z.string().email().max(255),
  phone: z.string().max(40).optional().nullable(),
  jobTitle: z.string().max(120).optional().nullable(),
  personalPhone: z.string().max(40).optional().nullable(),
  ssnLast4: z.string().max(4).optional().nullable(),
  taxId: z.string().max(40).optional().nullable(),
  companyLinks: z
    .array(
      z.object({
        companyId: z.string().uuid(),
        roleTitle: z.string().min(1).max(100).default('Stakeholder'),
        department: z.string().max(100).optional().nullable(),
        isPrimary: z.boolean().default(false),
      })
    )
    .optional(),
});

const linkCompanySchema = z.object({
  companyId: z.string().uuid(),
  roleTitle: z.string().min(1).max(100).default('Advisor'),
  department: z.string().max(100).optional().nullable(),
  isPrimary: z.boolean().default(false),
});

const updateContactSchema = createContactSchema.partial().extend({
  version: z.number().int().positive().optional(),
});

contactsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const user = req.user!;
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20)));
    const offset = (page - 1) * limit;
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : null;

    const conditions = ['c.organization_id = $1'];
    const params: unknown[] = [user.organizationId];
    let idx = 2;

    if (search) {
      conditions.push(
        `(LOWER(c.first_name || ' ' || c.last_name) LIKE $${idx} OR c.email_normalized LIKE $${idx})`
      );
      params.push(`%${search}%`);
      idx++;
    }

    const where = conditions.join(' AND ');
    const countRes = await db.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM contacts c WHERE ${where}`,
      params
    );

    const contactsRes = await db.query<Record<string, unknown>>(
      `SELECT c.*, u.full_name AS owner_name,
         COALESCE(
           (SELECT json_agg(json_build_object(
             'company_id', cc.company_id,
             'company_name', co.name,
             'role_title', cc.role_title,
             'department', cc.department,
             'is_primary', cc.is_primary
           ) ORDER BY cc.is_primary DESC, co.name ASC)
           FROM contact_companies cc
           JOIN companies co ON co.id = cc.company_id
           WHERE cc.contact_id = c.id),
           '[]'::json
         ) AS companies
       FROM contacts c
       LEFT JOIN users u ON u.id = c.owner_id
       WHERE ${where}
       ORDER BY c.created_at DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...params, limit, offset]
    );

    const sanitized = await Promise.all(
      contactsRes.rows.map((row) =>
        applyFieldPolicies({
          user,
          entityType: 'contact',
          record: row,
          auditRead: false,
        })
      )
    );

    res.json({
      data: sanitized,
      meta: { page, limit, total: Number(countRes.rows[0]?.total ?? 0) },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});

contactsRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const user = req.user!;
    const contactRes = await db.query<Record<string, unknown>>(
      `SELECT c.*, u.full_name AS owner_name
       FROM contacts c
       LEFT JOIN users u ON u.id = c.owner_id
       WHERE c.organization_id = $1 AND c.id = $2`,
      [user.organizationId, req.params.id]
    );
    if (contactRes.rows.length === 0) throw Errors.notFound('Contact');

    const contact = contactRes.rows[0];
    const allowed = await canAccessRecord({
      user,
      entityType: 'contact',
      recordId: String(contact.id),
      ownerId: (contact.owner_id as string | null) ?? null,
      teamId: (contact.team_id as string | null) ?? null,
      mode: 'read',
    });
    if (!allowed) throw Errors.forbidden();

    const sanitized = await applyFieldPolicies({
      user,
      entityType: 'contact',
      record: contact,
      auditRead: true,
      requestId: req.requestId,
    });

    const companies = await db.query(
      `SELECT cc.*, co.name AS company_name, co.domain, co.industry
       FROM contact_companies cc
       JOIN companies co ON co.id = cc.company_id
       WHERE cc.contact_id = $1
       ORDER BY cc.is_primary DESC, co.name ASC`,
      [contact.id]
    );

    const activities = await db.query(
      `SELECT a.*, u.full_name AS created_by_name
       FROM activities a LEFT JOIN users u ON u.id = a.created_by
       WHERE a.organization_id = $1 AND a.entity_type = 'contact' AND a.entity_id = $2
       ORDER BY a.occurred_at DESC`,
      [user.organizationId, contact.id]
    );

    const consent = await db.query(
      `SELECT * FROM consent_records WHERE organization_id = $1 AND contact_id = $2 ORDER BY recorded_at DESC`,
      [user.organizationId, contact.id]
    );

    res.json({
      data: {
        ...sanitized,
        companies: companies.rows,
        activities: activities.rows,
        consent: consent.rows,
      },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});

contactsRouter.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = createContactSchema.parse(req.body);
    const db = await getDb();
    const user = req.user!;
    const emailNorm = input.email.trim().toLowerCase();
    const dedupKey = `email:${emailNorm}`;

    const created = await db.withTransaction(async (tx) => {
      const id = crypto.randomUUID();
      const inserted = await tx.query<Record<string, unknown>>(
        `INSERT INTO contacts
         (id, organization_id, owner_id, team_id, first_name, last_name, email, email_normalized, phone, phone_normalized, job_title, personal_phone, ssn_last4, tax_id, dedup_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         RETURNING *`,
        [
          id,
          user.organizationId,
          user.userId,
          user.teamId,
          input.firstName.trim(),
          input.lastName.trim(),
          input.email.trim(),
          emailNorm,
          input.phone ?? null,
          input.phone ? input.phone.replace(/[^\d+]/g, '') : null,
          input.jobTitle ?? null,
          input.personalPhone ?? null,
          input.ssnLast4 ?? null,
          input.taxId ?? null,
          dedupKey,
        ]
      );

      if (input.companyLinks?.length) {
        for (const link of input.companyLinks) {
          await tx.query(
            `INSERT INTO contact_companies (id, organization_id, contact_id, company_id, role_title, department, is_primary)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             ON CONFLICT (contact_id, company_id) DO UPDATE
               SET role_title = EXCLUDED.role_title, department = EXCLUDED.department, is_primary = EXCLUDED.is_primary`,
            [
              crypto.randomUUID(),
              user.organizationId,
              id,
              link.companyId,
              link.roleTitle,
              link.department ?? null,
              link.isPrimary,
            ]
          );
        }
      }

      await writeAuditLog(
        {
          organizationId: user.organizationId,
          actorUserId: user.userId,
          actorRole: user.role,
          action: 'CONTACT_CREATED',
          entityType: 'contact',
          entityId: id,
          requestId: req.requestId,
          changes: { email: emailNorm },
        },
        tx
      );

      return inserted.rows[0];
    });

    const sanitized = await applyFieldPolicies({ user, entityType: 'contact', record: created });
    res.status(201).json({ data: sanitized, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

contactsRouter.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = updateContactSchema.parse(req.body);
    const db = await getDb();
    const user = req.user!;

    const existingRes = await db.query<{
      id: string;
      owner_id: string | null;
      team_id: string | null;
      version: number;
    }>('SELECT id, owner_id, team_id, version FROM contacts WHERE organization_id = $1 AND id = $2', [
      user.organizationId,
      req.params.id,
    ]);
    if (existingRes.rows.length === 0) throw Errors.notFound('Contact');
    const existing = existingRes.rows[0];

    const allowed = await canAccessRecord({
      user,
      entityType: 'contact',
      recordId: existing.id,
      ownerId: existing.owner_id,
      teamId: existing.team_id,
      mode: 'write',
    });
    if (!allowed) throw Errors.forbidden();

    if (input.version !== undefined && input.version !== existing.version) {
      throw Errors.conflict('Concurrent edit conflict on Contact', {
        expectedVersion: existing.version,
        providedVersion: input.version,
      });
    }

    const updated = await db.query<Record<string, unknown>>(
      `UPDATE contacts SET
        first_name = COALESCE($1, first_name),
        last_name = COALESCE($2, last_name),
        email = COALESCE($3, email),
        email_normalized = COALESCE($4, email_normalized),
        phone = COALESCE($5, phone),
        job_title = COALESCE($6, job_title),
        version = version + 1,
        updated_at = NOW()
       WHERE organization_id = $7 AND id = $8 AND version = $9
       RETURNING *`,
      [
        input.firstName ?? null,
        input.lastName ?? null,
        input.email ?? null,
        input.email ? input.email.trim().toLowerCase() : null,
        input.phone ?? null,
        input.jobTitle ?? null,
        user.organizationId,
        existing.id,
        existing.version,
      ]
    );

    if (updated.rows.length === 0) {
      throw Errors.conflict('Concurrent edit conflict on Contact');
    }

    await writeAuditLog({
      organizationId: user.organizationId,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'CONTACT_UPDATED',
      entityType: 'contact',
      entityId: existing.id,
      requestId: req.requestId,
      changes: input as Record<string, unknown>,
    });

    const sanitized = await applyFieldPolicies({
      user,
      entityType: 'contact',
      record: updated.rows[0],
    });
    res.json({ data: sanitized, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

// Many-to-many relationship management: associate contact with another company
contactsRouter.post('/:id/companies', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = linkCompanySchema.parse(req.body);
    const db = await getDb();
    const user = req.user!;

    const contactRes = await db.query<{ id: string; owner_id: string | null; team_id: string | null }>(
      'SELECT id, owner_id, team_id FROM contacts WHERE organization_id = $1 AND id = $2',
      [user.organizationId, req.params.id]
    );
    if (contactRes.rows.length === 0) throw Errors.notFound('Contact');

    const compRes = await db.query<{ id: string }>(
      'SELECT id FROM companies WHERE organization_id = $1 AND id = $2',
      [user.organizationId, input.companyId]
    );
    if (compRes.rows.length === 0) throw Errors.notFound('Company');

    const allowed = await canAccessRecord({
      user,
      entityType: 'contact',
      recordId: contactRes.rows[0].id,
      ownerId: contactRes.rows[0].owner_id,
      teamId: contactRes.rows[0].team_id,
      mode: 'write',
    });
    if (!allowed) throw Errors.forbidden();

    const link = await db.withTransaction(async (tx) => {
      if (input.isPrimary) {
        await tx.query('UPDATE contact_companies SET is_primary = FALSE WHERE contact_id = $1', [
          req.params.id,
        ]);
      }
      const inserted = await tx.query(
        `INSERT INTO contact_companies (id, organization_id, contact_id, company_id, role_title, department, is_primary)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (contact_id, company_id) DO UPDATE
           SET role_title = EXCLUDED.role_title, department = EXCLUDED.department, is_primary = EXCLUDED.is_primary
         RETURNING *`,
        [
          crypto.randomUUID(),
          user.organizationId,
          req.params.id,
          input.companyId,
          input.roleTitle,
          input.department ?? null,
          input.isPrimary,
        ]
      );
      await writeAuditLog(
        {
          organizationId: user.organizationId,
          actorUserId: user.userId,
          actorRole: user.role,
          action: 'CONTACT_COMPANY_LINKED',
          entityType: 'contact',
          entityId: String(req.params.id),
          requestId: req.requestId,
          changes: input,
        },
        tx
      );
      return inserted.rows[0];
    });

    res.status(201).json({ data: link, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

contactsRouter.delete('/:id/companies/:companyId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const user = req.user!;

    const del = await db.query(
      'DELETE FROM contact_companies WHERE organization_id = $1 AND contact_id = $2 AND company_id = $3 RETURNING id',
      [user.organizationId, req.params.id, req.params.companyId]
    );
    if (del.rows.length === 0) throw Errors.notFound('Contact-Company link');

    await writeAuditLog({
      organizationId: user.organizationId,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'CONTACT_COMPANY_UNLINKED',
      entityType: 'contact',
      entityId: String(req.params.id),
      requestId: req.requestId,
      changes: { companyId: req.params.companyId },
    });

    res.json({ data: { removed: true }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
