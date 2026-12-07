import crypto from 'node:crypto';
import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { getDb } from '../../db/client.js';
import { Errors } from '../../lib/errors.js';
import { authenticate } from '../../middleware/auth.js';

export const activitiesRouter = Router();

const createActivitySchema = z.object({
  entityType: z.enum(['lead', 'contact', 'company', 'opportunity']),
  entityId: z.string().uuid(),
  activityType: z.enum(['call', 'email', 'meeting', 'note', 'followup']),
  subject: z.string().min(2).max(200),
  body: z.string().max(4000).optional().nullable(),
  durationSeconds: z.number().int().nonnegative().optional().nullable(),
});

const createTaskSchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().max(2000).optional().nullable(),
  entityType: z.enum(['lead', 'contact', 'company', 'opportunity']).optional().nullable(),
  entityId: z.string().uuid().optional().nullable(),
  assignedTo: z.string().uuid().optional().nullable(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  dueAt: z.string().optional().nullable(),
});

const updateTaskSchema = z.object({
  status: z.enum(['open', 'in_progress', 'completed', 'cancelled']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  title: z.string().min(2).max(200).optional(),
});

activitiesRouter.get('/activities', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const user = req.user!;
    const entityType = typeof req.query.entityType === 'string' ? req.query.entityType : null;
    const entityId = typeof req.query.entityId === 'string' ? req.query.entityId : null;

    const conditions = ['a.organization_id = $1'];
    const params: unknown[] = [user.organizationId];
    let idx = 2;
    if (entityType) {
      conditions.push(`a.entity_type = $${idx++}`);
      params.push(entityType);
    }
    if (entityId) {
      conditions.push(`a.entity_id = $${idx++}`);
      params.push(entityId);
    }

    const rows = await db.query(
      `SELECT a.*, u.full_name AS created_by_name
       FROM activities a LEFT JOIN users u ON u.id = a.created_by
       WHERE ${conditions.join(' AND ')}
       ORDER BY a.occurred_at DESC LIMIT 100`,
      params
    );
    res.json({ data: rows.rows, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

activitiesRouter.post('/activities', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = createActivitySchema.parse(req.body);
    const db = await getDb();
    const user = req.user!;
    const inserted = await db.query(
      `INSERT INTO activities (id, organization_id, entity_type, entity_id, activity_type, subject, body, duration_seconds, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        crypto.randomUUID(),
        user.organizationId,
        input.entityType,
        input.entityId,
        input.activityType,
        input.subject.trim(),
        input.body ?? null,
        input.durationSeconds ?? null,
        user.userId,
      ]
    );
    res.status(201).json({ data: inserted.rows[0], requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

activitiesRouter.get('/tasks', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const user = req.user!;
    const status = typeof req.query.status === 'string' ? req.query.status : null;
    const params: unknown[] = [user.organizationId];
    let extra = '';
    if (status) {
      extra = ' AND t.status = $2';
      params.push(status);
    }
    const rows = await db.query(
      `SELECT t.*, u.full_name AS assigned_to_name
       FROM tasks t LEFT JOIN users u ON u.id = t.assigned_to
       WHERE t.organization_id = $1${extra}
       ORDER BY CASE t.status WHEN 'open' THEN 1 WHEN 'in_progress' THEN 2 ELSE 3 END, t.due_at ASC NULLS LAST
       LIMIT 100`,
      params
    );
    res.json({ data: rows.rows, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

activitiesRouter.post('/tasks', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = createTaskSchema.parse(req.body);
    const db = await getDb();
    const user = req.user!;
    const inserted = await db.query(
      `INSERT INTO tasks (id, organization_id, assigned_to, created_by, entity_type, entity_id, title, description, priority, due_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        crypto.randomUUID(),
        user.organizationId,
        input.assignedTo ?? user.userId,
        user.userId,
        input.entityType ?? null,
        input.entityId ?? null,
        input.title.trim(),
        input.description ?? null,
        input.priority,
        input.dueAt ?? null,
      ]
    );
    res.status(201).json({ data: inserted.rows[0], requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

activitiesRouter.patch('/tasks/:id', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = updateTaskSchema.parse(req.body);
    const db = await getDb();
    const user = req.user!;
    const updated = await db.query(
      `UPDATE tasks SET
        status = COALESCE($1, status),
        priority = COALESCE($2, priority),
        title = COALESCE($3, title),
        completed_at = CASE WHEN $1 = 'completed' THEN NOW() ELSE completed_at END,
        version = version + 1,
        updated_at = NOW()
       WHERE organization_id = $4 AND id = $5
       RETURNING *`,
      [input.status ?? null, input.priority ?? null, input.title ?? null, user.organizationId, req.params.id]
    );
    if (updated.rows.length === 0) throw Errors.notFound('Task');
    res.json({ data: updated.rows[0], requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
