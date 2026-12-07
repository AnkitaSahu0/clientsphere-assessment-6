import { Worker } from 'bullmq';
import { env } from './config/env.js';
import { getDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { logger } from './lib/logger.js';
import { executeAutomationById } from './modules/automation/engine.js';

async function startWorker() {
  const dbUrl = process.env.DATABASE_URL ?? 'pglite://.data/clientsphere';
  const usesEmbeddedPglite = !dbUrl.startsWith('postgres://') && !dbUrl.startsWith('postgresql://');

  if (usesEmbeddedPglite && !env.redisUrl) {
    logger.info(
      'Embedded PGlite mode detected without REDIS_URL: automation worker runs in-process inside API server to prevent single-file lock conflicts.'
    );
    // Keep process alive cleanly if started via npm run dev:worker
    const heartbeat = setInterval(() => {}, 60000);
    process.on('SIGINT', () => {
      clearInterval(heartbeat);
      process.exit(0);
    });
    process.on('SIGTERM', () => {
      clearInterval(heartbeat);
      process.exit(0);
    });
    return;
  }

  const db = await getDb();
  await runMigrations(db);

  if (env.redisUrl) {
    const worker = new Worker(
      'clientsphere-automation',
      async (job) => {
        const { executionId } = job.data as { executionId: string };
        await executeAutomationById(executionId);
      },
      { connection: { url: env.redisUrl }, concurrency: 5 }
    );

    worker.on('failed', (job, err) => {
      logger.error({ jobId: job?.id, err }, 'BullMQ automation job failed');
    });

    logger.info('ClientSphere BullMQ worker started');
  } else {
    logger.info('ClientSphere PostgreSQL automation worker started (polling every 5s)');
    const interval = setInterval(async () => {
      try {
        const due = await db.query<{ id: string }>(
          `SELECT id FROM automation_executions
           WHERE status = 'queued'
              OR (status = 'failed' AND next_retry_at <= NOW())
           ORDER BY created_at ASC LIMIT 20`
        );
        for (const row of due.rows) {
          await executeAutomationById(row.id);
        }
      } catch (err) {
        logger.error({ err }, 'Worker poll error');
      }
    }, 5000);

    process.on('SIGTERM', async () => {
      clearInterval(interval);
      await db.close();
      process.exit(0);
    });
  }
}

startWorker().catch((err) => {
  logger.error({ err }, 'Worker failed to start');
  process.exit(1);
});
