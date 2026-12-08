import express from 'express';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { getDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { seedDatabase } from './db/seed.js';
import { cache } from './lib/cache.js';
import { logger } from './lib/logger.js';
import { executeAutomationById } from './modules/automation/engine.js';

let initPromise: Promise<void> | null = null;

async function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      const db = await getDb();
      await runMigrations(db);
      await seedDatabase(db);
    })();
  }
  return initPromise;
}

const coreApp = createApp();
const app = express();

app.use(async (_req, _res, next) => {
  try {
    await ensureInitialized();
    next();
  } catch (err) {
    next(err);
  }
});
app.use(coreApp);

if (!process.env.VERCEL) {
  ensureInitialized()
    .then(async () => {
      const db = await getDb();
      const server = app.listen(env.apiPort, () => {
        logger.info({ port: env.apiPort, dbKind: db.kind }, 'ClientSphere API listening');
      });

      let inProcessPoller: NodeJS.Timeout | null = null;
      if (db.kind === 'pglite' && !env.redisUrl) {
        inProcessPoller = setInterval(async () => {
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
            logger.error({ err }, 'In-process automation poller error');
          }
        }, 5000);
      }

      const shutdown = async (signal: string) => {
        logger.info({ signal }, 'Graceful shutdown initiated');
        if (inProcessPoller) clearInterval(inProcessPoller);
        server.close(async () => {
          await cache.close();
          await db.close();
          logger.info('Connections closed cleanly');
          process.exit(0);
        });
        setTimeout(() => process.exit(1), 10000).unref();
      };

      process.on('SIGINT', () => void shutdown('SIGINT'));
      process.on('SIGTERM', () => void shutdown('SIGTERM'));
    })
    .catch((err) => {
      logger.error({ err }, 'Failed to start ClientSphere API');
      process.exit(1);
    });
}

export default app;
