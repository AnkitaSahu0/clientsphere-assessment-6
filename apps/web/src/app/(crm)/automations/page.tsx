'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Play, Plus, RefreshCw, ShieldAlert, Workflow } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { PageHeader, StatusPill } from '@/components/UiPrimitives';

interface RuleRow {
  id: string;
  name: string;
  description: string | null;
  trigger_event: string;
  delay_ms: number;
  max_retries: number;
  is_active: boolean;
}

interface ExecRow {
  id: string;
  rule_name: string;
  trigger_event: string;
  status: string;
  depth: number;
  attempts: number;
  error_message: string | null;
  created_at: string;
}

export default function AutomationsPage() {
  const qc = useQueryClient();
  const [ruleName, setRuleName] = useState('');
  const [triggerEvent, setTriggerEvent] = useState('lead.created');
  const [minScore, setMinScore] = useState('70');
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [testDepth, setTestDepth] = useState('0');
  const [banner, setBanner] = useState<string | null>(null);

  const rulesQuery = useQuery({
    queryKey: ['automation-rules'],
    queryFn: () => apiFetch<{ data: RuleRow[] }>('/automations'),
  });

  const runsQuery = useQuery({
    queryKey: ['automation-runs'],
    queryFn: () =>
      apiFetch<{ data: { executions: ExecRow[]; failedJobs: Array<{ id: string; execution_id: string; error_message: string; resolved_at: string | null }> } }>(
        '/automations/runs'
      ),
  });

  const createRuleMutation = useMutation({
    mutationFn: () =>
      apiFetch('/automations', {
        method: 'POST',
        body: JSON.stringify({
          name: ruleName,
          triggerEvent,
          conditions: minScore ? [{ field: 'score', operator: 'gte', value: Number(minScore) }] : [],
          actions: simulateFailure
            ? [{ type: 'simulate_failure' }]
            : [{ type: 'create_task', title: `Follow-up: ${ruleName}`, priority: 'high' }],
          maxRetries: 1,
        }),
      }),
    onSuccess: () => {
      setRuleName('');
      setBanner('Automation rule created.');
      qc.invalidateQueries({ queryKey: ['automation-rules'] });
    },
    onError: (err) => setBanner(err instanceof ApiError ? err.message : 'Unable to create rule'),
  });

  const toggleMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/automations/${id}/toggle`, { method: 'PATCH' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['automation-rules'] }),
  });

  const testTriggerMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ data: { triggered: number; skippedLoop: number } }>('/automations/test-trigger', {
        method: 'POST',
        body: JSON.stringify({
          triggerEvent,
          depth: Number(testDepth),
          payload: { score: 90, email: 'test@clientsphere.io' },
        }),
      }),
    onSuccess: (res) => {
      setBanner(
        `Trigger dispatched: ${res.data.triggered} executed, ${res.data.skippedLoop} blocked by loop guard.`
      );
      qc.invalidateQueries({ queryKey: ['automation-runs'] });
    },
  });

  const retryMutation = useMutation({
    mutationFn: (executionId: string) =>
      apiFetch(`/automations/runs/${executionId}/retry`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['automation-runs'] }),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workflow Engine"
        title="Workflow Automations &amp; DLQ Recovery"
        description="Idempotent triggers, retries, dead-letter recovery, and depth-3 infinite loop safeguards."
      />

      {banner && (
        <div className="rounded-lg border border-[#bbf7d0] bg-[#ecfdf3] px-4 py-2.5 text-xs font-semibold text-[#15803d]">
          {banner}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-5 lg:col-span-5">
          <div className="rounded-xl border border-[#e1e3dc] bg-white p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#11181c]">
              <Plus className="h-4 w-4 text-[#15803d]" />
              Create Automation Rule
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createRuleMutation.mutate();
              }}
              className="mt-3 space-y-3 text-xs"
            >
              <input
                required
                placeholder="Rule Name"
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                className="w-full rounded-lg border border-[#cfd3c8] px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={triggerEvent}
                  onChange={(e) => setTriggerEvent(e.target.value)}
                  className="rounded-lg border border-[#cfd3c8] px-2.5 py-2"
                >
                  <option value="lead.created">lead.created</option>
                  <option value="opportunity.stage_changed">opportunity.stage_changed</option>
                </select>
                <input
                  type="number"
                  placeholder="Min Score (e.g. 70)"
                  value={minScore}
                  onChange={(e) => setMinScore(e.target.value)}
                  className="rounded-lg border border-[#cfd3c8] px-2.5 py-2"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#434e54]">
                <input
                  type="checkbox"
                  checked={simulateFailure}
                  onChange={(e) => setSimulateFailure(e.target.checked)}
                />
                Simulate downstream timeout (tests Dead-Letter Queue)
              </label>
              <button
                type="submit"
                className="w-full rounded-lg bg-[#15803d] px-4 py-2 font-semibold text-white hover:bg-[#14532d]"
              >
                Save Rule
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-[#e1e3dc] bg-white p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#11181c]">
              <ShieldAlert className="h-4 w-4 text-[#b45309]" />
              Dispatch Test &amp; Loop Safeguard
            </h2>
            <p className="mt-1 text-xs text-[#687379]">
              Set depth &ge; 3 to verify infinite loop suppression (<code>skipped_loop</code>).
            </p>
            <div className="mt-3 flex gap-2">
              <input
                type="number"
                min={0}
                max={6}
                value={testDepth}
                onChange={(e) => setTestDepth(e.target.value)}
                className="w-24 rounded-lg border border-[#cfd3c8] px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => testTriggerMutation.mutate()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#11181c] px-3 py-2 text-xs font-semibold text-[#11181c] hover:bg-[#eaece6]"
              >
                <Play className="h-3.5 w-3.5" />
                Dispatch {triggerEvent}
              </button>
            </div>
          </div>
        </section>

        <section className="space-y-5 lg:col-span-7">
          <div className="rounded-xl border border-[#e1e3dc] bg-white p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#11181c]">
              <Workflow className="h-4 w-4 text-[#15803d]" />
              Configured Rules
            </h2>
            <div className="mt-3 space-y-2">
              {(rulesQuery.data?.data ?? []).map((rule) => (
                <div
                  key={rule.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[#e1e3dc] bg-[#f8f9f6] p-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#11181c]">{rule.name}</div>
                    <div className="font-mono-tabular text-[11px] text-[#687379]">
                      Trigger: {rule.trigger_event} · Retries: {rule.max_retries}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleMutation.mutate(rule.id)}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                      rule.is_active
                        ? 'bg-[#ecfdf3] text-[#15803d]'
                        : 'bg-[#eaece6] text-[#687379]'
                    }`}
                  >
                    {rule.is_active ? 'Active' : 'Paused'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#e1e3dc] bg-white p-5">
            <h2 className="text-base font-bold text-[#11181c]">Execution History &amp; Recovery</h2>
            <div className="mt-3 space-y-2">
              {(runsQuery.data?.data?.executions ?? []).map((ex) => (
                <div
                  key={ex.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#eaece6] px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-bold">{ex.rule_name}</div>
                    <div className="text-[11px] text-[#687379]">
                      {ex.trigger_event} · Depth {ex.depth} · Attempts {ex.attempts}
                      {ex.error_message ? ` · ${ex.error_message}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill
                      label={ex.status}
                      tone={
                        ex.status === 'succeeded'
                          ? 'emerald'
                          : ex.status === 'skipped_loop'
                          ? 'amber'
                          : 'red'
                      }
                    />
                    {(ex.status === 'failed' || ex.status === 'dead_lettered') && (
                      <button
                        type="button"
                        onClick={() => retryMutation.mutate(ex.id)}
                        className="inline-flex items-center gap-1 rounded border border-[#cfd3c8] px-2 py-0.5 text-[11px] font-semibold hover:border-[#15803d]"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Retry
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {(runsQuery.data?.data?.executions ?? []).length === 0 && (
                <p className="text-xs text-[#687379]">No automation runs recorded yet.</p>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
