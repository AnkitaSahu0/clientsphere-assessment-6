import crypto from 'node:crypto';
import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { getDb } from '../../db/client.js';
import { Errors } from '../../lib/errors.js';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { dispatchAutomationEvent, executeAutomationById } from './engine.js';
import { writeAuditLog } from '../../lib/audit.js';

export const automationRouter = Router();
automationRouter.use(authenticate);

const createRuleSchema = z.object({
  name: z.string().min(2).max(160),
  description: z.string().max(500).optional(),
  triggerEvent: z.string().min(2).max(100),
  conditions: z
    .array(
      z.object({
        field: z.string(),
        operator: z.enum(['eq', 'neq', 'gte', 'lte', 'contains']),
        value: z.union([z.string(), z.number(), z.boolean()]),
      })
    )
    .default([]),
  actions: z
    .array(
      z.object({
        type: z.enum(['create_task', 'send_email_sandbox', 'log_activity', 'simulate_failure']),
        title: z.string().optional(),
        priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
        subject: z.string().optional(),
        template: z.string().optional(),
        body: z.string().optional(),
      })
    )
    .min(1),
  delayMs: z.number().int().min(0).max(60000).default(0),
  maxRetries: z.number().int().min(1).max(10).default(3),
  isActive: z.boolean().default(true),
});

automationRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const rules = await db.query(
      'SELECT * FROM automation_rules WHERE organization_id = $1 ORDER BY created_at DESC',
      [req.user!.organizationId]
    );
    res.json({ data: rules.rows, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

automationRouter.post(
  '/',
  requireRole('crm_admin', 'sales_manager', 'marketing_user'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = createRuleSchema.parse(req.body);
      const db = await getDb();
      const user = req.user!;
      const id = crypto.randomUUID();
      const inserted = await db.query(
        `INSERT INTO automation_rules
         (id, organization_id, name, description, trigger_event, conditions, actions, delay_ms, max_retries, is_active, created_by)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10, $11)
         RETURNING *`,
        [
          id,
          user.organizationId,
          input.name.trim(),
          input.description ?? null,
          input.triggerEvent,
          JSON.stringify(input.conditions),
          JSON.stringify(input.actions),
          input.delayMs,
          input.maxRetries,
          input.isActive,
          user.userId,
        ]
      );

      await writeAuditLog({
        organizationId: user.organizationId,
        actorUserId: user.userId,
        actorRole: user.role,
        action: 'AUTOMATION_RULE_CREATED',
        entityType: 'automation_rule',
        entityId: id,
        requestId: req.requestId,
        changes: { name: input.name, triggerEvent: input.triggerEvent },
      });

      res.status(201).json({ data: inserted.rows[0], requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  }
);

automationRouter.patch(
  '/:id/toggle',
  requireRole('crm_admin', 'sales_manager', 'marketing_user'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const db = await getDb();
      const updated = await db.query(
        `UPDATE automation_rules SET is_active = NOT is_active, updated_at = NOW()
         WHERE organization_id = $1 AND id = $2 RETURNING *`,
        [req.user!.organizationId, req.params.id]
      );
      if (updated.rows.length === 0) throw Errors.notFound('Automation rule');
      res.json({ data: updated.rows[0], requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  }
);

automationRouter.get('/runs', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const runs = await db.query(
      `SELECT e.*, r.name AS rule_name
       FROM automation_executions e
       JOIN automation_rules r ON r.id = e.rule_id
       WHERE e.organization_id = $1
       ORDER BY e.created_at DESC LIMIT 50`,
      [req.user!.organizationId]
    );
    const deadLetters = await db.query(
      `SELECT * FROM failed_jobs WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 30`,
      [req.user!.organizationId]
    );
    res.json({
      data: { executions: runs.rows, failedJobs: deadLetters.rows },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});

automationRouter.post('/runs/:executionId/retry', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const execRes = await db.query<{ id: string }>(
      'SELECT id FROM automation_executions WHERE organization_id = $1 AND id = $2',
      [req.user!.organizationId, req.params.executionId]
    );
    if (execRes.rows.length === 0) throw Errors.notFound('Automation execution');

    const result = await executeAutomationById(String(req.params.executionId));
    if (result.status === 'succeeded') {
      await db.query(
        'UPDATE failed_jobs SET resolved_at = NOW() WHERE organization_id = $1 AND execution_id = $2',
        [req.user!.organizationId, req.params.executionId]
      );
    }
    res.json({ data: result, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

automationRouter.post('/test-trigger', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      triggerEvent: z.string(),
      entityType: z.enum(['lead', 'contact', 'company', 'opportunity']).default('lead'),
      entityId: z.string().uuid().optional(),
      eventId: z.string().optional(),
      depth: z.number().int().min(0).max(10).default(0),
      visitedRules: z.array(z.string()).default([]),
      payload: z.record(z.unknown()).default({}),
    });
    const input = schema.parse(req.body);
    const result = await dispatchAutomationEvent({
      organizationId: req.user!.organizationId,
      triggerEvent: input.triggerEvent,
      entityType: input.entityType,
      entityId: input.entityId ?? crypto.randomUUID(),
      actorUserId: req.user!.userId,
      eventId: input.eventId ?? `manual:${crypto.randomUUID()}`,
      depth: input.depth,
      visitedRules: input.visitedRules,
      payload: input.payload,
    });
    res.json({ data: result, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
