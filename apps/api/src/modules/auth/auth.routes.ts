import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { getDb } from '../../db/client.js';
import { env } from '../../config/env.js';
import { Errors } from '../../lib/errors.js';
import { authenticate, AuthUser, UserRole } from '../../middleware/auth.js';
import { writeAuditLog } from '../../lib/audit.js';
import { SEED_IDS } from '../../db/seed.js';

export const authRouter = Router();

const registerSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  organizationName: z.string().min(2).max(120).optional(),
  role: z.enum(['sales_rep', 'sales_manager', 'marketing_user', 'support_user']).default('sales_rep'),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function signAccessToken(user: AuthUser): string {
  return jwt.sign(user, env.jwtAccessSecret, {
    expiresIn: env.jwtAccessTtl as jwt.SignOptions['expiresIn'],
  });
}

async function issueTokenPair(user: AuthUser, existingFamilyId?: string) {
  const db = await getDb();
  const accessToken = signAccessToken(user);
  const rawRefresh = `${crypto.randomUUID()}.${crypto.randomBytes(32).toString('hex')}`;
  const tokenHash = hashToken(rawRefresh);
  const familyId = existingFamilyId ?? crypto.randomUUID();

  await db.query(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, family_id, expires_at)
     VALUES ($1, $2, $3, $4, NOW() + ($5 || ' days')::interval)`,
    [crypto.randomUUID(), user.userId, tokenHash, familyId, String(env.jwtRefreshTtlDays)]
  );

  return { accessToken, refreshToken: rawRefresh };
}

authRouter.post('/register', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = registerSchema.parse(req.body);
    const db = await getDb();
    const emailNorm = input.email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(input.password, 10);

    const result = await db.withTransaction(async (tx) => {
      let orgId = SEED_IDS.orgId;
      let teamId: string | null = SEED_IDS.teams.naSales;
      let assignedRole: UserRole = input.role;

      if (input.organizationName) {
        orgId = crypto.randomUUID();
        const slug = `${input.organizationName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${orgId.slice(0, 6)}`;
        await tx.query(
          'INSERT INTO organizations (id, name, slug, plan) VALUES ($1, $2, $3, $4)',
          [orgId, input.organizationName.trim(), slug, 'enterprise']
        );
        teamId = crypto.randomUUID();
        await tx.query(
          'INSERT INTO teams (id, organization_id, name, region) VALUES ($1, $2, $3, $4)',
          [teamId, orgId, 'Core Revenue Team', 'Global']
        );
        const pipelineId = crypto.randomUUID();
        await tx.query(
          'INSERT INTO pipelines (id, organization_id, name, is_default) VALUES ($1, $2, $3, TRUE)',
          [pipelineId, orgId, 'Default Sales Pipeline']
        );
        const defaultStages = [
          ['Qualification', 1, 20, false, false],
          ['Discovery', 2, 40, false, false],
          ['Proposal', 3, 65, false, false],
          ['Closed Won', 4, 100, true, false],
          ['Closed Lost', 5, 0, false, true],
        ] as const;
        for (const [name, pos, prob, won, lost] of defaultStages) {
          await tx.query(
            'INSERT INTO pipeline_stages (id, pipeline_id, name, position, probability, is_won, is_lost) VALUES ($1, $2, $3, $4, $5, $6, $7)',
            [crypto.randomUUID(), pipelineId, name, pos, prob, won, lost]
          );
        }
        assignedRole = 'crm_admin';
      } else {
        const existingOrg = await tx.query<{ id: string }>(
          'SELECT id FROM organizations WHERE id = $1',
          [orgId]
        );
        if (existingOrg.rows.length === 0) {
          throw Errors.badRequest('Default organization not seeded; supply organizationName to create one');
        }
        const existingUser = await tx.query<{ id: string }>(
          'SELECT id FROM users WHERE organization_id = $1 AND email_normalized = $2',
          [orgId, emailNorm]
        );
        if (existingUser.rows.length > 0) {
          throw Errors.conflict('An account with this email already exists');
        }
      }

      const userId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO users (id, organization_id, team_id, email, email_normalized, full_name, password_hash, role)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [userId, orgId, teamId, input.email.trim(), emailNorm, input.fullName.trim(), passwordHash, assignedRole]
      );

      await writeAuditLog(
        {
          organizationId: orgId,
          actorUserId: userId,
          actorRole: assignedRole,
          action: 'USER_REGISTERED',
          entityType: 'user',
          entityId: userId,
          requestId: req.requestId,
        },
        tx
      );

      return {
        userId,
        organizationId: orgId,
        teamId,
        email: input.email.trim(),
        fullName: input.fullName.trim(),
        role: assignedRole,
      } satisfies AuthUser;
    });

    const tokens = await issueTokenPair(result);
    res.status(201).json({
      data: { user: result, ...tokens },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = loginSchema.parse(req.body);
    const db = await getDb();
    const emailNorm = input.email.trim().toLowerCase();

    const userRes = await db.query<{
      id: string;
      organization_id: string;
      team_id: string | null;
      email: string;
      full_name: string;
      password_hash: string;
      role: UserRole;
      is_active: boolean;
    }>(
      `SELECT id, organization_id, team_id, email, full_name, password_hash, role, is_active
       FROM users WHERE email_normalized = $1 LIMIT 1`,
      [emailNorm]
    );

    if (userRes.rows.length === 0) {
      throw Errors.unauthorized('Invalid email or password');
    }

    const row = userRes.rows[0];
    if (!row.is_active) {
      throw Errors.forbidden('User account is deactivated');
    }

    const valid = await bcrypt.compare(input.password, row.password_hash);
    if (!valid) {
      throw Errors.unauthorized('Invalid email or password');
    }

    const authUser: AuthUser = {
      userId: row.id,
      organizationId: row.organization_id,
      teamId: row.team_id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
    };

    const tokens = await issueTokenPair(authUser);
    await writeAuditLog({
      organizationId: row.organization_id,
      actorUserId: row.id,
      actorRole: row.role,
      action: 'USER_LOGIN',
      entityType: 'user',
      entityId: row.id,
      requestId: req.requestId,
      ipAddress: req.ip,
    });

    res.json({
      data: { user: authUser, ...tokens },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);
    const db = await getDb();
    const tokenHash = hashToken(refreshToken);

    const tokenRes = await db.query<{
      id: string;
      user_id: string;
      family_id: string;
      expires_at: string;
      revoked_at: string | null;
    }>('SELECT id, user_id, family_id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = $1', [
      tokenHash,
    ]);

    if (tokenRes.rows.length === 0) {
      throw Errors.unauthorized('Invalid refresh token');
    }

    const existing = tokenRes.rows[0];
    if (existing.revoked_at) {
      // Token reuse detected — revoke entire token family
      await db.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE family_id = $1 AND revoked_at IS NULL', [
        existing.family_id,
      ]);
      throw Errors.unauthorized('Refresh token was revoked; please sign in again');
    }

    if (new Date(existing.expires_at).getTime() < Date.now()) {
      throw Errors.unauthorized('Refresh token expired');
    }

    await db.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1', [existing.id]);

    const userRes = await db.query<{
      id: string;
      organization_id: string;
      team_id: string | null;
      email: string;
      full_name: string;
      role: UserRole;
      is_active: boolean;
    }>(
      'SELECT id, organization_id, team_id, email, full_name, role, is_active FROM users WHERE id = $1',
      [existing.user_id]
    );

    if (userRes.rows.length === 0 || !userRes.rows[0].is_active) {
      throw Errors.unauthorized('Account unavailable');
    }

    const u = userRes.rows[0];
    const authUser: AuthUser = {
      userId: u.id,
      organizationId: u.organization_id,
      teamId: u.team_id,
      email: u.email,
      fullName: u.full_name,
      role: u.role,
    };

    const tokens = await issueTokenPair(authUser, existing.family_id);
    res.json({ data: { user: authUser, ...tokens }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = refreshSchema.safeParse(req.body);
    if (parsed.success) {
      const db = await getDb();
      await db.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1', [
        hashToken(parsed.data.refreshToken),
      ]);
    }
    res.json({ data: { loggedOut: true }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const userRes = await db.query<{
      id: string;
      organization_id: string;
      team_id: string | null;
      email: string;
      full_name: string;
      role: UserRole;
      org_name: string;
      team_name: string | null;
    }>(
      `SELECT u.id, u.organization_id, u.team_id, u.email, u.full_name, u.role,
              o.name AS org_name, t.name AS team_name
       FROM users u
       JOIN organizations o ON o.id = u.organization_id
       LEFT JOIN teams t ON t.id = u.team_id
       WHERE u.id = $1`,
      [req.user!.userId]
    );
    if (userRes.rows.length === 0) {
      throw Errors.notFound('User');
    }
    res.json({ data: userRes.rows[0], requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
