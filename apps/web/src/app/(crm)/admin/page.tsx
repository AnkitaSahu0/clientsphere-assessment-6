'use client';

import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Lock, Shield } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/components/Providers';
import { PageHeader, StatusPill } from '@/components/UiPrimitives';

export default function AdminPage() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const usersQuery = useQuery({
    queryKey: ['admin-users'],
    queryFn: () =>
      apiFetch<{
        data: {
          users: Array<{
            id: string;
            full_name: string;
            email: string;
            role: string;
            team_name: string | null;
            is_active: boolean;
          }>;
        };
      }>('/admin/users'),
  });

  const policiesQuery = useQuery({
    queryKey: ['admin-policies'],
    queryFn: () =>
      apiFetch<{
        data: {
          sharingRules: Array<{
            id: string;
            entity_type: string;
            source_team_name: string | null;
            target_team_name: string;
            access_level: string;
          }>;
          fieldPolicies: Array<{
            id: string;
            entity_type: string;
            field_name: string;
            allowed_roles: string[];
            mask_style: string;
          }>;
        };
      }>('/admin/policies'),
  });

  const auditQuery = useQuery({
    queryKey: ['admin-audit'],
    enabled: user?.role === 'crm_admin' || user?.role === 'sales_manager',
    queryFn: () =>
      apiFetch<{
        data: Array<{
          id: string;
          action: string;
          entity_type: string;
          actor_name: string | null;
          actor_role: string | null;
          request_id: string | null;
          created_at: string;
        }>;
      }>('/admin/audit-logs'),
  });

  const roleMutation = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) =>
      apiFetch(`/admin/users/${id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  async function handleBackupDownload() {
    const res = await apiFetch<{ data: unknown }>('/admin/backup-snapshot');
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clientsphere-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Governance &amp; Security"
        title="Access Control, Field Policies &amp; Audit"
        description="Manage RBAC personas, team sharing rules, field masking policies, and sensitive access audit logs."
        actions={
          user?.role === 'crm_admin' ? (
            <button
              type="button"
              onClick={handleBackupDownload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#11181c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#15803d]"
            >
              <Download className="h-4 w-4" />
              Export Backup Snapshot
            </button>
          ) : null
        }
      />

      <section className="rounded-xl border border-[#e1e3dc] bg-white p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-[#11181c]">
          <Shield className="h-4 w-4 text-[#15803d]" />
          Organization Users &amp; Roles
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#e1e3dc] text-[#687379]">
                <th className="py-2">User</th>
                <th className="py-2">Team</th>
                <th className="py-2">Role</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eaece6]">
              {(usersQuery.data?.data?.users ?? []).map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5">
                    <div className="font-bold">{u.full_name}</div>
                    <div className="text-[11px] text-[#687379]">{u.email}</div>
                  </td>
                  <td className="py-2.5 text-[#434e54]">{u.team_name ?? '—'}</td>
                  <td className="py-2.5">
                    {user?.role === 'crm_admin' ? (
                      <select
                        value={u.role}
                        onChange={(e) => roleMutation.mutate({ id: u.id, role: e.target.value })}
                        className="rounded border border-[#cfd3c8] bg-[#f8f9f6] px-2 py-1 text-xs"
                      >
                        <option value="crm_admin">crm_admin</option>
                        <option value="sales_manager">sales_manager</option>
                        <option value="sales_rep">sales_rep</option>
                        <option value="marketing_user">marketing_user</option>
                        <option value="support_user">support_user</option>
                      </select>
                    ) : (
                      <span className="font-mono-tabular font-semibold">{u.role}</span>
                    )}
                  </td>
                  <td className="py-2.5">
                    <StatusPill label={u.is_active ? 'Active' : 'Disabled'} tone={u.is_active ? 'emerald' : 'red'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-xl border border-[#e1e3dc] bg-white p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#11181c]">
            <Lock className="h-4 w-4 text-[#b45309]" />
            Field-Level Restrictions
          </h2>
          <div className="mt-3 space-y-2 text-xs">
            {(policiesQuery.data?.data?.fieldPolicies ?? []).map((fp) => (
              <div key={fp.id} className="rounded-lg border border-[#e1e3dc] bg-[#f8f9f6] p-3">
                <div className="font-mono-tabular font-bold text-[#11181c]">
                  {fp.entity_type}.{fp.field_name} ({fp.mask_style})
                </div>
                <div className="mt-1 text-[#434e54]">
                  Allowed Roles: {fp.allowed_roles.join(', ')}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-[#e1e3dc] bg-white p-5">
          <h2 className="text-base font-bold text-[#11181c]">Team Sharing Rules</h2>
          <div className="mt-3 space-y-2 text-xs">
            {(policiesQuery.data?.data?.sharingRules ?? []).map((sr) => (
              <div key={sr.id} className="rounded-lg border border-[#e1e3dc] bg-[#f8f9f6] p-3">
                <div className="font-bold">
                  {sr.entity_type.toUpperCase()} · {sr.source_team_name ?? 'All Teams'} &rarr;{' '}
                  {sr.target_team_name}
                </div>
                <div className="mt-1 font-semibold text-[#15803d]">
                  Access Level: {sr.access_level}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {(user?.role === 'crm_admin' || user?.role === 'sales_manager') && (
        <section className="rounded-xl border border-[#e1e3dc] bg-white p-5">
          <h2 className="text-base font-bold text-[#11181c]">Immutable Audit Log</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#e1e3dc] text-[#687379]">
                  <th className="py-2">Action</th>
                  <th className="py-2">Entity</th>
                  <th className="py-2">Actor</th>
                  <th className="py-2">Request ID</th>
                  <th className="py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eaece6]">
                {(auditQuery.data?.data ?? []).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 font-mono-tabular font-bold text-[#15803d]">
                      {log.action}
                    </td>
                    <td className="py-2">{log.entity_type}</td>
                    <td className="py-2">
                      {log.actor_name ?? 'System'} ({log.actor_role ?? 'sys'})
                    </td>
                    <td className="py-2 font-mono-tabular text-[11px] text-[#687379]">
                      {log.request_id ?? '—'}
                    </td>
                    <td className="py-2 text-[#687379]">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
