'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Play, Upload } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { PageHeader } from '@/components/UiPrimitives';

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
      <PageHeader
        eyebrow="Lead Ingestion Engine"
        title="CSV Lead Import Wizard"
        description="Powered by automated CSV normalization, duplicate candidate detection, validation reporting, and idempotent batch commits."
      />

      {errMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {errMsg}
        </div>
      )}
      {commitMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-[#bfdbfe] bg-[#eff6ff] px-4 py-3 text-xs font-semibold text-[#2563eb]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {commitMsg}
        </div>
      )}

      <section className="rounded-xl border border-[#e2e8f0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#0f172a]">
            <FileSpreadsheet className="h-4 w-4 text-[#2563eb]" />
            Step 1: Upload or Edit CSV Data
          </h2>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-3 py-1.5 text-xs font-semibold text-[#0f172a] hover:border-[#2563eb]">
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
          className="mt-3 w-full rounded-lg border border-[#cbd5e1] bg-[#f8fafc] p-3 font-mono-tabular text-xs outline-none focus:border-[#2563eb]"
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 font-semibold">
              Duplicate Handling:
              <select
                value={strategy}
                onChange={(e) => setStrategy(e.target.value as 'skip' | 'merge')}
                className="rounded-lg border border-[#cbd5e1] bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="skip">Skip Existing Duplicates</option>
                <option value="merge">Merge &amp; Update Score</option>
              </select>
            </label>
            <span className="font-mono-tabular text-[11px] text-[#64748b]">
              Idempotency Key: {idempotencyKey}
            </span>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => previewMutation.mutate()}
              disabled={previewMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#0f172a] px-4 py-2 text-xs font-semibold text-[#0f172a] hover:bg-[#f1f5f9]"
            >
              <Play className="h-3.5 w-3.5" />
              {previewMutation.isPending ? 'Analyzing...' : 'Validate & Score Preview'}
            </button>
            <button
              type="button"
              onClick={() => commitMutation.mutate()}
              disabled={commitMutation.isPending}
              className="rounded-lg bg-[#2563eb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1d4ed8]"
            >
              {commitMutation.isPending ? 'Committing...' : 'Commit Import Batch'}
            </button>
          </div>
        </div>
      </section>

      {preview && (
        <section className="rounded-xl border border-[#e2e8f0] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#0f172a]">
              Step 2: Validation &amp; Scoring Report ({preview.source})
            </h2>
            <span className="font-mono-tabular text-xs text-[#64748b]">
              Processed in {preview.report.processing_ms} ms
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-3">
              <div className="text-[11px] text-[#64748b]">Total Rows</div>
              <div className="font-mono-tabular text-lg font-bold">{preview.report.total_rows}</div>
            </div>
            <div className="rounded-lg border border-[#bfdbfe] bg-[#eff6ff] p-3">
              <div className="text-[11px] text-[#2563eb]">Valid Rows</div>
              <div className="font-mono-tabular text-lg font-bold text-[#2563eb]">
                {preview.report.valid_rows}
              </div>
            </div>
            <div className="rounded-lg border border-[#fde68a] bg-[#fef3c7] p-3">
              <div className="text-[11px] text-[#d97706]">Duplicate Candidates</div>
              <div className="font-mono-tabular text-lg font-bold text-[#d97706]">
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
                <tr className="border-b border-[#e2e8f0] text-[#64748b]">
                  <th className="py-2 pr-3">Row</th>
                  <th className="py-2 pr-3">Normalized Contact</th>
                  <th className="py-2 pr-3">Score</th>
                  <th className="py-2 pr-3">Status &amp; Warnings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f5f9]">
                {preview.rows.map((r) => (
                  <tr key={r.row_number}>
                    <td className="py-2.5 pr-3 font-mono-tabular">#{r.row_number}</td>
                    <td className="py-2.5 pr-3">
                      <div className="font-bold">
                        {r.normalized.first_name} {r.normalized.last_name}
                      </div>
                      <div className="text-[11px] text-[#64748b]">
                        {r.normalized.email} · {r.normalized.phone ?? 'No phone'} ·{' '}
                        {r.normalized.company_name ?? 'No company'}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono-tabular font-bold text-[#2563eb]">
                      {r.score} ({r.priority_tier})
                    </td>
                    <td className="py-2.5">
                      {!r.valid ? (
                        <span className="inline-flex items-center gap-1 text-red-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {r.errors.join(', ')}
                        </span>
                      ) : r.duplicate_candidates.length > 0 ? (
                        <span className="inline-flex items-center gap-1 text-[#d97706]">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Duplicate ({r.duplicate_candidates[0].match_type})
                        </span>
                      ) : (
                        <span className="font-semibold text-[#2563eb]">Ready to import</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="rounded-xl border border-[#e2e8f0] bg-white p-5">
        <h2 className="text-base font-bold text-[#0f172a]">Import Batch History</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#e2e8f0] text-[#64748b]">
                <th className="py-2">File</th>
                <th className="py-2">Status</th>
                <th className="py-2">Imported</th>
                <th className="py-2">Skipped Dups</th>
                <th className="py-2">Errors</th>
                <th className="py-2">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9]">
              {(jobsQuery.data?.data ?? []).map((j) => (
                <tr key={j.id}>
                  <td className="py-2.5 font-semibold">{j.filename}</td>
                  <td className="py-2.5 font-bold uppercase text-[#2563eb]">{j.status}</td>
                  <td className="py-2.5 font-mono-tabular">{j.imported_count}</td>
                  <td className="py-2.5 font-mono-tabular">{j.skipped_duplicates}</td>
                  <td className="py-2.5 font-mono-tabular">{j.error_count}</td>
                  <td className="py-2.5 text-[#64748b]">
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
