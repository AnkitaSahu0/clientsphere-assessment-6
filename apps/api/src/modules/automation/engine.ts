import crypto from 'node:crypto';
import { Queue } from 'bullmq';
import { getDb } from '../../db/client.js';
import { env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';
import { metrics } from '../../lib/metrics.js';

export const MAX_AUTOMATION_DEPTH = 3;

export interface AutomationCondition {
  field: string;
  operator: 'eq' | 'neq' | 'gte' | 'lte' | 'contains';
  value: string | number | boolean;
}

export interface AutomationAction {
  type: 'create_task' | 'send_email_sandbox' | 'log_activity' | 'simulate_failure';
  title?: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  subject?: string;
  template?: string;
  body?: string;
}

export interface AutomationEvent {
  organizationId: string;
  triggerEvent: string;
  entityType: 'lead' | 'contact' | 'company' | 'opportunity';
  entityId: string;
  actorUserId?: string | null;
  eventId: string;
  correlationId?: string;
  depth?: number;
  visitedRules?: string[];
  payload: Record<string, unknown>;
}

let bullQueue: Queue | null = null;
function getBullQueue(): Queue | null {
  if (!env.redisUrl) return null;
  if (!bullQueue) {
    bullQueue = new Queue('clientsphere-automation', {
      connection: { url: env.redisUrl },
    });
  }
  return bullQueue;
}

export function evaluateConditions(
  conditions: AutomationCondition[],
  payload: Record<string, unknown>
): boolean {
  for (const cond of conditions) {
    const actual = payload[cond.field];
    switch (cond.operator) {
      case 'eq':
        if (actual !== cond.value) return false;
        break;
      case 'neq':
        if (actual === cond.value) return false;
        break;
      case 'gte':
        if (Number(actual) < Number(cond.value)) return false;
        break;
      case 'lte':
        if (Number(actual) > Number(cond.value)) return false;
        break;
      case 'contains':
        if (!String(actual ?? '').toLowerCase().includes(String(cond.value).toLowerCase())) {
          return false;
        }
        break;
      default:
        return false;
    }
  }
  return true;
}

export async function executeAutomationById(executionId: string): Promise<{ status: string }> {
  const db = await getDb();
  const execRes = await db.query<{
    id: string;
    organization_id: string;
    rule_id: string;
    trigger_event: string;
    entity_type: 'lead' | 'contact' | 'company' | 'opportunity';
    entity_id: string;
    correlation_id: string;
    depth: number;
    visited_rules: string[];
    attempts: number;
    payload: Record<string, unknown>;
    actions: AutomationAction[];
    max_retries: number;
  }>(
    `SELECT e.*, r.actions, r.max_retries
     FROM automation_executions e
     JOIN automation_rules r ON r.id = e.rule_id
     WHERE e.id = $1`,
    [executionId]
  );

  if (execRes.rows.length === 0) {
    return { status: 'missing' };
  }
  const exec = execRes.rows[0];
  const nextAttempt = exec.attempts + 1;

  await db.query(
    `UPDATE automation_executions SET status = 'running', attempts = $1 WHERE id = $2`,
    [nextAttempt, exec.id]
  );

  try {
    const actionResults: Array<Record<string, unknown>> = [];

    for (const action of exec.actions) {
      if (action.type === 'simulate_failure') {
        throw new Error('Simulated downstream integration timeout during automation action');
      }

      if (action.type === 'create_task') {
        const taskId = crypto.randomUUID();
        const assignedTo =
          typeof exec.payload.owner_id === 'string' ? exec.payload.owner_id : null;
        await db.query(
          `INSERT INTO tasks (id, organization_id, assigned_to, entity_type, entity_id, title, description, priority, status, due_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'open', NOW() + INTERVAL '1 day')`,
          [
            taskId,
            exec.organization_id,
            assignedTo,
            exec.entity_type,
            exec.entity_id,
            action.title ?? `Automated follow-up (${exec.trigger_event})`,
            `Triggered by automation rule ${exec.rule_id} (correlation ${exec.correlation_id})`,
            action.priority ?? 'high',
          ]
        );
        actionResults.push({ type: 'create_task', taskId });
      } else if (action.type === 'send_email_sandbox') {
        const recipientEmail =
          typeof exec.payload.email === 'string' ? exec.payload.email : null;
        // Respect opt-out consent if contact/lead opted out
        let optedOut = false;
        if (exec.entity_type === 'contact' || exec.entity_type === 'lead') {
          const consent = await db.query<{ status: string }>(
            `SELECT status FROM consent_records
             WHERE organization_id = $1 AND (contact_id = $2 OR lead_id = $2) AND channel IN ('email', 'marketing')
             ORDER BY recorded_at DESC LIMIT 1`,
            [exec.organization_id, exec.entity_id]
          );
          if (consent.rows[0]?.status === 'opted_out') {
            optedOut = true;
          }
        }
        if (optedOut) {
          actionResults.push({ type: 'send_email_sandbox', skipped: 'consent_opted_out' });
        } else {
          const eventId = crypto.randomUUID();
          await db.query(
            `INSERT INTO integration_events (id, organization_id, provider, direction, idempotency_key, status, request_payload, response_payload)
             VALUES ($1, $2, 'email_sandbox', 'outbound', $3, 'delivered', $4::jsonb, $5::jsonb)
             ON CONFLICT (organization_id, provider, idempotency_key) DO NOTHING`,
            [
              eventId,
              exec.organization_id,
              `auto:${exec.id}:${actionResults.length}`,
              JSON.stringify({
                to: recipientEmail ?? 'recipient@example.com',
                subject: action.subject ?? 'ClientSphere Update',
                template: action.template ?? 'default',
              }),
              JSON.stringify({ sandboxDeliveredAt: new Date().toISOString() }),
            ]
          );
          actionResults.push({ type: 'send_email_sandbox', integrationEventId: eventId });
        }
      } else if (action.type === 'log_activity') {
        const actId = crypto.randomUUID();
        await db.query(
          `INSERT INTO activities (id, organization_id, entity_type, entity_id, activity_type, subject, body)
           VALUES ($1, $2, $3, $4, 'followup', $5, $6)`,
          [
            actId,
            exec.organization_id,
            exec.entity_type,
            exec.entity_id,
            action.subject ?? 'Automated workflow activity',
            action.body ?? `Executed at depth ${exec.depth}`,
          ]
        );
        actionResults.push({ type: 'log_activity', activityId: actId });
      }
    }

    await db.query(
      `UPDATE automation_executions
       SET status = 'succeeded', result = $1::jsonb, finished_at = NOW(), error_message = NULL
       WHERE id = $2`,
      [JSON.stringify({ actions: actionResults }), exec.id]
    );
    metrics.recordAutomation('succeeded');
    return { status: 'succeeded' };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Automation execution failed';
    const exhausted = nextAttempt >= Math.max(1, exec.max_retries);
    const nextStatus = exhausted ? 'dead_lettered' : 'failed';

    await db.query(
      `UPDATE automation_executions
       SET status = $1, error_message = $2,
           next_retry_at = CASE WHEN $1 = 'failed' THEN NOW() + INTERVAL '30 seconds' ELSE NULL END,
           finished_at = CASE WHEN $1 = 'dead_lettered' THEN NOW() ELSE NULL END
       WHERE id = $3`,
      [nextStatus, message, exec.id]
    );

    if (exhausted) {
      await db.query(
        `INSERT INTO failed_jobs (id, organization_id, execution_id, job_type, payload, error_message, attempts)
         VALUES ($1, $2, $3, 'automation_execution', $4::jsonb, $5, $6)`,
        [
          crypto.randomUUID(),
          exec.organization_id,
          exec.id,
          JSON.stringify(exec.payload),
          message,
          nextAttempt,
        ]
      );
    }

    metrics.recordAutomation(nextStatus);
    logger.warn({ executionId: exec.id, nextStatus, message }, 'Automation execution failed');
    return { status: nextStatus };
  }
}

export async function dispatchAutomationEvent(event: AutomationEvent): Promise<{
  triggered: number;
  skippedLoop: number;
  executionIds: string[];
}> {
  const db = await getDb();
  const depth = event.depth ?? 0;
  const correlationId = event.correlationId ?? crypto.randomUUID();
  const visitedRules = event.visitedRules ?? [];

  const rulesRes = await db.query<{
    id: string;
    name: string;
    conditions: AutomationCondition[];
    delay_ms: number;
    max_retries: number;
  }>(
    `SELECT id, name, conditions, delay_ms, max_retries
     FROM automation_rules
     WHERE organization_id = $1 AND trigger_event = $2 AND is_active = TRUE`,
    [event.organizationId, event.triggerEvent]
  );

  let triggered = 0;
  let skippedLoop = 0;
  const executionIds: string[] = [];

  for (const rule of rulesRes.rows) {
    if (!evaluateConditions(rule.conditions ?? [], event.payload)) {
      continue;
    }

    const idempotencyKey = `${rule.id}:${event.eventId}`;

    // Safeguard against infinite loops: depth cap OR rule already visited in correlation chain
    if (depth >= MAX_AUTOMATION_DEPTH || visitedRules.includes(rule.id)) {
      const skipId = crypto.randomUUID();
      await db.query(
        `INSERT INTO automation_executions
         (id, organization_id, rule_id, idempotency_key, correlation_id, trigger_event, entity_type, entity_id, depth, visited_rules, status, payload, error_message, finished_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, 'skipped_loop', $11::jsonb, $12, NOW())
         ON CONFLICT (organization_id, idempotency_key) DO NOTHING`,
        [
          skipId,
          event.organizationId,
          rule.id,
          idempotencyKey,
          correlationId,
          event.triggerEvent,
          event.entityType,
          event.entityId,
          depth,
          JSON.stringify(visitedRules),
          JSON.stringify(event.payload),
          depth >= MAX_AUTOMATION_DEPTH
            ? `Loop safeguard: max depth ${MAX_AUTOMATION_DEPTH} reached`
            : `Loop safeguard: rule ${rule.id} already executed in chain`,
        ]
      );
      skippedLoop += 1;
      metrics.recordAutomation('skipped_loop');
      continue;
    }

    const execId = crypto.randomUUID();
    const nextVisited = [...visitedRules, rule.id];
    const insertRes = await db.query<{ id: string }>(
      `INSERT INTO automation_executions
       (id, organization_id, rule_id, idempotency_key, correlation_id, trigger_event, entity_type, entity_id, depth, visited_rules, status, payload)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, 'queued', $11::jsonb)
       ON CONFLICT (organization_id, idempotency_key) DO NOTHING
       RETURNING id`,
      [
        execId,
        event.organizationId,
        rule.id,
        idempotencyKey,
        correlationId,
        event.triggerEvent,
        event.entityType,
        event.entityId,
        depth,
        JSON.stringify(nextVisited),
        JSON.stringify(event.payload),
      ]
    );

    if (insertRes.rows.length === 0) {
      // Idempotent duplicate event suppressed cleanly
      continue;
    }

    triggered += 1;
    executionIds.push(execId);

    const queue = getBullQueue();
    if (queue) {
      await queue
        .add(
          'execute-rule',
          { executionId: execId },
          {
            delay: rule.delay_ms,
            attempts: Math.max(1, rule.max_retries),
            backoff: { type: 'exponential', delay: 2000 },
            jobId: execId,
          }
        )
        .catch(async () => {
          await executeAutomationById(execId);
        });
    } else if (rule.delay_ms > 0 && env.nodeEnv !== 'test') {
      setTimeout(() => {
        void executeAutomationById(execId);
      }, Math.min(rule.delay_ms, 5000));
    } else {
      await executeAutomationById(execId);
    }
  }

  return { triggered, skippedLoop, executionIds };
}
