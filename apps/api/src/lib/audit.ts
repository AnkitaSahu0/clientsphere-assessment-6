import crypto from 'node:crypto';
import { DbClient, getDb } from '../db/client.js';

export interface AuditEntry {
  organizationId: string;
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  requestId?: string | null;
  changes?: Record<string, unknown>;
  ipAddress?: string | null;
}

export async function writeAuditLog(entry: AuditEntry, dbClient?: DbClient): Promise<void> {
  const db = dbClient ?? (await getDb());
  await db.query(
    `INSERT INTO audit_logs (id, organization_id, actor_user_id, actor_role, action, entity_type, entity_id, request_id, changes, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)`,
    [
      crypto.randomUUID(),
      entry.organizationId,
      entry.actorUserId ?? null,
      entry.actorRole ?? null,
      entry.action,
      entry.entityType,
      entry.entityId ?? null,
      entry.requestId ?? null,
      JSON.stringify(entry.changes ?? {}),
      entry.ipAddress ?? null,
    ]
  );
}
