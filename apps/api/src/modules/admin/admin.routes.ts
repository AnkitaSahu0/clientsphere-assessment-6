import crypto from 'node:crypto';
import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { getDb } from '../../db/client.js';
import { Errors } from '../../lib/errors.js';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { writeAuditLog } from '../../lib/audit.js';

export const adminRouter = Router();
adminRouter.use(authenticate);

adminRouter.get('/users', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const users = await db.query(
      `SELECT u.id, u.email, u.full_name, u.role, u.team_id, t.name AS team_name, u.is_active, u.created_at
       FROM users u LEFT JOIN teams t ON t.id = u.team_id
       WHERE u.organization_id = $1
       ORDER BY u.created_at ASC`,
      [req.user!.organizationId]
    );
    const teams = await db.query(
      'SELECT * FROM teams WHERE organization_id = $1 ORDER BY name ASC',
      [req.user!.organizationId]
    );
    res.json({ data: { users: users.rows, teams: teams.rows }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch(
  '/users/:id/role',
  requireRole('crm_admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const schema = z.object({
        role: z.enum(['crm_admin', 'sales_manager', 'sales_rep', 'marketing_user', 'support_user']),
        teamId: z.string().uuid().optional().nullable(),
        isActive: z.boolean().optional(),
      });
      const input = schema.parse(req.body);
      const db = await getDb();
      const updated = await db.query(
        `UPDATE users SET role = $1, team_id = COALESCE($2, team_id), is_active = COALESCE($3, is_active), updated_at = NOW()
         WHERE organization_id = $4 AND id = $5
         RETURNING id, email, full_name, role, team_id, is_active`,
        [input.role, input.teamId ?? null, input.isActive ?? null, req.user!.organizationId, req.params.id]
      );
      if (updated.rows.length === 0) throw Errors.notFound('User');

      await writeAuditLog({
        organizationId: req.user!.organizationId,
        actorUserId: req.user!.userId,
        actorRole: req.user!.role,
        action: 'USER_ROLE_UPDATED',
        entityType: 'user',
        entityId: String(req.params.id),
        requestId: req.requestId,
        changes: input,
      });

      res.json({ data: updated.rows[0], requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get('/policies', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const sharing = await db.query(
      `SELECT sr.*, st.name AS source_team_name, tt.name AS target_team_name
       FROM sharing_rules sr
       LEFT JOIN teams st ON st.id = sr.source_team_id
       JOIN teams tt ON tt.id = sr.target_team_id
       WHERE sr.organization_id = $1`,
      [req.user!.organizationId]
    );
    const fields = await db.query(
      'SELECT * FROM field_policies WHERE organization_id = $1 ORDER BY entity_type, field_name',
      [req.user!.organizationId]
    );
    res.json({ data: { sharingRules: sharing.rows, fieldPolicies: fields.rows }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

adminRouter.post(
  '/sharing-rules',
  requireRole('crm_admin', 'sales_manager'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const schema = z.object({
        entityType: z.enum(['lead', 'contact', 'company', 'opportunity']),
        sourceTeamId: z.string().uuid().optional().nullable(),
        targetTeamId: z.string().uuid(),
        accessLevel: z.enum(['read', 'write']),
      });
      const input = schema.parse(req.body);
      const db = await getDb();
      const inserted = await db.query(
        `INSERT INTO sharing_rules (id, organization_id, entity_type, source_team_id, target_team_id, access_level)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [
          crypto.randomUUID(),
          req.user!.organizationId,
          input.entityType,
          input.sourceTeamId ?? null,
          input.targetTeamId,
          input.accessLevel,
        ]
      );
      res.status(201).json({ data: inserted.rows[0], requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/audit-logs',
  requireRole('crm_admin', 'sales_manager'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const db = await getDb();
      const logs = await db.query(
        `SELECT al.*, u.full_name AS actor_name, u.email AS actor_email
         FROM audit_logs al
         LEFT JOIN users u ON u.id = al.actor_user_id
         WHERE al.organization_id = $1
         ORDER BY al.created_at DESC LIMIT 100`,
        [req.user!.organizationId]
      );
      res.json({ data: logs.rows, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/backup-snapshot',
  requireRole('crm_admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const db = await getDb();
      const orgId = req.user!.organizationId;
      const [companies, contacts, leads, opportunities] = await Promise.all([
        db.query('SELECT * FROM companies WHERE organization_id = $1', [orgId]),
        db.query('SELECT id, first_name, last_name, email, job_title FROM contacts WHERE organization_id = $1', [orgId]),
        db.query('SELECT * FROM leads WHERE organization_id = $1', [orgId]),
        db.query('SELECT * FROM opportunities WHERE organization_id = $1', [orgId]),
      ]);
      res.json({
        data: {
          exportedAt: new Date().toISOString(),
          organizationId: orgId,
          counts: {
            companies: companies.rows.length,
            contacts: contacts.rows.length,
            leads: leads.rows.length,
            opportunities: opportunities.rows.length,
          },
          records: {
            companies: companies.rows,
            contacts: contacts.rows,
            leads: leads.rows,
            opportunities: opportunities.rows,
          },
        },
        requestId: req.requestId,
      });
    } catch (err) {
      next(err);
    }
  }
);
