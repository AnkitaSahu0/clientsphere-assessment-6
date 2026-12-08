'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  BarChart3,
  Briefcase,
  Flame,
  Gauge,
  ListTodo,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { PageHeader, StatusPill } from '@/components/UiPrimitives';

interface IntelligenceResponse {
  data: {
    cached: boolean;
    summary: {
      total_leads: number;
      hot_leads: number;
      total_contacts: number;
      total_companies: number;
      open_tasks: number;
    };
    intelligence: {
      source: string;
      pipeline_conversion: Array<{
        stage_id: string;
        stage_name: string;
        probability: number;
        opportunity_count: number;
        total_amount: number;
        weighted_amount: number;
        conversion_from_previous_pct: number;
      }>;
      sales_velocity: {
        open_opportunities_count: number;
        average_deal_value: number;
        win_rate_pct: number;
        average_sales_cycle_days: number;
        monthly_velocity: number;
        annualized_velocity: number;
        formula: string;
        assumptions: string[];
      };
      forecast: {
        closed_won_revenue: number;
        weighted_open_pipeline: number;
        best_case_pipeline: number;
        committed_pipeline: number;
        closed_lost_excluded: number;
        total_projected_revenue: number;
      };
      lead_priorities: Array<{
        id: string;
        full_name: string;
        company_name: string | null;
        email: string;
        score: number;
        priority_tier: 'Hot' | 'Warm' | 'Nurture';
        recommended_action: string;
        top_factors: string[];
      }>;
    };
  };
}

function fmtCurrency(val: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(val || 0);
}

export default function DashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['sales-intelligence'],
    queryFn: () => apiFetch<IntelligenceResponse>('/analytics/intelligence'),
  });

  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-32 animate-pulse rounded-xl border border-[#e2e8f0] bg-white" />
        ))}
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
        Unable to load sales intelligence: {(error as Error)?.message ?? 'API unavailable'}
      </div>
    );
  }

  const { summary, intelligence, cached } = data.data;
  const { forecast, sales_velocity, pipeline_conversion, lead_priorities } = intelligence;
  const maxStageAmt = Math.max(1, ...pipeline_conversion.map((s) => s.total_amount));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Revenue Intelligence"
        title="Revenue &amp; Forecasting Dashboard"
        description="Live weighted pipeline, reproducible sales velocity, and explainable lead priority rankings."
        actions={
          <>
            <StatusPill label={`Engine: ${intelligence.source}`} tone="cobalt" />
            <StatusPill label={cached ? 'Cache Hit' : 'Live SQL + Python'} tone="obsidian" />
          </>
        }
      />

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#64748b]">
            <span>Weighted Open Pipeline</span>
            <TrendingUp className="h-4 w-4 text-[#2563eb]" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-extrabold text-[#0f172a]">
            {fmtCurrency(forecast.weighted_open_pipeline)}
          </div>
          <div className="mt-1 text-xs text-[#475569]">
            Committed (&ge;70%):{' '}
            <span className="font-mono-tabular font-bold text-[#2563eb]">
              {fmtCurrency(forecast.committed_pipeline)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#e2e8f0] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#64748b]">
            <span>Closed Won + Projected</span>
            <Briefcase className="h-4 w-4 text-[#2563eb]" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-extrabold text-[#2563eb]">
            {fmtCurrency(forecast.total_projected_revenue)}
          </div>
          <div className="mt-1 text-xs text-[#475569]">
            Won: {fmtCurrency(forecast.closed_won_revenue)} · Lost excl:{' '}
            {fmtCurrency(forecast.closed_lost_excluded)}
          </div>
        </div>

        <div className="rounded-xl border border-[#e2e8f0] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#64748b]">
            <span>Monthly Sales Velocity</span>
            <Gauge className="h-4 w-4 text-[#d97706]" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-extrabold text-[#0f172a]">
            {fmtCurrency(sales_velocity.monthly_velocity)}
          </div>
          <div className="mt-1 text-xs text-[#475569]">
            Win rate {sales_velocity.win_rate_pct}% · Cycle {sales_velocity.average_sales_cycle_days}d
          </div>
        </div>

        <div className="rounded-xl border border-[#e2e8f0] bg-[#0f172a] p-5 text-white">
          <div className="flex items-center justify-between text-xs font-semibold text-[#9ca3af]">
            <span>Active Workspace Queue</span>
            <ListTodo className="h-4 w-4 text-[#3b82f6]" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-extrabold text-[#3b82f6]">
            {summary.hot_leads} Hot Leads
          </div>
          <div className="mt-1 text-xs text-[#cbd2d6]">
            {summary.open_tasks} open tasks · {summary.total_contacts} contacts ·{' '}
            {summary.total_companies} accounts
          </div>
        </div>
      </div>

      {/* Funnel & Velocity Math */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-[#e2e8f0] bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#0f172a]">
                Pipeline Stage Funnel &amp; Weighted Value
              </h2>
              <p className="text-xs text-[#64748b]">
                Stage conversion metrics with Closed-Lost excluded from forecasts.
              </p>
            </div>
            <BarChart3 className="h-5 w-5 text-[#2563eb]" />
          </div>

          <div className="mt-5 space-y-3.5">
            {pipeline_conversion.map((stage) => {
              const pctWidth = Math.round((stage.total_amount / maxStageAmt) * 100);
              return (
                <div key={stage.stage_id} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#0f172a]">
                      {stage.stage_name}{' '}
                      <span className="font-normal text-[#64748b]">
                        ({stage.opportunity_count} deals · {stage.probability}%)
                      </span>
                    </span>
                    <span className="font-mono-tabular font-semibold text-[#2563eb]">
                      {fmtCurrency(stage.total_amount)} gross / {fmtCurrency(stage.weighted_amount)} wtd
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#f1f5f9]">
                    <div
                      className="h-full rounded-full bg-[#2563eb] transition-all"
                      style={{ width: `${Math.max(pctWidth, stage.opportunity_count > 0 ? 6 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-[#e2e8f0] bg-white p-5 lg:col-span-5">
          <h2 className="text-base font-bold text-[#0f172a]">
            Reproducible Velocity Assumptions
          </h2>
          <p className="mt-1 text-xs text-[#64748b]">
            Auditable inputs powering sales velocity &amp; forecast calculations.
          </p>

          <div className="mt-4 rounded-lg border border-[#cbd5e1] bg-[#0f172a] p-3 font-mono-tabular text-[11px] text-[#93c5fd]">
            {sales_velocity.formula}
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-3">
              <dt className="text-[#64748b]">Open Opps</dt>
              <dd className="mt-0.5 font-mono-tabular text-base font-bold">
                {sales_velocity.open_opportunities_count}
              </dd>
            </div>
            <div className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-3">
              <dt className="text-[#64748b]">Avg Deal Size</dt>
              <dd className="mt-0.5 font-mono-tabular text-base font-bold">
                {fmtCurrency(sales_velocity.average_deal_value)}
              </dd>
            </div>
            <div className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-3">
              <dt className="text-[#64748b]">Win Rate</dt>
              <dd className="mt-0.5 font-mono-tabular text-base font-bold">
                {sales_velocity.win_rate_pct}%
              </dd>
            </div>
            <div className="rounded-lg border border-[#e2e8f0] bg-[#eff6ff] p-3">
              <dt className="text-[#2563eb]">Annualized Velocity</dt>
              <dd className="mt-0.5 font-mono-tabular text-base font-bold text-[#2563eb]">
                {fmtCurrency(sales_velocity.annualized_velocity)}
              </dd>
            </div>
          </dl>

          <ul className="mt-4 space-y-1.5 text-xs text-[#475569]">
            {sales_velocity.assumptions.map((a) => (
              <li key={a} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#d97706]" />
                <span>{a}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Lead Priority Queue */}
      <section className="rounded-xl border border-[#e2e8f0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0f172a]">
              Explainable Lead Priority Queue
            </h2>
            <p className="text-xs text-[#64748b]">
              Active non-converted leads ranked with transparent scoring factors.
            </p>
          </div>
          <Link
            href="/leads"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#2563eb] hover:underline"
          >
            Manage all leads <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#e2e8f0] text-[#64748b]">
                <th className="pb-2.5 font-semibold">Lead</th>
                <th className="pb-2.5 font-semibold">Company</th>
                <th className="pb-2.5 font-semibold">Score / Tier</th>
                <th className="pb-2.5 font-semibold">Explainable Factors</th>
                <th className="pb-2.5 font-semibold">Recommended Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9]">
              {lead_priorities.map((lead) => (
                <tr key={lead.id} className="hover:bg-[#f8fafc]">
                  <td className="py-3 pr-3">
                    <div className="font-bold text-[#0f172a]">{lead.full_name}</div>
                    <div className="text-[11px] text-[#64748b]">{lead.email}</div>
                  </td>
                  <td className="py-3 pr-3 text-[#475569]">{lead.company_name ?? '—'}</td>
                  <td className="py-3 pr-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-tabular text-[11px] font-bold ${
                        lead.priority_tier === 'Hot'
                          ? 'bg-[#fef3c7] text-[#d97706]'
                          : lead.priority_tier === 'Warm'
                          ? 'bg-[#eff6ff] text-[#2563eb]'
                          : 'bg-[#f1f5f9] text-[#475569]'
                      }`}
                    >
                      {lead.priority_tier === 'Hot' && <Flame className="h-3 w-3" />}
                      {lead.score} · {lead.priority_tier}
                    </span>
                  </td>
                  <td className="py-3 pr-3">
                    <div className="flex flex-wrap gap-1">
                      {lead.top_factors.map((f) => (
                        <span
                          key={f}
                          className="rounded border border-[#e2e8f0] bg-[#f8fafc] px-1.5 py-0.5 text-[11px] text-[#475569]"
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 text-[#475569]">{lead.recommended_action}</td>
                </tr>
              ))}
              {lead_priorities.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[#64748b]">
                    No active leads remaining in queue.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
