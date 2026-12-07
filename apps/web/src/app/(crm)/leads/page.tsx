'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, Plus, Search, Sparkles } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { PageHeader, StatusPill } from '@/components/UiPrimitives';

interface LeadRow {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  company_name: string | null;
  job_title: string | null;
  source: string;
  status: string;
  estimated_budget: string | null;
  score: number;
  score_factors: Array<{ factor: string; points: number; reason?: string }>;
  owner_name: string | null;
  version: number;
}

export default function LeadsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [convertTarget, setConvertTarget] = useState<LeadRow | null>(null);
  const [selectedFactors, setSelectedFactors] = useState<LeadRow | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [newLead, setNewLead] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    companyName: '',
    jobTitle: '',
    source: 'inbound_demo',
    estimatedBudget: '75000',
  });

  const [convertForm, setConvertForm] = useState({
    opportunityTitle: '',
    amount: '85000',
  });

  const leadsQuery = useQuery({
    queryKey: ['leads', search, statusFilter],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (statusFilter) qs.set('status', statusFilter);
      return apiFetch<{ data: LeadRow[]; meta: { total: number } }>(`/leads?${qs.toString()}`);
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/leads', {
        method: 'POST',
        body: JSON.stringify({
          firstName: newLead.firstName,
          lastName: newLead.lastName,
          email: newLead.email,
          phone: newLead.phone || undefined,
          companyName: newLead.companyName || undefined,
          jobTitle: newLead.jobTitle || undefined,
          source: newLead.source,
          estimatedBudget: newLead.estimatedBudget ? Number(newLead.estimatedBudget) : undefined,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leads'] });
      qc.invalidateQueries({ queryKey: ['sales-intelligence'] });
      setShowCreate(false);
      setFormError(null);
      setNewLead({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        companyName: '',
        jobTitle: '',
        source: 'inbound_demo',
        estimatedBudget: '75000',
      });
    },
    onError: (err) => setFormError(err instanceof ApiError ? err.message : 'Failed to create lead'),
  });

  const convertMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/leads/${convertTarget!.id}/convert`, {
        method: 'POST',
        body: JSON.stringify({
          opportunityTitle: convertForm.opportunityTitle,
          amount: Number(convertForm.amount) || 0,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leads'] });
      qc.invalidateQueries({ queryKey: ['opportunities'] });
      qc.invalidateQueries({ queryKey: ['sales-intelligence'] });
      setConvertTarget(null);
      setFormError(null);
    },
    onError: (err) => setFormError(err instanceof ApiError ? err.message : 'Conversion failed'),
  });

  const leads = leadsQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Lead Capture & Routing"
        title="Leads &amp; Explainable Scoring"
        description="Deterministic round-robin routed prospects with transparent factor scoring and atomic conversion."
        actions={
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowCreate(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2563eb] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1d4ed8]"
          >
            <Plus className="h-4 w-4" />
            New Lead
          </button>
        }
      />

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748b]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or company..."
            className="w-full rounded-lg border border-[#cbd5e1] bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#2563eb]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-sm outline-none focus:border-[#2563eb]"
        >
          <option value="">All Statuses</option>
          <option value="new">New</option>
          <option value="contacted">Contacted</option>
          <option value="qualified">Qualified</option>
          <option value="converted">Converted</option>
          <option value="unqualified">Unqualified</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-[#e2e8f0] bg-[#f8fafc] text-[#64748b]">
              <tr>
                <th className="px-4 py-3 font-semibold">Prospect</th>
                <th className="px-4 py-3 font-semibold">Company &amp; Title</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Score</th>
                <th className="px-4 py-3 font-semibold">Assigned Owner</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9]">
              {leads.map((lead) => (
                <tr key={lead.id} className="hover:bg-[#f8fafc]">
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#0f172a]">
                      {lead.first_name} {lead.last_name}
                    </div>
                    <div className="text-[11px] text-[#64748b]">{lead.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#0f172a]">{lead.company_name ?? '—'}</div>
                    <div className="text-[11px] text-[#64748b]">{lead.job_title ?? lead.source}</div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusPill
                      label={lead.status}
                      tone={
                        lead.status === 'converted'
                          ? 'emerald'
                          : lead.status === 'qualified'
                          ? 'amber'
                          : 'neutral'
                      }
                    />
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setSelectedFactors(lead)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-1 font-mono-tabular font-bold text-[#0f172a] hover:border-[#2563eb]"
                    >
                      <Sparkles className="h-3 w-3 text-[#d97706]" />
                      {lead.score}/100
                    </button>
                  </td>
                  <td className="px-4 py-3 text-[#475569]">{lead.owner_name ?? 'Unassigned'}</td>
                  <td className="px-4 py-3 text-right">
                    {lead.status !== 'converted' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setFormError(null);
                          setConvertTarget(lead);
                          setConvertForm({
                            opportunityTitle: `${lead.company_name ?? lead.last_name} Enterprise Deal`,
                            amount: lead.estimated_budget || '75000',
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-md bg-[#0f172a] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2563eb]"
                      >
                        <ArrowRightLeft className="h-3 w-3" />
                        Convert
                      </button>
                    ) : (
                      <span className="text-[11px] font-bold text-[#2563eb]">Converted</span>
                    )}
                  </td>
                </tr>
              ))}
              {leads.length === 0 && !leadsQuery.isLoading && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#64748b]">
                    No matching leads found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Lead Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#cbd5e1] bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#0f172a]">Create New Lead</h2>
            {formError && (
              <p className="mt-2 rounded bg-red-50 px-3 py-2 text-xs text-red-700">{formError}</p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate();
              }}
              className="mt-4 grid gap-3 sm:grid-cols-2"
            >
              <input
                required
                placeholder="First Name"
                value={newLead.firstName}
                onChange={(e) => setNewLead({ ...newLead, firstName: e.target.value })}
                className="rounded-lg border border-[#cbd5e1] px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Last Name"
                value={newLead.lastName}
                onChange={(e) => setNewLead({ ...newLead, lastName: e.target.value })}
                className="rounded-lg border border-[#cbd5e1] px-3 py-2 text-sm"
              />
              <input
                required
                type="email"
                placeholder="Work Email"
                value={newLead.email}
                onChange={(e) => setNewLead({ ...newLead, email: e.target.value })}
                className="rounded-lg border border-[#cbd5e1] px-3 py-2 text-sm sm:col-span-2"
              />
              <input
                placeholder="Company Name"
                value={newLead.companyName}
                onChange={(e) => setNewLead({ ...newLead, companyName: e.target.value })}
                className="rounded-lg border border-[#cbd5e1] px-3 py-2 text-sm"
              />
              <input
                placeholder="Job Title (e.g. VP Engineering)"
                value={newLead.jobTitle}
                onChange={(e) => setNewLead({ ...newLead, jobTitle: e.target.value })}
                className="rounded-lg border border-[#cbd5e1] px-3 py-2 text-sm"
              />
              <input
                placeholder="Phone"
                value={newLead.phone}
                onChange={(e) => setNewLead({ ...newLead, phone: e.target.value })}
                className="rounded-lg border border-[#cbd5e1] px-3 py-2 text-sm"
              />
              <input
                type="number"
                placeholder="Estimated Budget ($)"
                value={newLead.estimatedBudget}
                onChange={(e) => setNewLead({ ...newLead, estimatedBudget: e.target.value })}
                className="rounded-lg border border-[#cbd5e1] px-3 py-2 text-sm"
              />
              <select
                value={newLead.source}
                onChange={(e) => setNewLead({ ...newLead, source: e.target.value })}
                className="rounded-lg border border-[#cbd5e1] px-3 py-2 text-sm sm:col-span-2"
              >
                <option value="inbound_demo">Inbound Demo</option>
                <option value="webinar">Webinar</option>
                <option value="partner_referral">Partner Referral</option>
                <option value="website">Website</option>
              </select>

              <div className="mt-2 flex justify-end gap-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-[#cbd5e1] px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="rounded-lg bg-[#2563eb] px-4 py-2 text-xs font-semibold text-white"
                >
                  {createMutation.isPending ? 'Saving...' : 'Create & Score Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Convert Modal */}
      {convertTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#cbd5e1] bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#0f172a]">Convert Lead Atomically</h2>
            <p className="mt-1 text-xs text-[#475569]">
              Creates Company, Contact, M:N relationship, and Opportunity inside one PostgreSQL
              transaction.
            </p>
            {formError && (
              <p className="mt-2 rounded bg-red-50 px-3 py-2 text-xs text-red-700">{formError}</p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                convertMutation.mutate();
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="block text-xs font-bold">Opportunity Title</label>
                <input
                  required
                  value={convertForm.opportunityTitle}
                  onChange={(e) =>
                    setConvertForm({ ...convertForm, opportunityTitle: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-[#cbd5e1] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold">Deal Amount (USD)</label>
                <input
                  required
                  type="number"
                  value={convertForm.amount}
                  onChange={(e) => setConvertForm({ ...convertForm, amount: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#cbd5e1] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConvertTarget(null)}
                  className="rounded-lg border border-[#cbd5e1] px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={convertMutation.isPending}
                  className="rounded-lg bg-[#2563eb] px-4 py-2 text-xs font-semibold text-white"
                >
                  {convertMutation.isPending ? 'Converting...' : 'Confirm Conversion'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Explainable Score Factors Modal */}
      {selectedFactors && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#cbd5e1] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0f172a]">
                Score Breakdown: {selectedFactors.first_name} {selectedFactors.last_name}
              </h2>
              <span className="font-mono-tabular text-lg font-extrabold text-[#2563eb]">
                {selectedFactors.score}/100
              </span>
            </div>
            <ul className="mt-4 space-y-2">
              {(selectedFactors.score_factors ?? []).map((f, idx) => (
                <li
                  key={idx}
                  className="flex items-center justify-between rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#0f172a]">{f.factor}</div>
                    {f.reason && <div className="text-[11px] text-[#64748b]">{f.reason}</div>}
                  </div>
                  <span className="font-mono-tabular font-bold text-[#2563eb]">+{f.points}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedFactors(null)}
                className="rounded-lg bg-[#0f172a] px-4 py-2 text-xs font-semibold text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
