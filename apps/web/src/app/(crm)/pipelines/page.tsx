'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ExternalLink, Plus, Users } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';

interface Stage {
  id: string;
  name: string;
  position: number;
  probability: number;
  is_won: boolean;
  is_lost: boolean;
}

interface Pipeline {
  id: string;
  name: string;
  stages: Stage[];
}

interface Opportunity {
  id: string;
  title: string;
  company_name: string;
  stage_id: string;
  stage_name: string;
  amount: string;
  owner_name: string;
  version: number;
  team_members: Array<{ user_id: string; full_name: string; split_pct: number }>;
}

export default function PipelinesPage() {
  const qc = useQueryClient();
  const [draggedOpp, setDraggedOpp] = useState<Opportunity | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newOpp, setNewOpp] = useState({ title: '', companyId: '', amount: '65000' });

  const pipelinesQuery = useQuery({
    queryKey: ['pipelines'],
    queryFn: () => apiFetch<{ data: Pipeline[] }>('/pipelines'),
  });

  const oppsQuery = useQuery({
    queryKey: ['opportunities'],
    queryFn: () => apiFetch<{ data: Opportunity[] }>('/opportunities?limit=100'),
  });

  const companiesQuery = useQuery({
    queryKey: ['companies-options'],
    queryFn: () => apiFetch<{ data: Array<{ id: string; name: string }> }>('/companies?limit=100'),
  });

  const moveStageMutation = useMutation({
    mutationFn: ({ opp, targetStageId }: { opp: Opportunity; targetStageId: string }) =>
      apiFetch(`/opportunities/${opp.id}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ stageId: targetStageId, version: opp.version }),
      }),
    onSuccess: () => {
      setMoveError(null);
      qc.invalidateQueries({ queryKey: ['opportunities'] });
      qc.invalidateQueries({ queryKey: ['sales-intelligence'] });
    },
    onError: (err) => setMoveError(err instanceof ApiError ? err.message : 'Unable to move stage'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/opportunities', {
        method: 'POST',
        body: JSON.stringify({
          title: newOpp.title,
          companyId: newOpp.companyId,
          amount: Number(newOpp.amount) || 0,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['opportunities'] });
      qc.invalidateQueries({ queryKey: ['sales-intelligence'] });
      setShowCreate(false);
      setNewOpp({ title: '', companyId: '', amount: '65000' });
    },
    onError: (err) => setMoveError(err instanceof ApiError ? err.message : 'Create failed'),
  });

  const pipeline = pipelinesQuery.data?.data?.[0];
  const stages = pipeline?.stages ?? [];
  const opps = oppsQuery.data?.data ?? [];
  const companies = companiesQuery.data?.data ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0c2d36]">
            {pipeline?.name ?? 'Sales Pipeline Kanban'}
          </h1>
          <p className="text-sm text-[#4a575c]">
            Drag cards or use the stage selector on any deal to progress opportunities with
            optimistic locking.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setMoveError(null);
            setNewOpp({ title: '', companyId: companies[0]?.id ?? '', amount: '65000' });
            setShowCreate(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0f4c5c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0a3540]"
        >
          <Plus className="h-4 w-4" />
          New Opportunity
        </button>
      </div>

      {moveError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {moveError}
        </div>
      )}

      {/* Horizontal Kanban Board on desktop, responsive stacked/scrollable columns on mobile */}
      <div className="flex gap-4 overflow-x-auto pb-4">
        {stages.map((stage) => {
          const stageOpps = opps.filter((o) => o.stage_id === stage.id);
          const stageSum = stageOpps.reduce((sum, o) => sum + Number(o.amount), 0);
          return (
            <div
              key={stage.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (draggedOpp && draggedOpp.stage_id !== stage.id) {
                  moveStageMutation.mutate({ opp: draggedOpp, targetStageId: stage.id });
                }
                setDraggedOpp(null);
              }}
              className="flex w-72 shrink-0 flex-col rounded-xl border border-[#dcd8ce] bg-[#efede7]/70 p-3 sm:w-80"
            >
              <div className="flex items-center justify-between border-b border-[#dcd8ce] pb-2.5">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#0c2d36]">
                    {stage.name}
                  </h2>
                  <p className="font-mono-tabular text-[11px] text-[#707d82]">
                    {stageOpps.length} deals • ${stageSum.toLocaleString()}
                  </p>
                </div>
                <span className="rounded bg-white px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-[#0f4c5c]">
                  {stage.probability}%
                </span>
              </div>

              <div className="mt-3 space-y-2.5">
                {stageOpps.map((opp) => (
                  <div
                    key={opp.id}
                    draggable
                    onDragStart={() => setDraggedOpp(opp)}
                    className="cursor-grab rounded-xl border border-[#e2dfd7] bg-white p-3.5 shadow-xs transition hover:border-[#0f4c5c]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/opportunities/${opp.id}`}
                        className="text-xs font-bold text-[#0c2d36] hover:text-[#0f4c5c] hover:underline"
                      >
                        {opp.title}
                      </Link>
                      <Link
                        href={`/opportunities/${opp.id}`}
                        aria-label={`Open ${opp.title}`}
                        className="text-[#707d82] hover:text-[#0f4c5c]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                    <div className="mt-1 text-[11px] text-[#4a575c]">{opp.company_name}</div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="font-mono-tabular text-sm font-bold text-[#0f4c5c]">
                        ${Number(opp.amount).toLocaleString()}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#707d82]">
                        <Users className="h-3 w-3" />
                        {opp.team_members?.length || 1}
                      </span>
                    </div>

                    {/* Accessible & Mobile-Friendly Stage Selector */}
                    <div className="mt-3 border-t border-[#efede7] pt-2">
                      <label className="sr-only" htmlFor={`stage-${opp.id}`}>
                        Move stage for {opp.title}
                      </label>
                      <select
                        id={`stage-${opp.id}`}
                        value={opp.stage_id}
                        onChange={(e) =>
                          moveStageMutation.mutate({ opp, targetStageId: e.target.value })
                        }
                        className="w-full rounded border border-[#d6d1c6] bg-[#fbfaf7] px-2 py-1 text-[11px] font-medium text-[#141c1f]"
                      >
                        {stages.map((s) => (
                          <option key={s.id} value={s.id}>
                            Stage: {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
                {stageOpps.length === 0 && (
                  <div className="rounded-lg border border-dashed border-[#cfc9be] py-6 text-center text-[11px] text-[#707d82]">
                    Drop opportunity here
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#dcd8ce] bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#0c2d36]">New Opportunity</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate();
              }}
              className="mt-4 space-y-3"
            >
              <input
                required
                placeholder="Opportunity Title"
                value={newOpp.title}
                onChange={(e) => setNewOpp({ ...newOpp, title: e.target.value })}
                className="w-full rounded-lg border border-[#d6d1c6] px-3 py-2 text-sm"
              />
              <select
                required
                value={newOpp.companyId}
                onChange={(e) => setNewOpp({ ...newOpp, companyId: e.target.value })}
                className="w-full rounded-lg border border-[#d6d1c6] px-3 py-2 text-sm"
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                required
                type="number"
                placeholder="Amount (USD)"
                value={newOpp.amount}
                onChange={(e) => setNewOpp({ ...newOpp, amount: e.target.value })}
                className="w-full rounded-lg border border-[#d6d1c6] px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-[#d6d1c6] px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="rounded-lg bg-[#0f4c5c] px-4 py-2 text-xs font-semibold text-white"
                >
                  Create Deal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
