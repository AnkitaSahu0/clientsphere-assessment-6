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
          <div key={i} className="h-32 animate-pulse rounded-xl border border-[#e1e3dc] bg-white" />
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
        eyebrow="FastAPI Sales Intelligence"
        title="Revenue &amp; Forecasting Dashboard"
        description="Live weighted pipeline, reproducible sales velocity, and explainable lead priority rankings."
        actions={
          <>
            <StatusPill label={`Engine: ${intelligence.source}`} tone="emerald" />
            <StatusPill label={cached ? 'Cache Hit' : 'Live SQL + Python'} tone="carbon" />
          </>
        }
      />

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#e1e3dc] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#687379]">
            <span>Weighted Open Pipeline</span>
            <TrendingUp className="h-4 w-4 text-[#15803d]" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-extrabold text-[#11181c]">
            {fmtCurrency(forecast.weighted_open_pipeline)}
          </div>
          <div className="mt-1 text-xs text-[#434e54]">
            Committed (&ge;70%):{' '}
            <span className="font-mono-tabular font-bold text-[#15803d]">
              {fmtCurrency(forecast.committed_pipeline)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#e1e3dc] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#687379]">
            <span>Closed Won + Projected</span>
            <Briefcase className="h-4 w-4 text-[#15803d]" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-extrabold text-[#15803d]">
            {fmtCurrency(forecast.total_projected_revenue)}
          </div>
          <div className="mt-1 text-xs text-[#434e54]">
            Won: {fmtCurrency(forecast.closed_won_revenue)} · Lost excl:{' '}
            {fmtCurrency(forecast.closed_lost_excluded)}
          </div>
        </div>

        <div className="rounded-xl border border-[#e1e3dc] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#687379]">
            <span>Monthly Sales Velocity</span>
            <Gauge className="h-4 w-4 text-[#b45309]" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-extrabold text-[#11181c]">
            {fmtCurrency(sales_velocity.monthly_velocity)}
          </div>
          <div className="mt-1 text-xs text-[#434e54]">
            Win rate {sales_velocity.win_rate_pct}% · Cycle {sales_velocity.average_sales_cycle_days}d
          </div>
        </div>

        <div className="rounded-xl border border-[#e1e3dc] bg-[#11181c] p-5 text-white">
          <div className="flex items-center justify-between text-xs font-semibold text-[#9ca3af]">
            <span>Active Workspace Queue</span>
            <ListTodo className="h-4 w-4 text-[#4ade80]" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-extrabold text-[#4ade80]">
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
        <section className="rounded-xl border border-[#e1e3dc] bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#11181c]">
                Pipeline Stage Funnel &amp; Weighted Value
              </h2>
              <p className="text-xs text-[#687379]">
                Stage conversion metrics with Closed-Lost excluded from forecasts.
              </p>
            </div>
            <BarChart3 className="h-5 w-5 text-[#15803d]" />
          </div>

          <div className="mt-5 space-y-3.5">
            {pipeline_conversion.map((stage) => {
              const pctWidth = Math.round((stage.total_amount / maxStageAmt) * 100);
              return (
                <div key={stage.stage_id} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#11181c]">
                      {stage.stage_name}{' '}
                      <span className="font-normal text-[#687379]">
                        ({stage.opportunity_count} deals · {stage.probability}%)
                      </span>
                    </span>
                    <span className="font-mono-tabular font-semibold text-[#15803d]">
                      {fmtCurrency(stage.total_amount)} gross / {fmtCurrency(stage.weighted_amount)} wtd
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#eaece6]">
                    <div
                      className="h-full rounded-full bg-[#15803d] transition-all"
                      style={{ width: `${Math.max(pctWidth, stage.opportunity_count > 0 ? 6 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-[#e1e3dc] bg-white p-5 lg:col-span-5">
          <h2 className="text-base font-bold text-[#11181c]">
            Reproducible Velocity Assumptions
          </h2>
          <p className="mt-1 text-xs text-[#687379]">
            Auditable inputs powering sales velocity &amp; forecast calculations.
          </p>

          <div className="mt-4 rounded-lg border border-[#d6d9d0] bg-[#11181c] p-3 font-mono-tabular text-[11px] text-[#86efac]">
            {sales_velocity.formula}
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-[#e1e3dc] bg-[#f8f9f6] p-3">
              <dt className="text-[#687379]">Open Opps</dt>
              <dd className="mt-0.5 font-mono-tabular text-base font-bold">
                {sales_velocity.open_opportunities_count}
              </dd>
            </div>
            <div className="rounded-lg border border-[#e1e3dc] bg-[#f8f9f6] p-3">
              <dt className="text-[#687379]">Avg Deal Size</dt>
              <dd className="mt-0.5 font-mono-tabular text-base font-bold">
                {fmtCurrency(sales_velocity.average_deal_value)}
              </dd>
            </div>
            <div className="rounded-lg border border-[#e1e3dc] bg-[#f8f9f6] p-3">
              <dt className="text-[#687379]">Win Rate</dt>
              <dd className="mt-0.5 font-mono-tabular text-base font-bold">
                {sales_velocity.win_rate_pct}%
              </dd>
            </div>
            <div className="rounded-lg border border-[#e1e3dc] bg-[#ecfdf3] p-3">
              <dt className="text-[#15803d]">Annualized Velocity</dt>
              <dd className="mt-0.5 font-mono-tabular text-base font-bold text-[#15803d]">
                {fmtCurrency(sales_velocity.annualized_velocity)}
              </dd>
            </div>
          </dl>

          <ul className="mt-4 space-y-1.5 text-xs text-[#434e54]">
            {sales_velocity.assumptions.map((a) => (
              <li key={a} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#b45309]" />
                <span>{a}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Lead Priority Queue */}
      <section className="rounded-xl border border-[#e1e3dc] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#11181c]">
              Explainable Lead Priority Queue
            </h2>
            <p className="text-xs text-[#687379]">
              Active non-converted leads ranked with transparent scoring factors.
            </p>
          </div>
          <Link
            href="/leads"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#15803d] hover:underline"
          >
            Manage all leads <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#e1e3dc] text-[#687379]">
                <th className="pb-2.5 font-semibold">Lead</th>
                <th className="pb-2.5 font-semibold">Company</th>
                <th className="pb-2.5 font-semibold">Score / Tier</th>
                <th className="pb-2.5 font-semibold">Explainable Factors</th>
                <th className="pb-2.5 font-semibold">Recommended Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eaece6]">
              {lead_priorities.map((lead) => (
                <tr key={lead.id} className="hover:bg-[#f8f9f6]">
                  <td className="py-3 pr-3">
                    <div className="font-bold text-[#11181c]">{lead.full_name}</div>
                    <div className="text-[11px] text-[#687379]">{lead.email}</div>
                  </td>
                  <td className="py-3 pr-3 text-[#434e54]">{lead.company_name ?? '—'}</td>
                  <td className="py-3 pr-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-tabular text-[11px] font-bold ${
                        lead.priority_tier === 'Hot'
                          ? 'bg-[#fef3c7] text-[#b45309]'
                          : lead.priority_tier === 'Warm'
                          ? 'bg-[#ecfdf3] text-[#15803d]'
                          : 'bg-[#eaece6] text-[#434e54]'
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
                          className="rounded border border-[#e1e3dc] bg-[#f8f9f6] px-1.5 py-0.5 text-[11px] text-[#434e54]"
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 text-[#434e54]">{lead.recommended_action}</td>
                </tr>
              ))}
              {lead_priorities.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[#687379]">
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
