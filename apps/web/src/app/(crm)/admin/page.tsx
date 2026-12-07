'use client';

import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Lock, Shield } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/components/Providers';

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
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0c2d36]">
            Access Control, Field Policies &amp; Audit
          </h1>
          <p className="text-sm text-[#4a575c]">
            Manage RBAC personas, team sharing rules, field masking policies, and sensitive access
            logs.
          </p>
        </div>
        {user?.role === 'crm_admin' && (
          <button
            type="button"
            onClick={handleBackupDownload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f4c5c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0a3540]"
          >
            <Download className="h-4 w-4" />
            Export Backup Snapshot
          </button>
        )}
      </div>

      {/* Users Table */}
      <section className="rounded-xl border border-[#e2dfd7] bg-white p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-[#0c2d36]">
          <Shield className="h-4 w-4 text-[#0f4c5c]" />
          Organization Users &amp; Roles
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#e8e5dd] text-[#707d82]">
                <th className="py-2">User</th>
                <th className="py-2">Team</th>
                <th className="py-2">Role</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efede7]">
              {(usersQuery.data?.data?.users ?? []).map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5">
                    <div className="font-semibold">{u.full_name}</div>
                    <div className="text-[11px] text-[#707d82]">{u.email}</div>
                  </td>
                  <td className="py-2.5 text-[#4a575c]">{u.team_name ?? '—'}</td>
                  <td className="py-2.5">
                    {user?.role === 'crm_admin' ? (
                      <select
                        value={u.role}
                        onChange={(e) => roleMutation.mutate({ id: u.id, role: e.target.value })}
                        className="rounded border border-[#d6d1c6] bg-[#fbfaf7] px-2 py-1 text-xs"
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
                  <td className="py-2.5 text-emerald-700">{u.is_active ? 'Active' : 'Disabled'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Field Policies & Sharing Rules */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-xl border border-[#e2dfd7] bg-white p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#0c2d36]">
            <Lock className="h-4 w-4 text-[#c2610c]" />
            Field-Level Restrictions
          </h2>
          <div className="mt-3 space-y-2 text-xs">
            {(policiesQuery.data?.data?.fieldPolicies ?? []).map((fp) => (
              <div key={fp.id} className="rounded-lg border border-[#e8e5dd] bg-[#fbfaf7] p-3">
                <div className="font-mono-tabular font-semibold text-[#0c2d36]">
                  {fp.entity_type}.{fp.field_name} ({fp.mask_style})
                </div>
                <div className="mt-1 text-[#4a575c]">
                  Allowed Roles: {fp.allowed_roles.join(', ')}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-[#e2dfd7] bg-white p-5">
          <h2 className="text-base font-bold text-[#0c2d36]">Team Sharing Rules</h2>
          <div className="mt-3 space-y-2 text-xs">
            {(policiesQuery.data?.data?.sharingRules ?? []).map((sr) => (
              <div key={sr.id} className="rounded-lg border border-[#e8e5dd] bg-[#fbfaf7] p-3">
                <div className="font-semibold">
                  {sr.entity_type.toUpperCase()} • {sr.source_team_name ?? 'All Teams'} &rarr;{' '}
                  {sr.target_team_name}
                </div>
                <div className="mt-1 text-[#0f4c5c]">Access Level: {sr.access_level}</div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Audit Logs */}
      {(user?.role === 'crm_admin' || user?.role === 'sales_manager') && (
        <section className="rounded-xl border border-[#e2dfd7] bg-white p-5">
          <h2 className="text-base font-bold text-[#0c2d36]">Immutable Audit Log</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#e8e5dd] text-[#707d82]">
                  <th className="py-2">Action</th>
                  <th className="py-2">Entity</th>
                  <th className="py-2">Actor</th>
                  <th className="py-2">Request ID</th>
                  <th className="py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efede7]">
                {(auditQuery.data?.data ?? []).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 font-mono-tabular font-semibold text-[#0f4c5c]">
                      {log.action}
                    </td>
                    <td className="py-2">{log.entity_type}</td>
                    <td className="py-2">
                      {log.actor_name ?? 'System'} ({log.actor_role ?? 'sys'})
                    </td>
                    <td className="py-2 font-mono-tabular text-[11px] text-[#707d82]">
                      {log.request_id ?? '—'}
                    </td>
                    <td className="py-2 text-[#707d82]">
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
