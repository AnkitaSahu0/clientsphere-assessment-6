'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Link2, Plus, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';

interface ContactCompanyLink {
  company_id: string;
  company_name: string;
  role_title: string;
  department: string | null;
  is_primary: boolean;
}

interface ContactRow {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  job_title: string | null;
  personal_phone?: string;
  ssn_last4?: string;
  tax_id?: string;
  companies: ContactCompanyLink[];
}

interface CompanyOption {
  id: string;
  name: string;
}

export default function ContactsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [linkContact, setLinkContact] = useState<ContactRow | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [newContact, setNewContact] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    jobTitle: '',
    companyId: '',
    roleTitle: 'Stakeholder',
  });

  const [linkForm, setLinkForm] = useState({
    companyId: '',
    roleTitle: 'Advisory Board',
    department: '',
    isPrimary: false,
  });

  const contactsQuery = useQuery({
    queryKey: ['contacts', search],
    queryFn: () =>
      apiFetch<{ data: ContactRow[] }>(
        `/contacts${search ? `?search=${encodeURIComponent(search)}` : ''}`
      ),
  });

  const companiesQuery = useQuery({
    queryKey: ['companies-options'],
    queryFn: () => apiFetch<{ data: CompanyOption[] }>('/companies?limit=100'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/contacts', {
        method: 'POST',
        body: JSON.stringify({
          firstName: newContact.firstName,
          lastName: newContact.lastName,
          email: newContact.email,
          phone: newContact.phone || undefined,
          jobTitle: newContact.jobTitle || undefined,
          companyLinks: newContact.companyId
            ? [
                {
                  companyId: newContact.companyId,
                  roleTitle: newContact.roleTitle,
                  isPrimary: true,
                },
              ]
            : undefined,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['contacts'] });
      setShowCreate(false);
      setFormError(null);
    },
    onError: (err) => setFormError(err instanceof ApiError ? err.message : 'Failed to create contact'),
  });

  const addCompanyMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/contacts/${linkContact!.id}/companies`, {
        method: 'POST',
        body: JSON.stringify({
          companyId: linkForm.companyId,
          roleTitle: linkForm.roleTitle,
          department: linkForm.department || undefined,
          isPrimary: linkForm.isPrimary,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['contacts'] });
      setLinkContact(null);
      setFormError(null);
    },
    onError: (err) => setFormError(err instanceof ApiError ? err.message : 'Failed to link company'),
  });

  const unlinkMutation = useMutation({
    mutationFn: ({ contactId, companyId }: { contactId: string; companyId: string }) =>
      apiFetch(`/contacts/${contactId}/companies/${companyId}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['contacts'] }),
  });

  const contacts = contactsQuery.data?.data ?? [];
  const companies = companiesQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0c2d36]">
            Contacts &amp; Multi-Company Relationships
          </h1>
          <p className="text-sm text-[#4a575c]">
            Many-to-many contact associations with role-based sensitive field masking.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setShowCreate(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0f4c5c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0a3540]"
        >
          <Plus className="h-4 w-4" />
          New Contact
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#707d82]" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search contacts..."
          className="w-full rounded-lg border border-[#d6d1c6] bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#0f4c5c]"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {contacts.map((c) => (
          <div
            key={c.id}
            className="flex flex-col justify-between rounded-xl border border-[#e2dfd7] bg-white p-5"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#0c2d36]">
                    {c.first_name} {c.last_name}
                  </h2>
                  <p className="text-xs text-[#4a575c]">{c.job_title ?? 'Contact'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setLinkContact(c);
                    setLinkForm({
                      companyId: companies[0]?.id ?? '',
                      roleTitle: 'Advisor',
                      department: '',
                      isPrimary: false,
                    });
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[#d6d1c6] px-2.5 py-1 text-xs font-semibold text-[#0f4c5c] hover:border-[#0f4c5c]"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Link Company
                </button>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-1 text-xs text-[#4a575c] sm:grid-cols-2">
                <div>Email: {c.email}</div>
                <div>Work Phone: {c.phone ?? '—'}</div>
                <div className="flex items-center gap-1">
                  <ShieldAlert className="h-3.5 w-3.5 text-[#c2610c]" />
                  Personal: <span className="font-mono-tabular">{c.personal_phone ?? '—'}</span>
                </div>
                <div className="flex items-center gap-1">
                  <ShieldAlert className="h-3.5 w-3.5 text-[#c2610c]" />
                  SSN Last4: <span className="font-mono-tabular">{c.ssn_last4 ?? '—'}</span>
                </div>
              </div>

              <div className="mt-4 border-t border-[#efede7] pt-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#707d82]">
                  Associated Companies ({c.companies?.length ?? 0})
                </div>
                <div className="mt-2 space-y-1.5">
                  {(c.companies ?? []).map((link) => (
                    <div
                      key={link.company_id}
                      className="flex items-center justify-between rounded-lg border border-[#e8e5dd] bg-[#fbfaf7] px-3 py-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <Building2 className="h-3.5 w-3.5 text-[#0f4c5c]" />
                        <span className="font-semibold text-[#141c1f]">{link.company_name}</span>
                        <span className="text-[#707d82]">• {link.role_title}</span>
                        {link.is_primary && (
                          <span className="rounded bg-[#eef4f5] px-1.5 py-0.5 text-[10px] font-bold text-[#0f4c5c]">
                            Primary
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={`Unlink ${link.company_name}`}
                        onClick={() =>
                          unlinkMutation.mutate({ contactId: c.id, companyId: link.company_id })
                        }
                        className="text-[#707d82] hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {(!c.companies || c.companies.length === 0) && (
                    <p className="text-xs text-[#707d82]">No companies linked yet.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Create Contact Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#dcd8ce] bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#0c2d36]">Create Contact</h2>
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
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="First Name"
                  value={newContact.firstName}
                  onChange={(e) => setNewContact({ ...newContact, firstName: e.target.value })}
                  className="rounded-lg border border-[#d6d1c6] px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Last Name"
                  value={newContact.lastName}
                  onChange={(e) => setNewContact({ ...newContact, lastName: e.target.value })}
                  className="rounded-lg border border-[#d6d1c6] px-3 py-2 text-sm"
                />
              </div>
              <input
                required
                type="email"
                placeholder="Work Email"
                value={newContact.email}
                onChange={(e) => setNewContact({ ...newContact, email: e.target.value })}
                className="w-full rounded-lg border border-[#d6d1c6] px-3 py-2 text-sm"
              />
              <input
                placeholder="Job Title"
                value={newContact.jobTitle}
                onChange={(e) => setNewContact({ ...newContact, jobTitle: e.target.value })}
                className="w-full rounded-lg border border-[#d6d1c6] px-3 py-2 text-sm"
              />
              <select
                value={newContact.companyId}
                onChange={(e) => setNewContact({ ...newContact, companyId: e.target.value })}
                className="w-full rounded-lg border border-[#d6d1c6] px-3 py-2 text-sm"
              >
                <option value="">Optional Primary Company...</option>
                {companies.map((co) => (
                  <option key={co.id} value={co.id}>
                    {co.name}
                  </option>
                ))}
              </select>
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
                  Save Contact
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Link Additional Company Modal */}
      {linkContact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#dcd8ce] bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#0c2d36]">
              Associate Company to {linkContact.first_name} {linkContact.last_name}
            </h2>
            {formError && (
              <p className="mt-2 rounded bg-red-50 px-3 py-2 text-xs text-red-700">{formError}</p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addCompanyMutation.mutate();
              }}
              className="mt-4 space-y-3"
            >
              <select
                required
                value={linkForm.companyId}
                onChange={(e) => setLinkForm({ ...linkForm, companyId: e.target.value })}
                className="w-full rounded-lg border border-[#d6d1c6] px-3 py-2 text-sm"
              >
                {companies.map((co) => (
                  <option key={co.id} value={co.id}>
                    {co.name}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Role Title (e.g. Board Advisor)"
                value={linkForm.roleTitle}
                onChange={(e) => setLinkForm({ ...linkForm, roleTitle: e.target.value })}
                className="w-full rounded-lg border border-[#d6d1c6] px-3 py-2 text-sm"
              />
              <input
                placeholder="Department (optional)"
                value={linkForm.department}
                onChange={(e) => setLinkForm({ ...linkForm, department: e.target.value })}
                className="w-full rounded-lg border border-[#d6d1c6] px-3 py-2 text-sm"
              />
              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={linkForm.isPrimary}
                  onChange={(e) => setLinkForm({ ...linkForm, isPrimary: e.target.checked })}
                />
                Set as Primary Company
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLinkContact(null)}
                  className="rounded-lg border border-[#d6d1c6] px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addCompanyMutation.isPending}
                  className="rounded-lg bg-[#0f4c5c] px-4 py-2 text-xs font-semibold text-white"
                >
                  Link Company
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
