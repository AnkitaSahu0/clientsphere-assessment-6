import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Errors } from '../lib/errors.js';
import { getDb } from '../db/client.js';
import { writeAuditLog } from '../lib/audit.js';

export type UserRole =
  | 'crm_admin'
  | 'sales_manager'
  | 'sales_rep'
  | 'marketing_user'
  | 'support_user';

export interface AuthUser {
  userId: string;
  organizationId: string;
  teamId: string | null;
  email: string;
  fullName: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.header('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    next(Errors.unauthorized('Missing Bearer access token'));
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, env.jwtAccessSecret) as AuthUser;
    req.user = decoded;
    next();
  } catch {
    next(Errors.unauthorized('Invalid or expired access token'));
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(Errors.unauthorized());
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(Errors.forbidden(`Role '${req.user.role}' is not authorized for this action`));
      return;
    }
    next();
  };
}

export async function canAccessRecord(params: {
  user: AuthUser;
  entityType: 'lead' | 'contact' | 'company' | 'opportunity';
  recordId: string;
  ownerId: string | null;
  teamId: string | null;
  mode: 'read' | 'write';
}): Promise<boolean> {
  const { user, entityType, recordId, ownerId, teamId, mode } = params;

  if (user.role === 'crm_admin') return true;

  if (user.role === 'marketing_user') {
    if (entityType === 'lead') return true;
    return mode === 'read';
  }

  if (user.role === 'support_user') {
    if (entityType === 'contact' || entityType === 'company') return true;
    return mode === 'read';
  }

  if (user.role === 'sales_manager') {
    if (!teamId || teamId === user.teamId) return true;
  }

  if (ownerId && ownerId === user.userId) return true;

  const db = await getDb();

  // Check collaborative Opportunity Team Membership
  if (entityType === 'opportunity') {
    const collab = await db.query<{ can_edit: boolean }>(
      `SELECT can_edit FROM opportunity_team_members
       WHERE organization_id = $1 AND opportunity_id = $2 AND user_id = $3`,
      [user.organizationId, recordId, user.userId]
    );
    if (collab.rows.length > 0) {
      return mode === 'read' ? true : collab.rows[0].can_edit;
    }
  }

  // Check Team Sharing Rules
  if (teamId && user.teamId) {
    const shared = await db.query<{ access_level: 'read' | 'write' }>(
      `SELECT access_level FROM sharing_rules
       WHERE organization_id = $1 AND entity_type = $2
         AND (source_team_id = $3 OR source_team_id IS NULL)
         AND target_team_id = $4`,
      [user.organizationId, entityType, teamId, user.teamId]
    );
    for (const rule of shared.rows) {
      if (mode === 'read' || rule.access_level === 'write') {
        return true;
      }
    }
  }

  return false;
}

export async function applyFieldPolicies<T extends Record<string, unknown>>(params: {
  user: AuthUser;
  entityType: 'contact' | 'opportunity';
  record: T;
  auditRead?: boolean;
  requestId?: string;
}): Promise<T> {
  const { user, entityType, record, auditRead, requestId } = params;
  const db = await getDb();

  const policies = await db.query<{
    field_name: string;
    allowed_roles: UserRole[];
    mask_style: 'redact' | 'mask_last4' | 'omit';
  }>(
    'SELECT field_name, allowed_roles, mask_style FROM field_policies WHERE organization_id = $1 AND entity_type = $2',
    [user.organizationId, entityType]
  );

  const clone = { ...record } as Record<string, unknown>;
  const accessedSensitiveFields: string[] = [];

  for (const policy of policies.rows) {
    if (!(policy.field_name in clone)) continue;
    const rawVal = clone[policy.field_name];
    if (rawVal === null || rawVal === undefined || rawVal === '') continue;

    if (policy.allowed_roles.includes(user.role)) {
      accessedSensitiveFields.push(policy.field_name);
    } else if (policy.mask_style === 'omit') {
      delete clone[policy.field_name];
    } else if (policy.mask_style === 'mask_last4') {
      const s = String(rawVal);
      clone[policy.field_name] = s.length > 4 ? `***-***-${s.slice(-4)}` : '****';
    } else {
      clone[policy.field_name] = '[RESTRICTED]';
    }
  }

  if (auditRead && accessedSensitiveFields.length > 0) {
    await writeAuditLog({
      organizationId: user.organizationId,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'SENSITIVE_FIELD_READ',
      entityType,
      entityId: String(record.id ?? ''),
      requestId: requestId ?? null,
      changes: { fields: accessedSensitiveFields },
    });
  }

  return clone as T;
}
