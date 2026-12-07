import { createApp } from './app.js';
import { env } from './config/env.js';
import { getDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { seedDatabase } from './db/seed.js';
import { cache } from './lib/cache.js';
import { logger } from './lib/logger.js';

async function bootstrap() {
  const db = await getDb();
  await runMigrations(db);
  await seedDatabase(db);

  const app = createApp();
  const server = app.listen(env.apiPort, () => {
    logger.info({ port: env.apiPort, dbKind: db.kind }, 'ClientSphere API listening');
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Graceful shutdown initiated');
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
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Failed to start ClientSphere API');
  process.exit(1);
});
