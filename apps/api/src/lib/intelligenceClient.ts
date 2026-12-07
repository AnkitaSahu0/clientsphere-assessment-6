import { env } from '../config/env.js';
import { logger } from './logger.js';

export interface ScoreFactor {
  factor: string;
  points: number;
  reason: string;
}

export interface IntelligenceProcessedRow {
  row_number: number;
  valid: boolean;
  errors: string[];
  normalized: {
    first_name: string;
    last_name: string;
    email: string;
    email_normalized: string;
    phone: string | null;
    phone_normalized: string | null;
    company_name: string | null;
    company_domain: string | null;
    job_title: string | null;
    industry: string | null;
    source: string;
    estimated_budget: number | null;
    dedup_key: string;
  };
  score: number;
  priority_tier: 'Hot' | 'Warm' | 'Nurture';
  score_factors: ScoreFactor[];
  duplicate_candidates: Array<{
    matched_id?: string | null;
    matched_row_number?: number | null;
    match_type: string;
    confidence: number;
    matched_email: string;
  }>;
}

export interface ProcessCsvResult {
  source: 'fastapi' | 'api-fallback';
  report: {
    total_rows: number;
    valid_rows: number;
    invalid_rows: number;
    duplicate_rows: number;
    processing_ms: number;
    error_summary: Record<string, number>;
  };
  rows: IntelligenceProcessedRow[];
}

export function computeFallbackScore(input: {
  email: string;
  phone?: string | null;
  companyName?: string | null;
  jobTitle?: string | null;
  source?: string | null;
  estimatedBudget?: number | null;
}): { score: number; factors: ScoreFactor[] } {
  const factors: ScoreFactor[] = [];
  const title = (input.jobTitle ?? '').toLowerCase();
  if (/chief|cto|cfo|cro|ceo|vp|vice president|head of/.test(title)) {
    factors.push({ factor: 'Seniority: Executive / VP', points: 25, reason: `Title '${input.jobTitle}'` });
  } else if (/director/.test(title)) {
    factors.push({ factor: 'Seniority: Director', points: 18, reason: `Title '${input.jobTitle}'` });
  } else if (/manager|lead|architect/.test(title)) {
    factors.push({ factor: 'Seniority: Manager / Lead', points: 12, reason: `Title '${input.jobTitle}'` });
  }

  if (typeof input.estimatedBudget === 'number') {
    if (input.estimatedBudget >= 100000) {
      factors.push({ factor: 'Budget Fit: Enterprise', points: 30, reason: `Budget >= $100k` });
    } else if (input.estimatedBudget >= 40000) {
      factors.push({ factor: 'Budget Fit: Mid-Market', points: 18, reason: `Budget >= $40k` });
    }
  }

  const src = (input.source ?? '').toLowerCase();
  if (['inbound_demo', 'partner_referral', 'webinar', 'pricing_page'].includes(src)) {
    factors.push({ factor: `High-Intent Source (${src})`, points: 22, reason: `Source '${src}'` });
  }

  const domain = input.email.split('@')[1]?.toLowerCase() ?? '';
  if (domain && !['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com'].includes(domain)) {
    factors.push({ factor: 'Verified Corporate Domain', points: 10, reason: `Domain '${domain}'` });
  }

  if (input.phone && input.companyName && input.jobTitle) {
    factors.push({ factor: 'Complete Profile', points: 13, reason: 'Phone, company, and title provided' });
  }

  const score = Math.min(100, factors.reduce((acc, f) => acc + f.points, 0));
  return { score, factors };
}

async function fetchIntelligence<T>(path: string, body: unknown, requestId?: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.intelligenceTimeoutMs);
  try {
    const res = await fetch(`${env.intelligenceUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(requestId ? { 'X-Request-Id': requestId } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Intelligence service HTTP ${res.status}: ${text}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function processCsvWithIntelligence(params: {
  csvContent: string;
  existingRecords: Array<{ id: string; email: string; first_name: string; last_name: string; company_name: string }>;
  scoringConfig?: Record<string, unknown>;
  requestId?: string;
}): Promise<ProcessCsvResult> {
  try {
    const data = await fetchIntelligence<{
      report: ProcessCsvResult['report'];
      rows: IntelligenceProcessedRow[];
    }>(
      '/api/v1/leads/process-csv',
      {
        csv_content: params.csvContent,
        existing_records: params.existingRecords,
        ...(params.scoringConfig ? { scoring_config: params.scoringConfig } : {}),
      },
      params.requestId
    );
    return { source: 'fastapi', ...data };
  } catch (err) {
    logger.warn({ err }, 'FastAPI intelligence unavailable for CSV processing, using fallback parser');
    const started = performance.now();
    const lines = params.csvContent.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) {
      throw new Error('CSV must include header row and at least one data row');
    }
    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
    const existingSet = new Set(params.existingRecords.map((r) => r.email.trim().toLowerCase()));
    const seenBatch = new Map<string, number>();
    const errorSummary: Record<string, number> = {};
    const rows: IntelligenceProcessedRow[] = [];
    let validRows = 0;
    let invalidRows = 0;
    let duplicateRows = 0;

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      const map: Record<string, string> = {};
      headers.forEach((h, idx) => {
        map[h] = cols[idx] ?? '';
      });

      const email = (map.email ?? '').toLowerCase();
      const firstName = (map.first_name ?? '').trim();
      const lastName = (map.last_name ?? '').trim();
      const errors: string[] = [];
      if (!firstName) {
        errors.push('first_name is required');
        errorSummary.missing_first_name = (errorSummary.missing_first_name ?? 0) + 1;
      }
      if (!lastName) {
        errors.push('last_name is required');
        errorSummary.missing_last_name = (errorSummary.missing_last_name ?? 0) + 1;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push(`Invalid email '${map.email ?? ''}'`);
        errorSummary.invalid_email = (errorSummary.invalid_email ?? 0) + 1;
      }
      const rawBudget = (map.estimated_budget ?? map.budget ?? '').replace(/[$,]/g, '');
      const budget = rawBudget ? Number(rawBudget) : null;
      if (rawBudget && (Number.isNaN(budget) || (budget ?? 0) < 0)) {
        errors.push(`Invalid estimated_budget '${rawBudget}'`);
        errorSummary.invalid_budget = (errorSummary.invalid_budget ?? 0) + 1;
      }

      const duplicates: IntelligenceProcessedRow['duplicate_candidates'] = [];
      if (email) {
        if (existingSet.has(email)) {
          const match = params.existingRecords.find((r) => r.email.toLowerCase() === email);
          duplicates.push({
            matched_id: match?.id ?? null,
            match_type: 'exact_email',
            confidence: 1,
            matched_email: email,
          });
        } else if (seenBatch.has(email)) {
          duplicates.push({
            matched_row_number: seenBatch.get(email),
            match_type: 'batch_duplicate_email',
            confidence: 1,
            matched_email: email,
          });
        }
        if (!seenBatch.has(email)) seenBatch.set(email, i);
      }
      if (duplicates.length) duplicateRows++;
      if (errors.length === 0) validRows++;
      else invalidRows++;

      const phoneDigits = (map.phone ?? '').replace(/\D/g, '');
      const phoneNorm = phoneDigits.length >= 7 ? `+${phoneDigits.length === 10 ? '1' + phoneDigits : phoneDigits}` : null;
      const scored = computeFallbackScore({
        email,
        phone: phoneNorm,
        companyName: map.company_name || map.company || null,
        jobTitle: map.job_title || map.title || null,
        source: map.source || 'csv_import',
        estimatedBudget: Number.isFinite(budget) ? budget : null,
      });

      rows.push({
        row_number: i,
        valid: errors.length === 0,
        errors,
        normalized: {
          first_name: firstName,
          last_name: lastName,
          email,
          email_normalized: email,
          phone: phoneNorm,
          phone_normalized: phoneNorm,
          company_name: map.company_name || map.company || null,
          company_domain: map.company_domain || (email.includes('@') ? email.split('@')[1] : null),
          job_title: map.job_title || map.title || null,
          industry: map.industry || null,
          source: (map.source || 'csv_import').toLowerCase(),
          estimated_budget: Number.isFinite(budget) ? budget : null,
          dedup_key: email ? `email:${email}` : '',
        },
        score: scored.score,
        priority_tier: scored.score >= 75 ? 'Hot' : scored.score >= 45 ? 'Warm' : 'Nurture',
        score_factors: scored.factors,
        duplicate_candidates: duplicates,
      });
    }

    return {
      source: 'api-fallback',
      report: {
        total_rows: rows.length,
        valid_rows: validRows,
        invalid_rows: invalidRows,
        duplicate_rows: duplicateRows,
        processing_ms: Number((performance.now() - started).toFixed(2)),
        error_summary: errorSummary,
      },
      rows,
    };
  }
}

export async function fetchSalesIntelligence(payload: unknown, requestId?: string) {
  try {
    const res = await fetchIntelligence<Record<string, unknown>>(
      '/api/v1/analytics/sales-intelligence',
      payload,
      requestId
    );
    return { source: 'fastapi' as const, ...res };
  } catch (err) {
    logger.warn({ err }, 'FastAPI analytics unavailable, returning degraded fallback');
    return null;
  }
}
