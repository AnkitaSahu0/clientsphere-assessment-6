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
          <div key={i} className="h-28 animate-pulse rounded-xl border border-[#e2dfd7] bg-white" />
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
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0c2d36]">
            Revenue &amp; Sales Intelligence
          </h1>
          <p className="text-sm text-[#4a575c]">
            Weighted pipeline forecast, sales velocity metrics, and prioritized lead queue.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-md border border-[#d6d1c6] bg-white px-2.5 py-1 font-mono-tabular text-[#4a575c]">
            Engine: {intelligence.source}
          </span>
          <span className="rounded-md border border-[#d6d1c6] bg-white px-2.5 py-1 font-mono-tabular text-[#4a575c]">
            {cached ? 'Cache Hit' : 'Live SQL + Python'}
          </span>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#e2dfd7] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#707d82]">
            <span>Weighted Open Pipeline</span>
            <TrendingUp className="h-4 w-4 text-[#0f4c5c]" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-bold text-[#0c2d36]">
            {fmtCurrency(forecast.weighted_open_pipeline)}
          </div>
          <div className="mt-1 text-xs text-[#4a575c]">
            Committed (&ge;70%):{' '}
            <span className="font-mono-tabular font-semibold">
              {fmtCurrency(forecast.committed_pipeline)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#e2dfd7] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#707d82]">
            <span>Closed Won + Projected</span>
            <Briefcase className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-bold text-emerald-700">
            {fmtCurrency(forecast.total_projected_revenue)}
          </div>
          <div className="mt-1 text-xs text-[#4a575c]">
            Closed Won: {fmtCurrency(forecast.closed_won_revenue)} (Lost excluded:{' '}
            {fmtCurrency(forecast.closed_lost_excluded)})
          </div>
        </div>

        <div className="rounded-xl border border-[#e2dfd7] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#707d82]">
            <span>Monthly Sales Velocity</span>
            <Gauge className="h-4 w-4 text-[#c2610c]" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-bold text-[#0c2d36]">
            {fmtCurrency(sales_velocity.monthly_velocity)}
          </div>
          <div className="mt-1 text-xs text-[#4a575c]">
            Win rate {sales_velocity.win_rate_pct}% • Avg cycle {sales_velocity.average_sales_cycle_days}d
          </div>
        </div>

        <div className="rounded-xl border border-[#e2dfd7] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#707d82]">
            <span>Active Pipeline &amp; Tasks</span>
            <ListTodo className="h-4 w-4 text-[#0f4c5c]" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-bold text-[#0c2d36]">
            {summary.hot_leads} Hot Leads
          </div>
          <div className="mt-1 text-xs text-[#4a575c]">
            {summary.open_tasks} open tasks • {summary.total_contacts} contacts •{' '}
            {summary.total_companies} companies
          </div>
        </div>
      </div>

      {/* Pipeline Conversion & Velocity Formula */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-[#e2dfd7] bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#0c2d36]">
                Pipeline Stage Funnel &amp; Weighted Value
              </h2>
              <p className="text-xs text-[#707d82]">
                Stage-by-stage conversion and weighted contribution (Closed Lost strictly 0%).
              </p>
            </div>
            <BarChart3 className="h-5 w-5 text-[#0f4c5c]" />
          </div>

          <div className="mt-5 space-y-3.5">
            {pipeline_conversion.map((stage) => {
              const pctWidth = Math.round((stage.total_amount / maxStageAmt) * 100);
              return (
                <div key={stage.stage_id} className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#141c1f]">
                      {stage.stage_name}{' '}
                      <span className="font-normal text-[#707d82]">
                        ({stage.opportunity_count} deals • {stage.probability}%)
                      </span>
                    </span>
                    <span className="font-mono-tabular font-semibold text-[#0f4c5c]">
                      {fmtCurrency(stage.total_amount)} gross / {fmtCurrency(stage.weighted_amount)} wtd
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#efede7]">
                    <div
                      className="h-full rounded-full bg-[#0f4c5c] transition-all"
                      style={{ width: `${Math.max(pctWidth, stage.opportunity_count > 0 ? 6 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-[#e2dfd7] bg-white p-5 lg:col-span-5">
          <h2 className="text-base font-bold text-[#0c2d36]">
            Reproducible Velocity Assumptions
          </h2>
          <p className="mt-1 text-xs text-[#707d82]">
            Documented FastAPI calculation inputs for manager auditability.
          </p>

          <div className="mt-4 rounded-lg border border-[#e8e5dd] bg-[#fbfaf7] p-3 font-mono-tabular text-[11px] text-[#0c2d36]">
            {sales_velocity.formula}
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-[#ece9e1] p-3">
              <dt className="text-[#707d82]">Open Opps</dt>
              <dd className="mt-0.5 font-mono-tabular text-base font-bold">
                {sales_velocity.open_opportunities_count}
              </dd>
            </div>
            <div className="rounded-lg border border-[#ece9e1] p-3">
              <dt className="text-[#707d82]">Avg Deal Size</dt>
              <dd className="mt-0.5 font-mono-tabular text-base font-bold">
                {fmtCurrency(sales_velocity.average_deal_value)}
              </dd>
            </div>
            <div className="rounded-lg border border-[#ece9e1] p-3">
              <dt className="text-[#707d82]">Win Rate</dt>
              <dd className="mt-0.5 font-mono-tabular text-base font-bold">
                {sales_velocity.win_rate_pct}%
              </dd>
            </div>
            <div className="rounded-lg border border-[#ece9e1] p-3">
              <dt className="text-[#707d82]">Annualized Velocity</dt>
              <dd className="mt-0.5 font-mono-tabular text-base font-bold text-[#0f4c5c]">
                {fmtCurrency(sales_velocity.annualized_velocity)}
              </dd>
            </div>
          </dl>

          <ul className="mt-4 space-y-1.5 text-xs text-[#4a575c]">
            {sales_velocity.assumptions.map((a) => (
              <li key={a} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#c2610c]" />
                <span>{a}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Lead Priority Queue */}
      <section className="rounded-xl border border-[#e2dfd7] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0c2d36]">
              Explainable Lead Priority Queue
            </h2>
            <p className="text-xs text-[#707d82]">
              Active non-converted leads ranked with transparent scoring factors.
            </p>
          </div>
          <Link
            href="/leads"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f4c5c] hover:underline"
          >
            Manage all leads <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#e8e5dd] text-[#707d82]">
                <th className="pb-2.5 font-semibold">Lead</th>
                <th className="pb-2.5 font-semibold">Company</th>
                <th className="pb-2.5 font-semibold">Score / Tier</th>
                <th className="pb-2.5 font-semibold">Explainable Factors</th>
                <th className="pb-2.5 font-semibold">Recommended Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efede7]">
              {lead_priorities.map((lead) => (
                <tr key={lead.id} className="hover:bg-[#fbfaf7]">
                  <td className="py-3 pr-3">
                    <div className="font-semibold text-[#141c1f]">{lead.full_name}</div>
                    <div className="text-[11px] text-[#707d82]">{lead.email}</div>
                  </td>
                  <td className="py-3 pr-3 text-[#4a575c]">{lead.company_name ?? '—'}</td>
                  <td className="py-3 pr-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-tabular text-[11px] font-bold ${
                        lead.priority_tier === 'Hot'
                          ? 'bg-[#fdf3ea] text-[#c2610c]'
                          : lead.priority_tier === 'Warm'
                          ? 'bg-[#eef4f5] text-[#0f4c5c]'
                          : 'bg-[#efede7] text-[#4a575c]'
                      }`}
                    >
                      {lead.priority_tier === 'Hot' && <Flame className="h-3 w-3" />}
                      {lead.score} • {lead.priority_tier}
                    </span>
                  </td>
                  <td className="py-3 pr-3">
                    <div className="flex flex-wrap gap-1">
                      {lead.top_factors.map((f) => (
                        <span
                          key={f}
                          className="rounded border border-[#e2dfd7] bg-[#fbfaf7] px-1.5 py-0.5 text-[11px] text-[#4a575c]"
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 text-[#4a575c]">{lead.recommended_action}</td>
                </tr>
              ))}
              {lead_priorities.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[#707d82]">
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
