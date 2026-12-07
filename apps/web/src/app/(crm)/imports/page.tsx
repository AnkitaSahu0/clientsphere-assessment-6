'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Play, Upload } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';

const SAMPLE_CSV = [
  'first_name,last_name,email,phone,company_name,company_domain,job_title,industry,source,estimated_budget',
  'elena,rostova,Elena.Rostova@ApexFreight.com,(415) 555-0193,Apex Freight Global,https://www.apexfreight.com,VP of Supply Chain,Logistics,inbound_demo,$145000',
  'Marcus,Vance,mvance@quantumgrid.io,+44 20 7946 0912,QuantumGrid Energy,quantumgrid.io,Director of Engineering,Energy,webinar,85000',
  'Bad,Lead,invalid-email,12,Test Co,,Intern,Retail,cold,-100',
  'Elena,Rostova,elena.rostova@apexfreight.com,4155550193,Apex Freight Global,apexfreight.com,VP of Supply Chain,Logistics,inbound_demo,145000',
].join('\n');

interface PreviewResponse {
  data: {
    source: string;
    report: {
      total_rows: number;
      valid_rows: number;
      invalid_rows: number;
      duplicate_rows: number;
      processing_ms: number;
      error_summary: Record<string, number>;
    };
    rows: Array<{
      row_number: number;
      valid: boolean;
      errors: string[];
      normalized: {
        first_name: string;
        last_name: string;
        email: string;
        phone: string | null;
        company_name: string | null;
      };
      score: number;
      priority_tier: string;
      duplicate_candidates: Array<{ match_type: string; matched_email: string; confidence: number }>;
    }>;
  };
}

export default function ImportsPage() {
  const qc = useQueryClient();
  const [filename, setFilename] = useState('enterprise_leads.csv');
  const [csvContent, setCsvContent] = useState(SAMPLE_CSV);
  const [strategy, setStrategy] = useState<'skip' | 'merge'>('skip');
  const [idempotencyKey, setIdempotencyKey] = useState(() => `batch-${Date.now()}`);
  const [preview, setPreview] = useState<PreviewResponse['data'] | null>(null);
  const [commitMsg, setCommitMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const jobsQuery = useQuery({
    queryKey: ['import-jobs'],
    queryFn: () =>
      apiFetch<{
        data: Array<{
          id: string;
          filename: string;
          status: string;
          total_rows: number;
          imported_count: number;
          skipped_duplicates: number;
          error_count: number;
          created_at: string;
        }>;
      }>('/imports/jobs'),
  });

  const previewMutation = useMutation({
    mutationFn: () =>
      apiFetch<PreviewResponse>('/imports/preview', {
        method: 'POST',
        body: JSON.stringify({ filename, csvContent }),
      }),
    onSuccess: (res) => {
      setErrMsg(null);
      setCommitMsg(null);
      setPreview(res.data);
    },
    onError: (err) => setErrMsg(err instanceof ApiError ? err.message : 'Preview failed'),
  });

  const commitMutation = useMutation({
    mutationFn: () =>
      apiFetch<{
        data: {
          batch: { imported_count: number; skipped_duplicates: number; error_count: number };
          idempotentReplay: boolean;
        };
      }>('/imports/commit', {
        method: 'POST',
        body: JSON.stringify({
          filename,
          csvContent,
          idempotencyKey,
          duplicateStrategy: strategy,
        }),
      }),
    onSuccess: (res) => {
      setErrMsg(null);
      const b = res.data.batch;
      setCommitMsg(
        res.data.idempotentReplay
          ? 'Idempotent replay detected: returned existing committed batch without creating duplicates.'
          : `Committed batch: ${b.imported_count} imported, ${b.skipped_duplicates} duplicates skipped, ${b.error_count} invalid rows.`
      );
      qc.invalidateQueries({ queryKey: ['import-jobs'] });
      qc.invalidateQueries({ queryKey: ['leads'] });
      qc.invalidateQueries({ queryKey: ['sales-intelligence'] });
    },
    onError: (err) => setErrMsg(err instanceof ApiError ? err.message : 'Commit failed'),
  });

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFilename(file.name);
    setIdempotencyKey(`batch-${file.name}-${Date.now()}`);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCsvContent(reader.result);
    };
    reader.readAsText(file);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0c2d36]">
          CSV Lead Import Wizard
        </h1>
        <p className="text-sm text-[#4a575c]">
          Powered by Python FastAPI normalization, duplicate candidate detection, validation
          reporting, and idempotent batch commits.
        </p>
      </div>

      {errMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {errMsg}
        </div>
      )}
      {commitMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {commitMsg}
        </div>
      )}

      {/* Step 1: CSV Input */}
      <section className="rounded-xl border border-[#e2dfd7] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#0c2d36]">
            <FileSpreadsheet className="h-4 w-4 text-[#0f4c5c]" />
            Step 1: Upload or Edit CSV Data
          </h2>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#d6d1c6] bg-[#fbfaf7] px-3 py-1.5 text-xs font-semibold text-[#141c1f] hover:border-[#0f4c5c]">
            <Upload className="h-3.5 w-3.5" />
            Choose .csv File
            <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        <textarea
          rows={6}
          value={csvContent}
          onChange={(e) => {
            setCsvContent(e.target.value);
            setIdempotencyKey(`batch-${Date.now()}`);
          }}
          className="mt-3 w-full rounded-lg border border-[#d6d1c6] bg-[#fbfaf7] p-3 font-mono-tabular text-xs outline-none focus:border-[#0f4c5c]"
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 font-medium">
              Duplicate Handling:
              <select
                value={strategy}
                onChange={(e) => setStrategy(e.target.value as 'skip' | 'merge')}
                className="rounded-lg border border-[#d6d1c6] bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="skip">Skip Existing Duplicates</option>
                <option value="merge">Merge &amp; Update Score</option>
              </select>
            </label>
            <span className="font-mono-tabular text-[11px] text-[#707d82]">
              Idempotency Key: {idempotencyKey}
            </span>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => previewMutation.mutate()}
              disabled={previewMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#0f4c5c] px-4 py-2 text-xs font-semibold text-[#0f4c5c] hover:bg-[#eef4f5]"
            >
              <Play className="h-3.5 w-3.5" />
              {previewMutation.isPending ? 'Analyzing...' : 'Validate & Score Preview'}
            </button>
            <button
              type="button"
              onClick={() => commitMutation.mutate()}
              disabled={commitMutation.isPending}
              className="rounded-lg bg-[#0f4c5c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0a3540]"
            >
              {commitMutation.isPending ? 'Committing...' : 'Commit Import Batch'}
            </button>
          </div>
        </div>
      </section>

      {/* Step 2: Validation & Deduplication Preview */}
      {preview && (
        <section className="rounded-xl border border-[#e2dfd7] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#0c2d36]">
              Step 2: Validation &amp; Scoring Report ({preview.source})
            </h2>
            <span className="font-mono-tabular text-xs text-[#707d82]">
              Processed in {preview.report.processing_ms} ms
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-[#e8e5dd] bg-[#fbfaf7] p-3">
              <div className="text-[11px] text-[#707d82]">Total Rows</div>
              <div className="font-mono-tabular text-lg font-bold">{preview.report.total_rows}</div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
              <div className="text-[11px] text-emerald-700">Valid Rows</div>
              <div className="font-mono-tabular text-lg font-bold text-emerald-800">
                {preview.report.valid_rows}
              </div>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="text-[11px] text-amber-800">Duplicate Candidates</div>
              <div className="font-mono-tabular text-lg font-bold text-amber-900">
                {preview.report.duplicate_rows}
              </div>
            </div>
            <div className="rounded-lg border border-red-200 bg-red-50 p-3">
              <div className="text-[11px] text-red-700">Validation Errors</div>
              <div className="font-mono-tabular text-lg font-bold text-red-800">
                {preview.report.invalid_rows}
              </div>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#e8e5dd] text-[#707d82]">
                  <th className="py-2 pr-3">Row</th>
                  <th className="py-2 pr-3">Normalized Contact</th>
                  <th className="py-2 pr-3">Score</th>
                  <th className="py-2 pr-3">Status &amp; Warnings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efede7]">
                {preview.rows.map((r) => (
                  <tr key={r.row_number}>
                    <td className="py-2.5 pr-3 font-mono-tabular">#{r.row_number}</td>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold">
                        {r.normalized.first_name} {r.normalized.last_name}
                      </div>
                      <div className="text-[11px] text-[#707d82]">
                        {r.normalized.email} • {r.normalized.phone ?? 'No phone'} •{' '}
                        {r.normalized.company_name ?? 'No company'}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono-tabular font-bold text-[#0f4c5c]">
                      {r.score} ({r.priority_tier})
                    </td>
                    <td className="py-2.5">
                      {!r.valid ? (
                        <span className="inline-flex items-center gap-1 text-red-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {r.errors.join(', ')}
                        </span>
                      ) : r.duplicate_candidates.length > 0 ? (
                        <span className="inline-flex items-center gap-1 text-amber-800">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Duplicate ({r.duplicate_candidates[0].match_type})
                        </span>
                      ) : (
                        <span className="text-emerald-700">Ready to import</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Batch History */}
      <section className="rounded-xl border border-[#e2dfd7] bg-white p-5">
        <h2 className="text-base font-bold text-[#0c2d36]">Import Batch History</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#e8e5dd] text-[#707d82]">
                <th className="py-2">File</th>
                <th className="py-2">Status</th>
                <th className="py-2">Imported</th>
                <th className="py-2">Skipped Dups</th>
                <th className="py-2">Errors</th>
                <th className="py-2">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efede7]">
              {(jobsQuery.data?.data ?? []).map((j) => (
                <tr key={j.id}>
                  <td className="py-2.5 font-medium">{j.filename}</td>
                  <td className="py-2.5 uppercase text-[#0f4c5c]">{j.status}</td>
                  <td className="py-2.5 font-mono-tabular">{j.imported_count}</td>
                  <td className="py-2.5 font-mono-tabular">{j.skipped_duplicates}</td>
                  <td className="py-2.5 font-mono-tabular">{j.error_count}</td>
                  <td className="py-2.5 text-[#707d82]">
                    {new Date(j.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
