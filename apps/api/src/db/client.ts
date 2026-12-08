import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// Resolves deterministically to the repository root (e:\Assessment-6) from both src/db and dist/db
const REPO_ROOT = path.resolve(__dirname, '../../../..');

export interface QueryResult<T extends QueryResultRow = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface DbClient {
  query<T extends QueryResultRow = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<QueryResult<T>>;
}

export interface DatabaseDriver {
  query<T extends QueryResultRow = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<QueryResult<T>>;
  exec(sql: string): Promise<void>;
  withTransaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
  isReady(): Promise<boolean>;
  readonly kind: 'postgres' | 'pglite';
}

let activeDriver: DatabaseDriver | null = null;

function createPgDriver(connectionString: string): DatabaseDriver {
  const pool = new Pool({
    connectionString,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  return {
    kind: 'postgres',
    async query<T extends QueryResultRow = Record<string, unknown>>(sql: string, params?: unknown[]) {
      const res = await pool.query<T>(sql, params);
      return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
    },
    async exec(sql: string) {
      await pool.query(sql);
    },
    async withTransaction<T>(fn: (client: DbClient) => Promise<T>) {
      const client: PoolClient = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn({
          query: async <R extends QueryResultRow = Record<string, unknown>>(
            sql: string,
            params?: unknown[]
          ) => {
            const res = await client.query<R>(sql, params);
            return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
          },
        });
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
    async isReady() {
      try {
        await pool.query('SELECT 1');
        return true;
      } catch {
        return false;
      }
    },
    async close() {
      await pool.end();
    },
  };
}

function createPgliteDriver(dataDir: string): DatabaseDriver {
  let pg: PGlite;
  if (dataDir === 'memory://') {
    pg = new PGlite();
  } else {
    const cleaned = dataDir.replace(/^(\.\.[/\\])+/, '');
    const resolved = path.isAbsolute(cleaned) ? cleaned : path.resolve(REPO_ROOT, cleaned);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    pg = new PGlite(resolved);
  }

  let txLock: Promise<void> = Promise.resolve();

  return {
    kind: 'pglite',
    async query<T extends QueryResultRow = Record<string, unknown>>(sql: string, params?: unknown[]) {
      const res = await pg.query<T>(sql, params);
      return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
    },
    async exec(sql: string) {
      await pg.exec(sql);
    },
    async withTransaction<T>(fn: (client: DbClient) => Promise<T>) {
      const release = txLock;
      let unlock!: () => void;
      txLock = new Promise<void>((resolve) => {
        unlock = resolve;
      });
      await release;
      try {
        await pg.exec('BEGIN');
        const result = await fn({
          query: async <R extends QueryResultRow = Record<string, unknown>>(
            sql: string,
            params?: unknown[]
          ) => {
            const res = await pg.query<R>(sql, params);
            return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
          },
        });
        await pg.exec('COMMIT');
        return result;
      } catch (err) {
        await pg.exec('ROLLBACK');
        throw err;
      } finally {
        unlock();
      }
    },
    async isReady() {
      try {
        await pg.query('SELECT 1');
        return true;
      } catch {
        return false;
      }
    },
    async close() {
      await pg.close();
    },
  };
}

export async function getDb(overrideUrl?: string): Promise<DatabaseDriver> {
  if (activeDriver && !overrideUrl) {
    return activeDriver;
  }

  const defaultLocal = process.env.VERCEL ? 'pglite:///tmp/clientsphere' : 'pglite://.data/clientsphere';
  const dbUrl = overrideUrl ?? process.env.DATABASE_URL ?? defaultLocal;
  let driver: DatabaseDriver;

  if (dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://')) {
    driver = createPgDriver(dbUrl);
  } else if (dbUrl === 'memory://') {
    driver = createPgliteDriver('memory://');
  } else if (dbUrl.startsWith('pglite://')) {
    driver = createPgliteDriver(dbUrl.replace('pglite://', ''));
  } else {
    driver = createPgliteDriver(dbUrl);
  }

  if (!overrideUrl) {
    activeDriver = driver;
  }
  return driver;
}

export function setDbForTesting(driver: DatabaseDriver | null): void {
  activeDriver = driver;
}
