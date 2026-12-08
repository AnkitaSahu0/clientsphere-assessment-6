import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import swaggerUi from 'swagger-ui-express';
import yaml from 'js-yaml';

import { env } from './config/env.js';
import { getDb } from './db/client.js';
import { metrics } from './lib/metrics.js';
import { requestContext } from './middleware/requestContext.js';
import { errorHandler } from './middleware/errorHandler.js';

import { authRouter } from './modules/auth/auth.routes.js';
import { leadsRouter } from './modules/leads/leads.routes.js';
import { contactsRouter } from './modules/contacts/contacts.routes.js';
import { companiesRouter } from './modules/companies/companies.routes.js';
import { opportunitiesRouter } from './modules/opportunities/opportunities.routes.js';
import { pipelinesRouter } from './modules/pipelines/pipelines.routes.js';
import { activitiesRouter } from './modules/activities/activities.routes.js';
import { importsRouter } from './modules/imports/imports.routes.js';
import { automationRouter } from './modules/automation/automation.routes.js';
import { integrationsRouter } from './modules/integrations/integrations.routes.js';
import { analyticsRouter } from './modules/analytics/analytics.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';

function loadOpenApiSpec(): Record<string, unknown> {
  const candidates = [
    path.resolve(__dirname, '../../../docs/api/openapi.yaml'),
    path.resolve(process.cwd(), 'docs/api/openapi.yaml'),
    path.resolve(process.cwd(), '../../docs/api/openapi.yaml'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const content = fs.readFileSync(candidate, 'utf-8');
      return yaml.load(content) as Record<string, unknown>;
    }
  }
  return {
    openapi: '3.1.0',
    info: { title: 'ClientSphere Enterprise CRM API', version: '1.0.0' },
    paths: {},
  };
}

export function createApp() {
  const app = express();

  app.use(helmet({ contentSecurityPolicy: false }));
  const allowedOrigins = new Set(
    env.corsOrigin.split(',').map((s) => s.trim()).filter(Boolean)
  );
  for (const host of [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]) {
    if (host) {
      allowedOrigins.add(`https://${host}`);
    }
  }
  if (env.nodeEnv !== 'production') {
    allowedOrigins.add('http://localhost:3000');
    allowedOrigins.add('http://127.0.0.1:3000');
    allowedOrigins.add('http://localhost:3001');
    allowedOrigins.add('http://127.0.0.1:3001');
  }
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      credentials: true,
    })
  );
  app.use(compression());
  app.use(express.json({ limit: '4mb' }));
  app.use(requestContext);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'clientsphere-api', version: '1.0.0' });
  });

  app.get('/ready', async (_req, res) => {
    const db = await getDb();
    const ready = await db.isReady();
    if (!ready) {
      res.status(503).json({ status: 'not_ready', database: 'disconnected' });
      return;
    }
    res.json({ status: 'ready', database: db.kind });
  });

  app.get('/metrics', (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; version=0.0.4');
    res.send(metrics.toPrometheusText());
  });

  const openApiSpec = loadOpenApiSpec();
  app.get('/api/v1/openapi.json', (_req, res) => {
    res.json(openApiSpec);
  });
  app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/leads', leadsRouter);
  app.use('/api/v1/contacts', contactsRouter);
  app.use('/api/v1/companies', companiesRouter);
  app.use('/api/v1/opportunities', opportunitiesRouter);
  app.use('/api/v1/pipelines', pipelinesRouter);
  app.use('/api/v1', activitiesRouter);
  app.use('/api/v1/imports', importsRouter);
  app.use('/api/v1/automations', automationRouter);
  app.use('/api/v1/integrations', integrationsRouter);
  app.use('/api/v1/analytics', analyticsRouter);
  app.use('/api/v1/admin', adminRouter);

  app.use((req, res) => {
    res.status(404).json({
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: `Endpoint ${req.method} ${req.originalUrl} not found`,
        requestId: req.requestId,
      },
    });
  });

  app.use(errorHandler);
  return app;
}
