'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Globe, Plus, Search, Users, Briefcase } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { PageHeader, StatusPill } from '@/components/UiPrimitives';

interface CompanyRow {
  id: string;
  name: string;
  domain: string | null;
  industry: string | null;
  employee_count: number | null;
  country: string | null;
  city: string | null;
  contact_count: number;
  opportunity_count: number;
  owner_name: string | null;
}

interface CompanyDetail extends CompanyRow {
  contacts: Array<{
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    role_title: string;
    is_primary: boolean;
  }>;
  opportunities: Array<{
    id: string;
    title: string;
    amount: string;
    stage_name: string;
    probability: number;
  }>;
}

export default function CompaniesPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    domain: '',
    industry: '',
    employeeCount: '250',
    city: '',
    country: 'US',
  });

  const companiesQuery = useQuery({
    queryKey: ['companies', search],
    queryFn: () =>
      apiFetch<{ data: CompanyRow[] }>(
        `/companies${search ? `?search=${encodeURIComponent(search)}` : ''}`
      ),
  });

  const detailQuery = useQuery({
    queryKey: ['company-detail', selectedId],
    enabled: Boolean(selectedId),
    queryFn: () => apiFetch<{ data: CompanyDetail }>(`/companies/${selectedId}`),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/companies', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name,
          domain: form.domain || undefined,
          industry: form.industry || undefined,
          employeeCount: form.employeeCount ? Number(form.employeeCount) : undefined,
          city: form.city || undefined,
          country: form.country || 'US',
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['companies'] });
      setShowCreate(false);
      setFormError(null);
      setForm({ name: '', domain: '', industry: '', employeeCount: '250', city: '', country: 'US' });
    },
    onError: (err) => setFormError(err instanceof ApiError ? err.message : 'Failed to create company'),
  });

  const companies = companiesQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Accounts Directory"
        title="Companies &amp; Account Hierarchies"
        description="Domain-deduplicated corporate accounts with linked M:N contacts and active deals."
        actions={
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowCreate(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#15803d] px-4 py-2 text-sm font-semibold text-white hover:bg-[#14532d]"
          >
            <Plus className="h-4 w-4" />
            New Company
          </button>
        }
      />

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#687379]" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search company name or domain..."
          className="w-full rounded-lg border border-[#cfd3c8] bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#15803d]"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {companies.map((comp) => (
          <button
            key={comp.id}
            type="button"
            onClick={() => setSelectedId(comp.id)}
            className="flex flex-col justify-between rounded-xl border border-[#e1e3dc] bg-white p-5 text-left transition hover:border-[#15803d]"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#11181c] text-[#4ade80]">
                  <Building2 className="h-4 w-4" />
                </div>
                <StatusPill label={comp.industry ?? 'Enterprise'} tone="neutral" />
              </div>
              <h2 className="mt-3 text-base font-bold text-[#11181c]">{comp.name}</h2>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-[#434e54]">
                <Globe className="h-3.5 w-3.5 text-[#687379]" />
                {comp.domain ?? 'No domain'} · {comp.city ? `${comp.city}, ` : ''}
                {comp.country ?? 'US'}
              </div>
            </div>

            <div className="mt-4 flex items-center gap-4 border-t border-[#eaece6] pt-3 text-xs font-semibold text-[#434e54]">
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-[#15803d]" />
                {comp.contact_count} contacts
              </span>
              <span className="inline-flex items-center gap-1">
                <Briefcase className="h-3.5 w-3.5 text-[#b45309]" />
                {comp.opportunity_count} deals
              </span>
            </div>
          </button>
        ))}
      </div>

      {/* Company Detail Modal */}
      {selectedId && detailQuery.data?.data && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#d6d9d0] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-[#11181c]">{detailQuery.data.data.name}</h2>
                <p className="text-xs text-[#687379]">
                  {detailQuery.data.data.domain} · {detailQuery.data.data.industry}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-lg border border-[#cfd3c8] px-3 py-1 text-xs font-semibold"
              >
                Close
              </button>
            </div>

            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#687379]">
                  Associated Contacts (M:N)
                </h3>
                <div className="mt-2 space-y-2">
                  {detailQuery.data.data.contacts.map((ct) => (
                    <div
                      key={ct.id}
                      className="rounded-lg border border-[#e1e3dc] bg-[#f8f9f6] p-3 text-xs"
                    >
                      <div className="font-bold text-[#11181c]">
                        {ct.first_name} {ct.last_name}
                      </div>
                      <div className="text-[#434e54]">{ct.role_title}</div>
                      <div className="text-[11px] text-[#687379]">{ct.email}</div>
                    </div>
                  ))}
                  {detailQuery.data.data.contacts.length === 0 && (
                    <p className="text-xs text-[#687379]">No contacts linked.</p>
                  )}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#687379]">
                  Opportunities
                </h3>
                <div className="mt-2 space-y-2">
                  {detailQuery.data.data.opportunities.map((op) => (
                    <div
                      key={op.id}
                      className="rounded-lg border border-[#e1e3dc] bg-[#f8f9f6] p-3 text-xs"
                    >
                      <div className="font-bold text-[#11181c]">{op.title}</div>
                      <div className="mt-1 flex justify-between text-[#434e54]">
                        <span>{op.stage_name}</span>
                        <span className="font-mono-tabular font-bold text-[#15803d]">
                          ${Number(op.amount).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  ))}
                  {detailQuery.data.data.opportunities.length === 0 && (
                    <p className="text-xs text-[#687379]">No opportunities linked.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Company Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#d6d9d0] bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#11181c]">Create Company</h2>
            {formError && (
              <p className="mt-2 rounded bg-red-50 px-3 py-2 text-xs text-red-700">{formError}</p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate();
              }}
              className="mt-4 space-y-3"
            >
              <input
                required
                placeholder="Company Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-lg border border-[#cfd3c8] px-3 py-2 text-sm"
              />
              <input
                placeholder="Domain (e.g. acme.io)"
                value={form.domain}
                onChange={(e) => setForm({ ...form, domain: e.target.value })}
                className="w-full rounded-lg border border-[#cfd3c8] px-3 py-2 text-sm"
              />
              <input
                placeholder="Industry"
                value={form.industry}
                onChange={(e) => setForm({ ...form, industry: e.target.value })}
                className="w-full rounded-lg border border-[#cfd3c8] px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="City"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="rounded-lg border border-[#cfd3c8] px-3 py-2 text-sm"
                />
                <input
                  placeholder="Country"
                  value={form.country}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                  className="rounded-lg border border-[#cfd3c8] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-[#cfd3c8] px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="rounded-lg bg-[#15803d] px-4 py-2 text-xs font-semibold text-white"
                >
                  Save Company
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
