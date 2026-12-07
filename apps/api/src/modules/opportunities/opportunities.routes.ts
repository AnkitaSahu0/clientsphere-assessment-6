import crypto from 'node:crypto';
import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { getDb } from '../../db/client.js';
import { Errors } from '../../lib/errors.js';
import { applyFieldPolicies, authenticate, canAccessRecord } from '../../middleware/auth.js';
import { writeAuditLog } from '../../lib/audit.js';
import { dispatchAutomationEvent } from '../automation/engine.js';
import { cache } from '../../lib/cache.js';

export const opportunitiesRouter = Router();
opportunitiesRouter.use(authenticate);

const createOppSchema = z.object({
  title: z.string().min(2).max(200),
  companyId: z.string().uuid(),
  primaryContactId: z.string().uuid().optional().nullable(),
  pipelineId: z.string().uuid().optional(),
  stageId: z.string().uuid().optional(),
  amount: z.number().nonnegative().default(0),
  currency: z.string().length(3).default('USD'),
  expectedCloseDate: z.string().optional().nullable(),
  internalMarginPct: z.number().min(0).max(100).optional(),
});

const stageMoveSchema = z.object({
  stageId: z.string().uuid(),
  version: z.number().int().positive().optional(),
  lossReason: z.string().max(300).optional().nullable(),
});

const addTeamMemberSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(['lead_owner', 'co_seller', 'solutions_engineer', 'executive_sponsor']).default('co_seller'),
  splitPct: z.number().min(0).max(100),
  canEdit: z.boolean().default(true),
});

opportunitiesRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const user = req.user!;
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50)));
    const offset = (page - 1) * limit;

    // Enforce visibility rules: reps see owned, team-collaborated, or shared-team deals
    const params: unknown[] = [user.organizationId];
    let visibilitySql = 'TRUE';
    if (user.role === 'sales_rep') {
      visibilitySql = `(
        o.owner_id = $2
        OR EXISTS (SELECT 1 FROM opportunity_team_members otm WHERE otm.opportunity_id = o.id AND otm.user_id = $2)
        OR EXISTS (SELECT 1 FROM sharing_rules sr WHERE sr.organization_id = o.organization_id AND sr.entity_type = 'opportunity' AND (sr.source_team_id = o.team_id OR sr.source_team_id IS NULL) AND sr.target_team_id = $3)
      )`;
      params.push(user.userId, user.teamId ?? '00000000-0000-0000-0000-000000000000');
    }

    const countRes = await db.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM opportunities o WHERE o.organization_id = $1 AND ${visibilitySql}`,
      params
    );

    const rowsRes = await db.query<Record<string, unknown>>(
      `SELECT o.*, co.name AS company_name,
              ps.name AS stage_name, ps.position AS stage_position, ps.probability, ps.is_won, ps.is_lost,
              u.full_name AS owner_name,
              ct.first_name || ' ' || ct.last_name AS primary_contact_name,
              COALESCE(
                (SELECT json_agg(json_build_object(
                  'user_id', otm.user_id,
                  'full_name', tu.full_name,
                  'role', otm.role,
                  'split_pct', otm.split_pct,
                  'can_edit', otm.can_edit
                ))
                FROM opportunity_team_members otm
                JOIN users tu ON tu.id = otm.user_id
                WHERE otm.opportunity_id = o.id),
                '[]'::json
              ) AS team_members
       FROM opportunities o
       JOIN companies co ON co.id = o.company_id
       JOIN pipeline_stages ps ON ps.id = o.stage_id
       JOIN users u ON u.id = o.owner_id
       LEFT JOIN contacts ct ON ct.id = o.primary_contact_id
       WHERE o.organization_id = $1 AND ${visibilitySql}
       ORDER BY ps.position ASC, o.amount DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    );

    const sanitized = await Promise.all(
      rowsRes.rows.map((row) =>
        applyFieldPolicies({
          user,
          entityType: 'opportunity',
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

opportunitiesRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const user = req.user!;
    const oppRes = await db.query<Record<string, unknown>>(
      `SELECT o.*, co.name AS company_name,
              ps.name AS stage_name, ps.probability, ps.is_won, ps.is_lost,
              u.full_name AS owner_name,
              ct.first_name || ' ' || ct.last_name AS primary_contact_name
       FROM opportunities o
       JOIN companies co ON co.id = o.company_id
       JOIN pipeline_stages ps ON ps.id = o.stage_id
       JOIN users u ON u.id = o.owner_id
       LEFT JOIN contacts ct ON ct.id = o.primary_contact_id
       WHERE o.organization_id = $1 AND o.id = $2`,
      [user.organizationId, req.params.id]
    );
    if (oppRes.rows.length === 0) throw Errors.notFound('Opportunity');

    const opp = oppRes.rows[0];
    const allowed = await canAccessRecord({
      user,
      entityType: 'opportunity',
      recordId: String(opp.id),
      ownerId: String(opp.owner_id),
      teamId: (opp.team_id as string | null) ?? null,
      mode: 'read',
    });
    if (!allowed) throw Errors.forbidden();

    const sanitized = await applyFieldPolicies({
      user,
      entityType: 'opportunity',
      record: opp,
      auditRead: true,
      requestId: req.requestId,
    });

    const teamMembers = await db.query(
      `SELECT otm.*, u.full_name, u.email, u.role AS user_role
       FROM opportunity_team_members otm
       JOIN users u ON u.id = otm.user_id
       WHERE otm.opportunity_id = $1
       ORDER BY otm.split_pct DESC`,
      [opp.id]
    );

    const activities = await db.query(
      `SELECT a.*, u.full_name AS created_by_name
       FROM activities a LEFT JOIN users u ON u.id = a.created_by
       WHERE a.organization_id = $1 AND a.entity_type = 'opportunity' AND a.entity_id = $2
       ORDER BY a.occurred_at DESC`,
      [user.organizationId, opp.id]
    );

    const tasks = await db.query(
      `SELECT t.*, u.full_name AS assigned_to_name
       FROM tasks t LEFT JOIN users u ON u.id = t.assigned_to
       WHERE t.organization_id = $1 AND t.entity_type = 'opportunity' AND t.entity_id = $2
       ORDER BY t.due_at ASC NULLS LAST`,
      [user.organizationId, opp.id]
    );

    const auditHistory = await db.query(
      `SELECT al.*, u.full_name AS actor_name
       FROM audit_logs al LEFT JOIN users u ON u.id = al.actor_user_id
       WHERE al.organization_id = $1 AND al.entity_type = 'opportunity' AND al.entity_id = $2
       ORDER BY al.created_at DESC LIMIT 30`,
      [user.organizationId, String(opp.id)]
    );

    res.json({
      data: {
        ...sanitized,
        team_members: teamMembers.rows,
        activities: activities.rows,
        tasks: tasks.rows,
        audit_history: auditHistory.rows,
      },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});

opportunitiesRouter.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = createOppSchema.parse(req.body);
    const db = await getDb();
    const user = req.user!;

    if (user.role === 'marketing_user' || user.role === 'support_user') {
      throw Errors.forbidden('Your role cannot create opportunities');
    }

    const opp = await db.withTransaction(async (tx) => {
      let pipelineId = input.pipelineId;
      let stageId = input.stageId;

      if (!pipelineId || !stageId) {
        const defaultStage = await tx.query<{ pipeline_id: string; stage_id: string }>(
          `SELECT p.id AS pipeline_id, s.id AS stage_id
           FROM pipelines p JOIN pipeline_stages s ON s.pipeline_id = p.id
           WHERE p.organization_id = $1
           ORDER BY p.is_default DESC, s.position ASC LIMIT 1`,
          [user.organizationId]
        );
        if (defaultStage.rows.length === 0) {
          throw Errors.badRequest('No pipeline stages configured');
        }
        pipelineId = pipelineId ?? defaultStage.rows[0].pipeline_id;
        stageId = stageId ?? defaultStage.rows[0].stage_id;
      }

      const id = crypto.randomUUID();
      const inserted = await tx.query<Record<string, unknown>>(
        `INSERT INTO opportunities
         (id, organization_id, company_id, primary_contact_id, pipeline_id, stage_id, owner_id, team_id, title, amount, currency, expected_close_date, internal_margin_pct)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING *`,
        [
          id,
          user.organizationId,
          input.companyId,
          input.primaryContactId ?? null,
          pipelineId,
          stageId,
          user.userId,
          user.teamId,
          input.title.trim(),
          input.amount,
          input.currency.toUpperCase(),
          input.expectedCloseDate ?? null,
          input.internalMarginPct ?? 28.0,
        ]
      );

      await tx.query(
        `INSERT INTO opportunity_team_members (id, organization_id, opportunity_id, user_id, role, split_pct, can_edit)
         VALUES ($1, $2, $3, $4, 'lead_owner', 100, TRUE)`,
        [crypto.randomUUID(), user.organizationId, id, user.userId]
      );

      await writeAuditLog(
        {
          organizationId: user.organizationId,
          actorUserId: user.userId,
          actorRole: user.role,
          action: 'OPPORTUNITY_CREATED',
          entityType: 'opportunity',
          entityId: id,
          requestId: req.requestId,
          changes: { title: input.title, amount: input.amount },
        },
        tx
      );

      return inserted.rows[0];
    });

    await cache.invalidatePrefix(`analytics:${user.organizationId}`);
    res.status(201).json({ data: opp, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

opportunitiesRouter.patch('/:id/stage', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = stageMoveSchema.parse(req.body);
    const db = await getDb();
    const user = req.user!;

    const result = await db.withTransaction(async (tx) => {
      const oppRes = await tx.query<{
        id: string;
        owner_id: string;
        team_id: string | null;
        pipeline_id: string;
        stage_id: string;
        version: number;
        title: string;
      }>('SELECT * FROM opportunities WHERE organization_id = $1 AND id = $2', [
        user.organizationId,
        req.params.id,
      ]);
      if (oppRes.rows.length === 0) throw Errors.notFound('Opportunity');
      const opp = oppRes.rows[0];

      const allowed = await canAccessRecord({
        user,
        entityType: 'opportunity',
        recordId: opp.id,
        ownerId: opp.owner_id,
        teamId: opp.team_id,
        mode: 'write',
      });
      if (!allowed) throw Errors.forbidden();

      if (input.version !== undefined && input.version !== opp.version) {
        throw Errors.conflict('Opportunity stage changed concurrently; please refresh', {
          expectedVersion: opp.version,
          providedVersion: input.version,
        });
      }

      const targetStageRes = await tx.query<{
        id: string;
        pipeline_id: string;
        name: string;
        is_won: boolean;
        is_lost: boolean;
      }>('SELECT id, pipeline_id, name, is_won, is_lost FROM pipeline_stages WHERE id = $1', [
        input.stageId,
      ]);
      if (targetStageRes.rows.length === 0) throw Errors.notFound('Pipeline stage');
      const targetStage = targetStageRes.rows[0];

      if (targetStage.pipeline_id !== opp.pipeline_id) {
        throw Errors.badRequest('Target stage does not belong to opportunity pipeline');
      }

      const currentStageRes = await tx.query<{ is_won: boolean; is_lost: boolean; name: string }>(
        'SELECT is_won, is_lost, name FROM pipeline_stages WHERE id = $1',
        [opp.stage_id]
      );
      const currentStage = currentStageRes.rows[0];

      // Prevent reopening closed opportunities unless crm_admin or sales_manager
      if (
        (currentStage?.is_won || currentStage?.is_lost) &&
        !['crm_admin', 'sales_manager'].includes(user.role)
      ) {
        throw Errors.forbidden('Only managers or admins can transition a closed opportunity');
      }

      const isClosed = targetStage.is_won || targetStage.is_lost;
      const updated = await tx.query<Record<string, unknown>>(
        `UPDATE opportunities SET
          stage_id = $1,
          loss_reason = CASE WHEN $2 THEN $3 ELSE loss_reason END,
          closed_at = CASE WHEN $4 THEN NOW() ELSE NULL END,
          version = version + 1,
          updated_at = NOW()
         WHERE id = $5 AND version = $6
         RETURNING *`,
        [
          targetStage.id,
          targetStage.is_lost,
          input.lossReason ?? null,
          isClosed,
          opp.id,
          opp.version,
        ]
      );

      if (updated.rows.length === 0) {
        throw Errors.conflict('Concurrent stage transition detected');
      }

      await tx.query(
        `INSERT INTO activities (id, organization_id, entity_type, entity_id, activity_type, subject, body, created_by)
         VALUES ($1, $2, 'opportunity', $3, 'stage_change', $4, $5, $6)`,
        [
          crypto.randomUUID(),
          user.organizationId,
          opp.id,
          `Stage moved: ${currentStage?.name} -> ${targetStage.name}`,
          input.lossReason ? `Reason: ${input.lossReason}` : null,
          user.userId,
        ]
      );

      await writeAuditLog(
        {
          organizationId: user.organizationId,
          actorUserId: user.userId,
          actorRole: user.role,
          action: 'OPPORTUNITY_STAGE_CHANGED',
          entityType: 'opportunity',
          entityId: opp.id,
          requestId: req.requestId,
          changes: { fromStage: currentStage?.name, toStage: targetStage.name },
        },
        tx
      );

      return { updated: updated.rows[0], stageName: targetStage.name };
    });

    await cache.invalidatePrefix(`analytics:${user.organizationId}`);
    await dispatchAutomationEvent({
      organizationId: user.organizationId,
      triggerEvent: 'opportunity.stage_changed',
      entityType: 'opportunity',
      entityId: String(result.updated.id),
      actorUserId: user.userId,
      eventId: `opp.stage:${result.updated.id}:${result.updated.version}`,
      payload: { ...result.updated, stage_name: result.stageName },
    });

    res.json({ data: result.updated, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

// Many-to-Many Opportunity Team Collaborators (validates split_pct <= 100!)
opportunitiesRouter.post('/:id/team', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = addTeamMemberSchema.parse(req.body);
    const db = await getDb();
    const user = req.user!;

    const result = await db.withTransaction(async (tx) => {
      const oppRes = await tx.query<{ id: string; owner_id: string; team_id: string | null }>(
        'SELECT id, owner_id, team_id FROM opportunities WHERE organization_id = $1 AND id = $2',
        [user.organizationId, req.params.id]
      );
      if (oppRes.rows.length === 0) throw Errors.notFound('Opportunity');
      const opp = oppRes.rows[0];

      const allowed = await canAccessRecord({
        user,
        entityType: 'opportunity',
        recordId: opp.id,
        ownerId: opp.owner_id,
        teamId: opp.team_id,
        mode: 'write',
      });
      if (!allowed) throw Errors.forbidden();

      const otherSplits = await tx.query<{ total: string }>(
        `SELECT COALESCE(SUM(split_pct), 0)::text AS total
         FROM opportunity_team_members
         WHERE opportunity_id = $1 AND user_id != $2`,
        [opp.id, input.userId]
      );
      const projectedTotal = Number(otherSplits.rows[0]?.total ?? 0) + input.splitPct;
      if (projectedTotal > 100) {
        throw Errors.unprocessable(
          `Total opportunity split percentage (${projectedTotal}%) cannot exceed 100%`
        );
      }

      const saved = await tx.query(
        `INSERT INTO opportunity_team_members (id, organization_id, opportunity_id, user_id, role, split_pct, can_edit)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (opportunity_id, user_id) DO UPDATE
           SET role = EXCLUDED.role, split_pct = EXCLUDED.split_pct, can_edit = EXCLUDED.can_edit
         RETURNING *`,
        [
          crypto.randomUUID(),
          user.organizationId,
          opp.id,
          input.userId,
          input.role,
          input.splitPct,
          input.canEdit,
        ]
      );

      await writeAuditLog(
        {
          organizationId: user.organizationId,
          actorUserId: user.userId,
          actorRole: user.role,
          action: 'OPPORTUNITY_TEAM_UPDATED',
          entityType: 'opportunity',
          entityId: opp.id,
          requestId: req.requestId,
          changes: input,
        },
        tx
      );

      return saved.rows[0];
    });

    res.status(201).json({ data: result, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

opportunitiesRouter.delete('/:id/team/:userId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const user = req.user!;
    const del = await db.query(
      'DELETE FROM opportunity_team_members WHERE organization_id = $1 AND opportunity_id = $2 AND user_id = $3 RETURNING id',
      [user.organizationId, req.params.id, req.params.userId]
    );
    if (del.rows.length === 0) throw Errors.notFound('Opportunity team member');
    res.json({ data: { removed: true }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
