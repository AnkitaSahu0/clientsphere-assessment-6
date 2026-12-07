import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
dotenv.config();

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  apiPort: Number(process.env.API_PORT ?? 4000),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET ?? 'dev-only-access-secret-change-in-prod-64chars',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET ?? 'dev-only-refresh-secret-change-in-prod-64chars',
  jwtAccessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
  jwtRefreshTtlDays: Number(process.env.JWT_REFRESH_TTL_DAYS ?? 7),
  telephonyWebhookSecret: process.env.TELEPHONY_WEBHOOK_SECRET ?? 'dev-telephony-hmac-secret',
  leadCaptureApiKey: process.env.LEAD_CAPTURE_API_KEY ?? 'dev-lead-capture-key',
  intelligenceUrl: process.env.INTELLIGENCE_SERVICE_URL ?? 'http://127.0.0.1:8000',
  intelligenceTimeoutMs: Number(process.env.INTELLIGENCE_TIMEOUT_MS ?? 8000),
  redisUrl: process.env.REDIS_URL,
};
