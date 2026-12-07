import crypto from 'node:crypto';
import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { getDb } from '../../db/client.js';
import { Errors } from '../../lib/errors.js';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { processCsvWithIntelligence } from '../../lib/intelligenceClient.js';
import { writeAuditLog } from '../../lib/audit.js';
import { cache } from '../../lib/cache.js';

export const importsRouter = Router();
importsRouter.use(authenticate);

const previewSchema = z.object({
  filename: z.string().min(1).max(200).default('leads.csv'),
  csvContent: z.string().min(5).max(2_000_000),
  scoringConfig: z.record(z.unknown()).optional(),
});

const commitSchema = z.object({
  filename: z.string().min(1).max(200).default('leads.csv'),
  csvContent: z.string().min(5).max(2_000_000),
  idempotencyKey: z.string().min(6).max(160),
  duplicateStrategy: z.enum(['skip', 'merge']).default('skip'),
  scoringConfig: z.record(z.unknown()).optional(),
});

importsRouter.get('/jobs', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const user = req.user!;
    const rows = await db.query(
      `SELECT b.*, u.full_name AS uploaded_by_name
       FROM import_batches b LEFT JOIN users u ON u.id = b.uploaded_by
       WHERE b.organization_id = $1
       ORDER BY b.created_at DESC LIMIT 30`,
      [user.organizationId]
    );
    res.json({ data: rows.rows, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

importsRouter.post(
  '/preview',
  requireRole('crm_admin', 'sales_manager', 'marketing_user', 'sales_rep'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = previewSchema.parse(req.body);
      const db = await getDb();
      const user = req.user!;

      const existing = await db.query<{
        id: string;
        email: string;
        first_name: string;
        last_name: string;
        company_name: string;
      }>(
        `SELECT id, email, first_name, last_name, COALESCE(company_name, '') AS company_name
         FROM leads WHERE organization_id = $1
         UNION ALL
         SELECT id, email, first_name, last_name, '' AS company_name
         FROM contacts WHERE organization_id = $1`,
        [user.organizationId]
      );

      const processed = await processCsvWithIntelligence({
        csvContent: input.csvContent,
        existingRecords: existing.rows,
        scoringConfig: input.scoringConfig,
        requestId: req.requestId,
      });

      res.json({ data: processed, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  }
);

// Transactional & idempotent CSV import commit (solves Incident 01: Duplicate Imports)
importsRouter.post(
  '/commit',
  requireRole('crm_admin', 'sales_manager', 'marketing_user', 'sales_rep'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = commitSchema.parse(req.body);
      const db = await getDb();
      const user = req.user!;

      // Idempotency check before processing
      const existingBatch = await db.query(
        'SELECT * FROM import_batches WHERE organization_id = $1 AND idempotency_key = $2',
        [user.organizationId, input.idempotencyKey]
      );
      if (existingBatch.rows.length > 0) {
        res.status(200).json({
          data: { batch: existingBatch.rows[0], idempotentReplay: true },
          requestId: req.requestId,
        });
        return;
      }

      const existingRecords = await db.query<{
        id: string;
        email: string;
        first_name: string;
        last_name: string;
        company_name: string;
      }>(
        `SELECT id, email, first_name, last_name, COALESCE(company_name, '') AS company_name
         FROM leads WHERE organization_id = $1`,
        [user.organizationId]
      );

      const processed = await processCsvWithIntelligence({
        csvContent: input.csvContent,
        existingRecords: existingRecords.rows,
        scoringConfig: input.scoringConfig,
        requestId: req.requestId,
      });

      const batch = await db.withTransaction(async (tx) => {
        // Double-check idempotency inside transaction lock
        const replayCheck = await tx.query(
          'SELECT * FROM import_batches WHERE organization_id = $1 AND idempotency_key = $2',
          [user.organizationId, input.idempotencyKey]
        );
        if (replayCheck.rows.length > 0) {
          return { batch: replayCheck.rows[0], idempotentReplay: true };
        }

        const batchId = crypto.randomUUID();
        let importedCount = 0;
        let skippedDuplicates = 0;
        let errorCount = 0;

        await tx.query(
          `INSERT INTO import_batches (id, organization_id, uploaded_by, filename, idempotency_key, status, total_rows, validation_report)
           VALUES ($1, $2, $3, $4, $5, 'validated', $6, $7::jsonb)`,
          [
            batchId,
            user.organizationId,
            user.userId,
            input.filename,
            input.idempotencyKey,
            processed.report.total_rows,
            JSON.stringify(processed.report),
          ]
        );

        const seenEmailsInTx = new Set<string>();

        for (const row of processed.rows) {
          if (!row.valid) {
            errorCount++;
            await tx.query(
              `INSERT INTO import_rows (id, batch_id, row_number, raw_payload, normalized_payload, status, error_message)
               VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, 'validation_error', $6)`,
              [
                crypto.randomUUID(),
                batchId,
                row.row_number,
                JSON.stringify(row.normalized),
                JSON.stringify(row.normalized),
                row.errors.join('; '),
              ]
            );
            continue;
          }

          const norm = row.normalized;
          const isBatchDup = seenEmailsInTx.has(norm.email_normalized);
          const hasExistingDup = row.duplicate_candidates.some((d) => d.match_type === 'exact_email');

          if (isBatchDup || (hasExistingDup && input.duplicateStrategy === 'skip')) {
            skippedDuplicates++;
            await tx.query(
              `INSERT INTO import_rows (id, batch_id, row_number, raw_payload, normalized_payload, status, error_message)
               VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, 'duplicate_skipped', $6)`,
              [
                crypto.randomUUID(),
                batchId,
                row.row_number,
                JSON.stringify(norm),
                JSON.stringify(norm),
                'Duplicate email skipped safely',
              ]
            );
            continue;
          }

          seenEmailsInTx.add(norm.email_normalized);

          if (hasExistingDup && input.duplicateStrategy === 'merge') {
            const merged = await tx.query<{ id: string }>(
              `UPDATE leads SET
                 phone = COALESCE($1, phone),
                 company_name = COALESCE($2, company_name),
                 job_title = COALESCE($3, job_title),
                 score = GREATEST(score, $4),
                 score_factors = $5::jsonb,
                 version = version + 1,
                 updated_at = NOW()
               WHERE organization_id = $6 AND dedup_key = $7
               RETURNING id`,
              [
                norm.phone,
                norm.company_name,
                norm.job_title,
                row.score,
                JSON.stringify(row.score_factors),
                user.organizationId,
                norm.dedup_key,
              ]
            );
            importedCount++;
            await tx.query(
              `INSERT INTO import_rows (id, batch_id, row_number, raw_payload, normalized_payload, status, lead_id)
               VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, 'duplicate_merged', $6)`,
              [
                crypto.randomUUID(),
                batchId,
                row.row_number,
                JSON.stringify(norm),
                JSON.stringify(norm),
                merged.rows[0]?.id ?? null,
              ]
            );
            continue;
          }

          // Deterministic round-robin assignment
          const rr = await tx.query<{ id: string; team_id: string | null }>(
            `SELECT id, team_id FROM users
             WHERE organization_id = $1 AND is_active = TRUE AND role IN ('sales_rep', 'sales_manager')
             ORDER BY COALESCE(last_assigned_at, '1970-01-01'::timestamptz) ASC, round_robin_order ASC, id ASC
             LIMIT 1`,
            [user.organizationId]
          );
          const ownerId = rr.rows[0]?.id ?? user.userId;
          const teamId = rr.rows[0]?.team_id ?? user.teamId;
          if (rr.rows[0]) {
            await tx.query('UPDATE users SET last_assigned_at = NOW() WHERE id = $1', [ownerId]);
          }

          const leadId = crypto.randomUUID();
          await tx.query(
            `INSERT INTO leads
             (id, organization_id, owner_id, team_id, first_name, last_name, email, email_normalized, phone, phone_normalized,
              company_name, company_domain, job_title, industry, source, status, estimated_budget, score, score_factors, dedup_key)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'new', $16, $17, $18::jsonb, $19)`,
            [
              leadId,
              user.organizationId,
              ownerId,
              teamId,
              norm.first_name,
              norm.last_name,
              norm.email,
              norm.email_normalized,
              norm.phone,
              norm.phone_normalized,
              norm.company_name,
              norm.company_domain,
              norm.job_title,
              norm.industry,
              norm.source,
              norm.estimated_budget,
              row.score,
              JSON.stringify(row.score_factors),
              norm.dedup_key,
            ]
          );

          importedCount++;
          await tx.query(
            `INSERT INTO import_rows (id, batch_id, row_number, raw_payload, normalized_payload, status, lead_id)
             VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, 'imported', $6)`,
            [crypto.randomUUID(), batchId, row.row_number, JSON.stringify(norm), JSON.stringify(norm), leadId]
          );
        }

        const finalBatch = await tx.query(
          `UPDATE import_batches
           SET status = 'committed', imported_count = $1, skipped_duplicates = $2, error_count = $3, completed_at = NOW()
           WHERE id = $4
           RETURNING *`,
          [importedCount, skippedDuplicates, errorCount, batchId]
        );

        await writeAuditLog(
          {
            organizationId: user.organizationId,
            actorUserId: user.userId,
            actorRole: user.role,
            action: 'LEADS_CSV_IMPORTED',
            entityType: 'import_batch',
            entityId: batchId,
            requestId: req.requestId,
            changes: { importedCount, skippedDuplicates, errorCount, source: processed.source },
          },
          tx
        );

        return { batch: finalBatch.rows[0], idempotentReplay: false };
      });

      await cache.invalidatePrefix(`analytics:${user.organizationId}`);
      res.status(201).json({ data: batch, requestId: req.requestId });
    } catch (err) {
      if ((err as { code?: string })?.code === '23505') {
        next(Errors.conflict('Duplicate import conflict detected; please refresh and retry'));
        return;
      }
      next(err);
    }
  }
);
