import crypto from 'node:crypto';
import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { getDb } from '../../db/client.js';
import { Errors } from '../../lib/errors.js';
import { authenticate, canAccessRecord } from '../../middleware/auth.js';
import { writeAuditLog } from '../../lib/audit.js';

export const companiesRouter = Router();
companiesRouter.use(authenticate);

const createCompanySchema = z.object({
  name: z.string().min(1).max(160),
  domain: z.string().max(160).optional().nullable(),
  industry: z.string().max(100).optional().nullable(),
  employeeCount: z.number().int().nonnegative().optional().nullable(),
  annualRevenue: z.number().nonnegative().optional().nullable(),
  country: z.string().max(80).default('US'),
  city: z.string().max(100).optional().nullable(),
});

companiesRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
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
      conditions.push(`(LOWER(c.name) LIKE $${idx} OR LOWER(COALESCE(c.domain,'')) LIKE $${idx})`);
      params.push(`%${search}%`);
      idx++;
    }

    const where = conditions.join(' AND ');
    const countRes = await db.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM companies c WHERE ${where}`,
      params
    );

    const rowsRes = await db.query(
      `SELECT c.*, u.full_name AS owner_name,
         (SELECT COUNT(*)::int FROM contact_companies cc WHERE cc.company_id = c.id) AS contact_count,
         (SELECT COUNT(*)::int FROM opportunities o WHERE o.company_id = c.id) AS opportunity_count
       FROM companies c
       LEFT JOIN users u ON u.id = c.owner_id
       WHERE ${where}
       ORDER BY c.created_at DESC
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

companiesRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const user = req.user!;
    const compRes = await db.query<{ id: string; owner_id: string | null; team_id: string | null }>(
      `SELECT c.*, u.full_name AS owner_name
       FROM companies c
       LEFT JOIN users u ON u.id = c.owner_id
       WHERE c.organization_id = $1 AND c.id = $2`,
      [user.organizationId, req.params.id]
    );
    if (compRes.rows.length === 0) throw Errors.notFound('Company');

    const comp = compRes.rows[0];
    const allowed = await canAccessRecord({
      user,
      entityType: 'company',
      recordId: comp.id,
      ownerId: comp.owner_id,
      teamId: comp.team_id,
      mode: 'read',
    });
    if (!allowed) throw Errors.forbidden();

    const contacts = await db.query(
      `SELECT ct.id, ct.first_name, ct.last_name, ct.email, ct.job_title, cc.role_title, cc.department, cc.is_primary
       FROM contact_companies cc
       JOIN contacts ct ON ct.id = cc.contact_id
       WHERE cc.company_id = $1
       ORDER BY cc.is_primary DESC, ct.last_name ASC`,
      [comp.id]
    );

    const opportunities = await db.query(
      `SELECT o.id, o.title, o.amount, o.expected_close_date, ps.name AS stage_name, ps.probability, u.full_name AS owner_name
       FROM opportunities o
       JOIN pipeline_stages ps ON ps.id = o.stage_id
       LEFT JOIN users u ON u.id = o.owner_id
       WHERE o.company_id = $1
       ORDER BY o.created_at DESC`,
      [comp.id]
    );

    res.json({
      data: { ...comp, contacts: contacts.rows, opportunities: opportunities.rows },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});

companiesRouter.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = createCompanySchema.parse(req.body);
    const db = await getDb();
    const user = req.user!;
    const domainNorm = input.domain ? input.domain.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0] : null;
    const dedupKey = domainNorm ? `domain:${domainNorm}` : `name:${input.name.trim().toLowerCase()}`;
    const id = crypto.randomUUID();

    const inserted = await db.query(
      `INSERT INTO companies (id, organization_id, owner_id, team_id, name, domain, domain_normalized, industry, employee_count, annual_revenue, country, city, dedup_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [
        id,
        user.organizationId,
        user.userId,
        user.teamId,
        input.name.trim(),
        domainNorm,
        domainNorm,
        input.industry ?? null,
        input.employeeCount ?? null,
        input.annualRevenue ?? null,
        input.country,
        input.city ?? null,
        dedupKey,
      ]
    );

    await writeAuditLog({
      organizationId: user.organizationId,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'COMPANY_CREATED',
      entityType: 'company',
      entityId: id,
      requestId: req.requestId,
      changes: { name: input.name, domain: domainNorm },
    });

    res.status(201).json({ data: inserted.rows[0], requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
