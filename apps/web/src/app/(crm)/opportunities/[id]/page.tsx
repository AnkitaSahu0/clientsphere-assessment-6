'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, History, Plus, Trash2, Users } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';

interface OpportunityDetail {
  id: string;
  title: string;
  company_name: string;
  primary_contact_name: string | null;
  stage_name: string;
  probability: number;
  amount: string;
  internal_margin_pct?: string;
  owner_name: string;
  version: number;
  team_members: Array<{
    user_id: string;
    full_name: string;
    email: string;
    role: string;
    split_pct: string;
    can_edit: boolean;
  }>;
  activities: Array<{
    id: string;
    activity_type: string;
    subject: string;
    body: string | null;
    occurred_at: string;
    created_by_name: string | null;
  }>;
  audit_history: Array<{
    id: string;
    action: string;
    actor_name: string | null;
    created_at: string;
    changes: Record<string, unknown>;
  }>;
}

export default function OpportunityDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [teamError, setTeamError] = useState<string | null>(null);
  const [memberForm, setMemberForm] = useState({
    userId: '',
    role: 'co_seller',
    splitPct: '20',
  });
  const [activityForm, setActivityForm] = useState({
    activityType: 'call',
    subject: '',
    body: '',
  });

  const detailQuery = useQuery({
    queryKey: ['opportunity', id],
    queryFn: () => apiFetch<{ data: OpportunityDetail }>(`/opportunities/${id}`),
  });

  const usersQuery = useQuery({
    queryKey: ['org-users'],
    queryFn: () =>
      apiFetch<{ data: { users: Array<{ id: string; full_name: string; role: string }> } }>(
        '/admin/users'
      ),
  });

  const addTeamMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/opportunities/${id}/team`, {
        method: 'POST',
        body: JSON.stringify({
          userId: memberForm.userId,
          role: memberForm.role,
          splitPct: Number(memberForm.splitPct),
          canEdit: true,
        }),
      }),
    onSuccess: () => {
      setTeamError(null);
      qc.invalidateQueries({ queryKey: ['opportunity', id] });
    },
    onError: (err) => setTeamError(err instanceof ApiError ? err.message : 'Unable to add collaborator'),
  });

  const removeTeamMutation = useMutation({
    mutationFn: (userId: string) =>
      apiFetch(`/opportunities/${id}/team/${userId}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['opportunity', id] }),
  });

  const addActivityMutation = useMutation({
    mutationFn: () =>
      apiFetch('/activities', {
        method: 'POST',
        body: JSON.stringify({
          entityType: 'opportunity',
          entityId: id,
          activityType: activityForm.activityType,
          subject: activityForm.subject,
          body: activityForm.body || undefined,
        }),
      }),
    onSuccess: () => {
      setActivityForm({ activityType: 'call', subject: '', body: '' });
      qc.invalidateQueries({ queryKey: ['opportunity', id] });
    },
  });

  if (detailQuery.isLoading) {
    return <div className="h-48 animate-pulse rounded-xl bg-white" />;
  }

  const opp = detailQuery.data?.data;
  if (!opp) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Opportunity unavailable or restricted.
      </div>
    );
  }

  const users = usersQuery.data?.data?.users ?? [];
  const totalSplit = opp.team_members.reduce((sum, m) => sum + Number(m.split_pct), 0);

  return (
    <div className="space-y-6">
      <Link
        href="/pipelines"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4a575c] hover:text-[#0f4c5c]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Pipeline Kanban
      </Link>

      <div className="rounded-xl border border-[#e2dfd7] bg-white p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <span className="rounded bg-[#eef4f5] px-2.5 py-0.5 text-xs font-semibold text-[#0f4c5c]">
              {opp.stage_name} ({opp.probability}%)
            </span>
            <h1 className="mt-2 text-2xl font-bold text-[#0c2d36]">{opp.title}</h1>
            <p className="mt-1 text-sm text-[#4a575c]">
              {opp.company_name} • Primary Contact: {opp.primary_contact_name ?? '—'} • Lead Owner:{' '}
              {opp.owner_name}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <div className="text-xs text-[#707d82]">Deal Amount</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#0f4c5c]">
              ${Number(opp.amount).toLocaleString()}
            </div>
            {opp.internal_margin_pct !== undefined && (
              <div className="text-xs text-[#c2610c]">
                Internal Margin: {opp.internal_margin_pct}%
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Opportunity Team Collaborators */}
        <section className="rounded-xl border border-[#e2dfd7] bg-white p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#0c2d36]">
              <Users className="h-4 w-4 text-[#0f4c5c]" />
              Opportunity Team ({totalSplit}% allocated)
            </h2>
          </div>
          {teamError && (
            <p className="mt-2 rounded bg-red-50 px-3 py-2 text-xs text-red-700">{teamError}</p>
          )}
          <div className="mt-4 space-y-2">
            {opp.team_members.map((m) => (
              <div
                key={m.user_id}
                className="flex items-center justify-between rounded-lg border border-[#e8e5dd] bg-[#fbfaf7] px-3 py-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-[#141c1f]">{m.full_name}</div>
                  <div className="text-[11px] text-[#707d82]">{m.role}</div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono-tabular font-bold text-[#0f4c5c]">
                    {m.split_pct}%
                  </span>
                  <button
                    type="button"
                    onClick={() => removeTeamMutation.mutate(m.user_id)}
                    className="text-[#707d82] hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              addTeamMutation.mutate();
            }}
            className="mt-4 space-y-2 border-t border-[#efede7] pt-4"
          >
            <div className="text-xs font-semibold text-[#141c1f]">Add / Update Collaborator</div>
            <select
              required
              value={memberForm.userId}
              onChange={(e) => setMemberForm({ ...memberForm, userId: e.target.value })}
              className="w-full rounded-lg border border-[#d6d1c6] px-3 py-2 text-xs"
            >
              <option value="">Select team member...</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name} ({u.role})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={memberForm.role}
                onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value })}
                className="rounded-lg border border-[#d6d1c6] px-2.5 py-2 text-xs"
              >
                <option value="co_seller">Co-Seller</option>
                <option value="solutions_engineer">Solutions Engineer</option>
                <option value="executive_sponsor">Executive Sponsor</option>
                <option value="lead_owner">Lead Owner</option>
              </select>
              <input
                type="number"
                min={0}
                max={100}
                value={memberForm.splitPct}
                onChange={(e) => setMemberForm({ ...memberForm, splitPct: e.target.value })}
                placeholder="Split %"
                className="rounded-lg border border-[#d6d1c6] px-2.5 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={addTeamMutation.isPending}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0f4c5c] px-3 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Save Collaborator
            </button>
          </form>
        </section>

        {/* Activity Timeline & Audit History */}
        <section className="space-y-6 lg:col-span-7">
          <div className="rounded-xl border border-[#e2dfd7] bg-white p-5">
            <h2 className="text-base font-bold text-[#0c2d36]">Activity Timeline</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addActivityMutation.mutate();
              }}
              className="mt-3 grid gap-2 sm:grid-cols-4"
            >
              <select
                value={activityForm.activityType}
                onChange={(e) =>
                  setActivityForm({ ...activityForm, activityType: e.target.value })
                }
                className="rounded-lg border border-[#d6d1c6] px-2.5 py-2 text-xs"
              >
                <option value="call">Call</option>
                <option value="email">Email</option>
                <option value="meeting">Meeting</option>
                <option value="note">Note</option>
                <option value="followup">Follow-up</option>
              </select>
              <input
                required
                placeholder="Subject..."
                value={activityForm.subject}
                onChange={(e) => setActivityForm({ ...activityForm, subject: e.target.value })}
                className="rounded-lg border border-[#d6d1c6] px-3 py-2 text-xs sm:col-span-2"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#0f4c5c] px-3 py-2 text-xs font-semibold text-white"
              >
                Log Activity
              </button>
            </form>

            <div className="mt-4 space-y-2.5">
              {opp.activities.map((a) => (
                <div
                  key={a.id}
                  className="rounded-lg border border-[#e8e5dd] bg-[#fbfaf7] p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#141c1f]">
                      [{a.activity_type.toUpperCase()}] {a.subject}
                    </span>
                    <span className="text-[11px] text-[#707d82]">
                      {new Date(a.occurred_at).toLocaleString()}
                    </span>
                  </div>
                  {a.body && <p className="mt-1 text-[#4a575c]">{a.body}</p>}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#e2dfd7] bg-white p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#0c2d36]">
              <History className="h-4 w-4 text-[#c2610c]" />
              Audit History
            </h2>
            <div className="mt-3 space-y-2">
              {opp.audit_history.map((h) => (
                <div
                  key={h.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#efede7] px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono-tabular font-semibold text-[#0f4c5c]">
                      {h.action}
                    </span>{' '}
                    <span className="text-[#4a575c]">by {h.actor_name ?? 'System'}</span>
                  </div>
                  <span className="text-[11px] text-[#707d82]">
                    {new Date(h.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
