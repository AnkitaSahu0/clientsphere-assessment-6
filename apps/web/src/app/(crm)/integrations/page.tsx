'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Mail, ShieldCheck } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { PageHeader, StatusPill } from '@/components/UiPrimitives';

export default function IntegrationsPage() {
  const qc = useQueryClient();
  const [emailTo, setEmailTo] = useState('h.lindqvist@northstarlogistics.com');
  const [emailSubject, setEmailSubject] = useState('Q4 Architecture Follow-Up');
  const [emailBody, setEmailBody] = useState('Sharing our SOC2 compliance pack.');
  const [calTitle, setCalTitle] = useState('Executive Alignment Call');
  const [calEmail, setCalEmail] = useState('dbrooks@helioscloud.io');
  const [feedback, setFeedback] = useState<string | null>(null);

  const logsQuery = useQuery({
    queryKey: ['integration-logs'],
    queryFn: () =>
      apiFetch<{
        data: {
          events: Array<{
            id: string;
            provider: string;
            direction: string;
            status: string;
            created_at: string;
            error_message: string | null;
          }>;
          consents: Array<{
            id: string;
            channel: string;
            status: string;
            source: string;
            contact_email: string | null;
            lead_email: string | null;
          }>;
        };
      }>('/integrations/logs'),
  });

  const emailMutation = useMutation({
    mutationFn: () =>
      apiFetch('/integrations/email/send', {
        method: 'POST',
        body: JSON.stringify({ to: emailTo, subject: emailSubject, body: emailBody }),
      }),
    onSuccess: () => {
      setFeedback('Email dispatched through Email Delivery Gateway.');
      qc.invalidateQueries({ queryKey: ['integration-logs'] });
    },
    onError: (err) => setFeedback(err instanceof ApiError ? err.message : 'Email failed'),
  });

  const calMutation = useMutation({
    mutationFn: () =>
      apiFetch('/integrations/calendar/events', {
        method: 'POST',
        body: JSON.stringify({
          title: calTitle,
          attendeeEmail: calEmail,
          startsAt: new Date(Date.now() + 86400000).toISOString(),
          durationMinutes: 45,
        }),
      }),
    onSuccess: () => {
      setFeedback('Calendar invitation generated in Calendar Sync Gateway.');
      qc.invalidateQueries({ queryKey: ['integration-logs'] });
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="External Connectivity"
        title="External Integrations &amp; Consent"
        description="Email and calendar sandboxes, HMAC-SHA256 telephony webhooks, lead capture endpoints, and opt-out enforcement."
      />

      {feedback && (
        <div className="rounded-lg border border-[#bfdbfe] bg-[#eff6ff] px-4 py-2.5 text-xs font-semibold text-[#2563eb]">
          {feedback}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-xl border border-[#e2e8f0] bg-white p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#0f172a]">
            <Mail className="h-4 w-4 text-[#2563eb]" />
            Email Delivery Gateway
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              emailMutation.mutate();
            }}
            className="mt-3 space-y-2.5 text-xs"
          >
            <input
              required
              type="email"
              value={emailTo}
              onChange={(e) => setEmailTo(e.target.value)}
              className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2"
            />
            <input
              required
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2"
            />
            <textarea
              rows={3}
              value={emailBody}
              onChange={(e) => setEmailBody(e.target.value)}
              className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#2563eb] px-4 py-2 font-semibold text-white hover:bg-[#1d4ed8]"
            >
              Send Email
            </button>
          </form>
        </section>

        <section className="rounded-xl border border-[#e2e8f0] bg-white p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#0f172a]">
            <Calendar className="h-4 w-4 text-[#d97706]" />
            Calendar Sync Gateway
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              calMutation.mutate();
            }}
            className="mt-3 space-y-2.5 text-xs"
          >
            <input
              required
              value={calTitle}
              onChange={(e) => setCalTitle(e.target.value)}
              className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2"
            />
            <input
              required
              type="email"
              value={calEmail}
              onChange={(e) => setCalEmail(e.target.value)}
              className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#0f172a] px-4 py-2 font-semibold text-white hover:bg-[#2563eb]"
            >
              Schedule Meeting
            </button>
          </form>

          <div className="mt-5 border-t border-[#f1f5f9] pt-4">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#64748b]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#2563eb]" />
              Consent Registry
            </h3>
            <div className="mt-2 space-y-1.5 text-xs">
              {(logsQuery.data?.data?.consents ?? []).map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded bg-[#f8fafc] px-2.5 py-1.5"
                >
                  <span>
                    {c.contact_email ?? c.lead_email} ({c.channel})
                  </span>
                  <StatusPill
                    label={c.status}
                    tone={c.status === 'opted_in' ? 'emerald' : 'red'}
                  />
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-[#e2e8f0] bg-white p-5">
        <h2 className="text-base font-bold text-[#0f172a]">Integration Event Log</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#e2e8f0] text-[#64748b]">
                <th className="py-2">Provider</th>
                <th className="py-2">Direction</th>
                <th className="py-2">Status</th>
                <th className="py-2">Details</th>
                <th className="py-2">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9]">
              {(logsQuery.data?.data?.events ?? []).map((ev) => (
                <tr key={ev.id}>
                  <td className="py-2 font-mono-tabular font-semibold">{ev.provider}</td>
                  <td className="py-2">{ev.direction}</td>
                  <td className="py-2">
                    <StatusPill label={ev.status} tone={ev.status === 'delivered' ? 'emerald' : 'red'} />
                  </td>
                  <td className="py-2 text-[#64748b]">{ev.error_message ?? 'OK'}</td>
                  <td className="py-2 text-[#64748b]">{new Date(ev.created_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
