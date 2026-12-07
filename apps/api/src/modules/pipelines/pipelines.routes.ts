import { Router, Request, Response, NextFunction } from 'express';
import { getDb } from '../../db/client.js';
import { authenticate } from '../../middleware/auth.js';

export const pipelinesRouter = Router();
pipelinesRouter.use(authenticate);

pipelinesRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const user = req.user!;
    const pipelines = await db.query(
      `SELECT p.*,
         COALESCE(
           (SELECT json_agg(json_build_object(
             'id', s.id,
             'name', s.name,
             'position', s.position,
             'probability', s.probability,
             'is_won', s.is_won,
             'is_lost', s.is_lost
           ) ORDER BY s.position ASC)
           FROM pipeline_stages s WHERE s.pipeline_id = p.id),
           '[]'::json
         ) AS stages
       FROM pipelines p
       WHERE p.organization_id = $1
       ORDER BY p.is_default DESC, p.created_at ASC`,
      [user.organizationId]
    );
    res.json({ data: pipelines.rows, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
