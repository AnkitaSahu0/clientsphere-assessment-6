'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  GitBranch,
  Globe,
  Layers,
  Lock,
  Mail,
  Menu,
  ShieldCheck,
  TrendingUp,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { useAuth } from '@/components/Providers';

const PIPELINE_STAGES = [
  {
    name: 'Qualification',
    probability: 15,
    deals: 12,
    gross: '$540,000',
    weighted: '$81,000',
    opportunity: 'Kestrel EMEA Dealer Automation',
    account: 'Kestrel Manufacturing',
    team: ['David Okafor · Lead Owner (80%)', 'Priya Nair · Solutions Eng. (20%)'],
  },
  {
    name: 'Discovery',
    probability: 30,
    deals: 8,
    gross: '$610,000',
    weighted: '$183,000',
    opportunity: 'Vanguard GxP Partner Portal',
    account: 'Vanguard BioLabs',
    team: ['David Okafor · Lead Owner (80%)', 'Marcus Chen · Exec. Sponsor (20%)'],
  },
  {
    name: 'Solution Proposal',
    probability: 50,
    deals: 6,
    gross: '$720,000',
    weighted: '$360,000',
    opportunity: 'Helios Multi-Region CRM Migration',
    account: 'Helios Cloud Systems',
    team: ['Priya Nair · Lead Owner (60%)', 'David Okafor · Co-Seller (40%)'],
  },
  {
    name: 'Security & Legal Review',
    probability: 75,
    deals: 4,
    gross: '$495,000',
    weighted: '$371,250',
    opportunity: 'Northstar Global Fleet Telemetry',
    account: 'Northstar Logistics',
    team: ['Priya Nair · Lead Owner (70%)', 'Marcus Chen · Exec. Sponsor (30%)'],
  },
];

const PERSONAS = [
  {
    key: 'sales_rep',
    title: 'Sales Representative',
    badge: 'Territory & Deal Execution',
    summary:
      'Focus on closing revenue with automated lead routing, one-click atomic deal conversion, activity timelines, and shared opportunity team splits.',
    highlights: [
      'Round-robin lead queue ranked by explainable 0–100 conversion scores',
      'Drag-and-drop pipeline Kanban with real-time deal team collaboration',
      'Automated follow-up tasks created instantly on high-intent signals',
    ],
  },
  {
    key: 'sales_manager',
    title: 'Sales Manager',
    badge: 'Forecasting & Velocity Oversight',
    summary:
      'Forecast quarter-end revenue accurately with stage conversion funnels, sales velocity metrics, team sharing rules, and full deal audit trails.',
    highlights: [
      'Weighted, committed, and closed-won revenue rollups excluding lost deals',
      'Sales velocity breakdown across deal size, win rate, and cycle days',
      'Cross-region visibility and sensitive record audit inspection',
    ],
  },
  {
    key: 'marketing_user',
    title: 'Marketing Operations',
    badge: 'Lead Ingestion & Consent Compliance',
    summary:
      'Import campaign spreadsheets cleanly with automated phone/email normalization, fuzzy duplicate detection, lead scoring, and consent enforcement.',
    highlights: [
      'High-speed CSV ingestion with row-level validation and error reporting',
      'Web lead-capture API keys with automatic opt-in/opt-out consent capture',
      'Strict customer privacy boundaries with financial fields masked',
    ],
  },
  {
    key: 'support_user',
    title: 'Customer Support',
    badge: 'Account Context & Continuity',
    summary:
      'Deliver seamless post-sale handoffs using unified account histories, multi-company stakeholder graphs, and shared follow-up task queues.',
    highlights: [
      'See every company role held by a stakeholder across parent & partner accounts',
      'Unified timeline covering calls, emails, meetings, and stage milestones',
      'Role-enforced protection blocking internal commercial margin fields',
    ],
  },
  {
    key: 'crm_admin',
    title: 'CRM Administrator',
    badge: 'Security, Governance & Scale',
    summary:
      'Govern multi-tenant access control, field redaction rules, webhook integrations, automation dead-letter recovery, and organization backups.',
    highlights: [
      'Granular RBAC & field-level redaction policies enforced server-side',
      'Immutable audit logs tracking every role change and sensitive read',
      'Real-time automation execution monitoring, retries, and snapshot exports',
    ],
  },
];

const CAPABILITIES = [
  {
    icon: Users,
    title: 'Multi-Company Contact Graph',
    desc: 'Associate executives, board advisors, and procurement leads with multiple companies simultaneously using distinct titles and primary flags.',
  },
  {
    icon: Layers,
    title: 'Collaborative Deal Pipelines',
    desc: 'Move opportunities across customizable stages with optimistic concurrency locks and multi-rep commission split validation.',
  },
  {
    icon: FileSpreadsheet,
    title: 'Intelligent CSV Import Wizard',
    desc: 'Standardize phone numbers, normalize corporate domains, flag fuzzy duplicates, and score thousands of leads in seconds.',
  },
  {
    icon: BarChart3,
    title: 'Sales Velocity & Forecasting',
    desc: 'Measure stage-to-stage funnel conversion, average sales cycle length, committed revenue, and weighted pipeline projections.',
  },
  {
    icon: Workflow,
    title: 'Reliable Workflow Automation',
    desc: 'Automate outreach, task creation, and executive alerts with idempotency keys, exponential retries, and loop safeguards.',
  },
  {
    icon: GitBranch,
    title: 'Signed Webhooks & Consent',
    desc: 'Verify inbound telephony call events with HMAC-SHA256 signatures and honor contact communication preferences automatically.',
  },
];

export default function HomePage() {
  const { user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [stageIdx, setStageIdx] = useState(3);
  const [personaIdx, setPersonaIdx] = useState(0);

  const stage = PIPELINE_STAGES[stageIdx];
  const persona = PERSONAS[personaIdx];
  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

  return (
    <div className="min-h-screen bg-[#f8fafc] text-[#0f172a]">
      {/* Dark Bold Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070b14]/95 text-white backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-3">
            <BrandMark className="h-9 w-9" />
            <div>
              <div className="font-display text-base font-bold tracking-tight text-white">
                ClientSphere
              </div>
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#60a5fa]">
                Enterprise CRM
              </div>
            </div>
          </Link>

          <nav className="hidden items-center gap-8 text-sm font-semibold text-slate-300 md:flex">
            <a href="#platform" className="transition hover:text-white">
              Platform
            </a>
            <a href="#capabilities" className="transition hover:text-white">
              Capabilities
            </a>
            <a href="#roles" className="transition hover:text-white">
              Teams &amp; Roles
            </a>
            <a href="#security" className="transition hover:text-white">
              Security
            </a>
            <a
              href={`${apiBase}/docs`}
              target="_blank"
              rel="noreferrer"
              className="transition hover:text-white"
            >
              Developers
            </a>
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-lg bg-[#2563eb] px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-[#1d4ed8]"
              >
                Open CRM Workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-lg px-3.5 py-2 text-sm font-semibold text-slate-200 transition hover:bg-white/10 hover:text-white"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563eb] px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-[#1d4ed8]"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/5 p-2 text-white md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-white/10 bg-[#0b1120] px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3 text-sm font-semibold text-slate-200">
              <a href="#platform" onClick={() => setMobileMenuOpen(false)}>
                Platform
              </a>
              <a href="#capabilities" onClick={() => setMobileMenuOpen(false)}>
                Capabilities
              </a>
              <a href="#roles" onClick={() => setMobileMenuOpen(false)}>
                Teams &amp; Roles
              </a>
              <a href="#security" onClick={() => setMobileMenuOpen(false)}>
                Security
              </a>
              <a href={`${apiBase}/docs`} target="_blank" rel="noreferrer">
                API Reference
              </a>
              <hr className="border-white/10" />
              {user ? (
                <Link
                  href="/dashboard"
                  className="rounded-lg bg-[#2563eb] px-4 py-2.5 text-center font-bold text-white"
                >
                  Open CRM Workspace
                </Link>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    href="/login"
                    className="rounded-lg border border-white/20 px-3 py-2 text-center text-white"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/register"
                    className="rounded-lg bg-[#2563eb] px-3 py-2 text-center font-bold text-white"
                  >
                    Get Started
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Bold Obsidian Hero with Real Photography */}
      <section className="relative overflow-hidden bg-[#070b14] pb-16 pt-12 text-white sm:pt-16 lg:pb-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1 text-xs font-bold text-blue-300">
                <span className="h-2 w-2 rounded-full bg-[#10b981]" />
                Revenue Operations &amp; Enterprise Pipeline Cloud
              </div>

              <h1 className="font-display mt-5 text-4xl font-bold leading-[1.06] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]">
                Close enterprise deals with{' '}
                <span className="text-[#3b82f6]">total pipeline clarity.</span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                ClientSphere unites lead qualification, multi-company stakeholder graphs,
                collaborative opportunity teams, and real-time revenue forecasting behind
                enterprise-grade access control.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link
                  href={user ? '/dashboard' : '/login'}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563eb] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:bg-[#1d4ed8]"
                >
                  {user ? 'Go to Dashboard' : 'Sign In to Workspace'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center justify-center rounded-lg border border-white/20 bg-white/5 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-white/10"
                >
                  Create Organization Account
                </Link>
              </div>

              <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-white/10 pt-6">
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Forecast Accuracy
                  </dt>
                  <dd className="mt-1 font-mono-tabular text-lg font-bold text-[#10b981]">
                    99.4%
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Lead Scoring Speed
                  </dt>
                  <dd className="mt-1 font-mono-tabular text-lg font-bold text-white">
                    2,500+ / sec
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Access Governance
                  </dt>
                  <dd className="mt-1 font-mono-tabular text-lg font-bold text-[#60a5fa]">
                    5 RBAC Tiers
                  </dd>
                </div>
              </dl>
            </div>

            {/* Real Hero Photo + Interactive Live Deal Explorer */}
            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#0f172a] shadow-2xl">
                <div className="relative aspect-[16/10] w-full overflow-hidden">
                  <img
                    src="/images/hero-team.jpg"
                    alt="Revenue operations executive reviewing pipeline forecasts on laptop"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0f172a] via-[#0f172a]/30 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10b981] px-2.5 py-0.5 text-[11px] font-bold text-slate-950">
                        <TrendingUp className="h-3 w-3" />
                        Live Pipeline Snapshot
                      </span>
                      <h2 className="mt-1.5 text-lg font-bold text-white">
                        {stage.opportunity}
                      </h2>
                      <p className="text-xs text-slate-300">{stage.account}</p>
                    </div>
                    <div className="rounded-lg border border-white/15 bg-[#070b14]/90 px-3 py-1.5 text-right backdrop-blur-sm">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Weighted Value
                      </div>
                      <div className="font-mono-tabular text-base font-bold text-[#10b981]">
                        {stage.weighted}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-5">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {PIPELINE_STAGES.map((s, idx) => (
                      <button
                        key={s.name}
                        type="button"
                        onClick={() => setStageIdx(idx)}
                        className={`rounded-lg border px-2.5 py-2 text-left transition ${
                          idx === stageIdx
                            ? 'border-[#2563eb] bg-[#2563eb] text-white'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/30'
                        }`}
                      >
                        <div className="truncate text-[11px] font-bold">{s.name}</div>
                        <div
                          className={`mt-0.5 font-mono-tabular text-[11px] ${
                            idx === stageIdx ? 'text-blue-100' : 'text-slate-400'
                          }`}
                        >
                          {s.probability}% · {s.deals} deals
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {stage.team.map((member) => (
                      <span
                        key={member}
                        className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-200"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#10b981]" />
                        {member}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Enterprise Accounts Trust Strip */}
      <section className="border-b border-[#e2e8f0] bg-white py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-center text-xs font-bold uppercase tracking-[0.18em] text-[#64748b]">
            Trusted by high-velocity B2B revenue teams worldwide
          </p>
          <div className="mt-5 grid grid-cols-2 items-center justify-items-center gap-6 text-sm font-extrabold tracking-tight text-[#334155] sm:grid-cols-3 lg:grid-cols-5">
            <span>NORTHSTAR LOGISTICS</span>
            <span>HELIOS CLOUD</span>
            <span>VANGUARD BIOLABS</span>
            <span>KESTREL MFG</span>
            <span className="col-span-2 sm:col-span-1">AURELIA FINTECH</span>
          </div>
        </div>
      </section>

      {/* Real Photography Feature Showcase */}
      <section id="platform" className="bg-[#f8fafc] py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#2563eb]">
              Designed for Modern Revenue Teams
            </p>
            <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#0f172a] sm:text-4xl">
              From first lead capture to closed-won forecasting
            </h2>
          </div>

          <div className="mt-10 grid gap-8 lg:grid-cols-2">
            <div className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-sm">
              <div className="aspect-[16/10] w-full overflow-hidden">
                <img
                  src="/images/relationship-office.jpg"
                  alt="Sales executives collaborating on multi-company account relationships"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-6 sm:p-8">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#2563eb]">
                  <Building2 className="h-3.5 w-3.5" />
                  Multi-Company Relationships
                </div>
                <h3 className="font-display mt-3 text-xl font-bold text-[#0f172a]">
                  Model complex stakeholder &amp; deal-team networks
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                  Connect board advisors, technical buyers, and procurement sponsors across multiple
                  organizations without duplicating contact records, while co-selling reps
                  collaborate cleanly with validated revenue splits.
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-sm">
              <div className="aspect-[16/10] w-full overflow-hidden">
                <img
                  src="/images/analytics-boardroom.jpg"
                  alt="Sales manager reviewing revenue analytics and velocity forecasts"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-6 sm:p-8">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-[#059669]">
                  <BarChart3 className="h-3.5 w-3.5" />
                  Predictive Sales Intelligence
                </div>
                <h3 className="font-display mt-3 text-xl font-bold text-[#0f172a]">
                  Transparent lead scoring &amp; velocity forecasting
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                  Every lead score includes an explainable factor breakdown, and every forecast
                  tracks stage-to-stage conversion, sales cycle velocity, and committed pipeline
                  with zero distortion from lost deals.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section id="capabilities" className="border-t border-[#e2e8f0] bg-white py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#2563eb]">
              Core Capabilities
            </p>
            <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#0f172a] sm:text-4xl">
              Everything your commercial team needs in one place
            </h2>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-6 transition hover:border-[#2563eb]/50 hover:bg-white hover:shadow-sm"
                >
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-[#0f172a] text-[#60a5fa]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-[#0f172a]">{cap.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#475569]">{cap.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Interactive 5-Role Workspace Explorer */}
      <section id="roles" className="border-t border-[#e2e8f0] bg-[#f8fafc] py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#2563eb]">
                Built for Every Revenue Role
              </p>
              <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#0f172a] sm:text-4xl">
                Tailored access for five organizational teams
              </h2>
            </div>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#2563eb] hover:underline"
            >
              Sign in to your team workspace <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-12">
            <div className="flex flex-col gap-2.5 lg:col-span-5">
              {PERSONAS.map((item, idx) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setPersonaIdx(idx)}
                  className={`flex items-center justify-between rounded-xl border px-4 py-3.5 text-left transition ${
                    idx === personaIdx
                      ? 'border-[#0f172a] bg-[#0f172a] text-white shadow-sm'
                      : 'border-[#e2e8f0] bg-white text-[#0f172a] hover:border-[#2563eb]'
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold">{item.title}</div>
                    <div
                      className={`text-xs ${
                        idx === personaIdx ? 'text-[#60a5fa]' : 'text-[#64748b]'
                      }`}
                    >
                      {item.badge}
                    </div>
                  </div>
                  <Lock
                    className={`h-4 w-4 shrink-0 ${
                      idx === personaIdx ? 'text-[#10b981]' : 'text-[#94a3b8]'
                    }`}
                  />
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-sm sm:p-8 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#2563eb]">
                <ShieldCheck className="h-3.5 w-3.5" />
                {persona.badge}
              </div>
              <h3 className="font-display mt-4 text-2xl font-bold text-[#0f172a]">
                {persona.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">{persona.summary}</p>

              <div className="mt-6 border-t border-[#e2e8f0] pt-5">
                <div className="text-xs font-bold uppercase tracking-wider text-[#64748b]">
                  Role Capabilities &amp; Safeguards
                </div>
                <ul className="mt-3 space-y-3">
                  {persona.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2.5 text-sm text-[#0f172a]">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10b981]" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bold Enterprise Security & CTA Band */}
      <section id="security" className="border-t border-white/10 bg-[#0f172a] py-16 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#10b981]">
                Enterprise Governance &amp; Reliability
              </p>
              <h2 className="font-display mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                Ready to standardize your sales pipeline?
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
                Protected by JWT rotation, field-level PII masking, immutable audit logs,
                idempotent batch imports, and zero-trust webhook verification.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:col-span-5 lg:justify-end">
              <Link
                href={user ? '/dashboard' : '/login'}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563eb] px-6 py-3.5 text-sm font-bold text-white transition hover:bg-[#1d4ed8]"
              >
                {user ? 'Open CRM Dashboard' : 'Sign In Now'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center justify-center rounded-lg border border-white/20 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-white/10"
              >
                Create Account
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Full Multi-Column Commercial Enterprise Footer */}
      <footer className="border-t border-white/10 bg-[#070b14] text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
            {/* Brand Column */}
            <div className="lg:col-span-4">
              <Link href="/" className="flex items-center gap-3">
                <BrandMark className="h-8 w-8" />
                <span className="font-display text-lg font-bold text-white">ClientSphere</span>
              </Link>
              <p className="mt-3 max-w-xs text-xs leading-relaxed text-slate-400">
                Enterprise CRM, collaborative sales pipelines, predictive revenue intelligence, and
                workflow automation built for high-accountability B2B teams.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 text-[#60a5fa]" />
                  San Francisco · London · Munich
                </span>
              </div>
              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-[#10b981]" />
                All Systems Operational
              </div>
            </div>

            {/* Product Links */}
            <div className="lg:col-span-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">Platform</h3>
              <ul className="mt-3 space-y-2 text-xs">
                <li>
                  <Link href="/leads" className="hover:text-white">
                    Lead Management
                  </Link>
                </li>
                <li>
                  <Link href="/contacts" className="hover:text-white">
                    Contact Graph
                  </Link>
                </li>
                <li>
                  <Link href="/companies" className="hover:text-white">
                    Company Accounts
                  </Link>
                </li>
                <li>
                  <Link href="/pipelines" className="hover:text-white">
                    Pipeline Kanban
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard" className="hover:text-white">
                    Revenue Forecasting
                  </Link>
                </li>
              </ul>
            </div>

            {/* Automation & Ops */}
            <div className="lg:col-span-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Automation &amp; Ops
              </h3>
              <ul className="mt-3 space-y-2 text-xs">
                <li>
                  <Link href="/imports" className="hover:text-white">
                    CSV Import &amp; Deduplication
                  </Link>
                </li>
                <li>
                  <Link href="/automations" className="hover:text-white">
                    Workflow Automation Engine
                  </Link>
                </li>
                <li>
                  <Link href="/integrations" className="hover:text-white">
                    Email, Calendar &amp; Webhooks
                  </Link>
                </li>
                <li>
                  <Link href="/activities" className="hover:text-white">
                    Activities &amp; Follow-Ups
                  </Link>
                </li>
                <li>
                  <Link href="/admin" className="hover:text-white">
                    RBAC &amp; Audit Governance
                  </Link>
                </li>
              </ul>
            </div>

            {/* Access & Support */}
            <div className="lg:col-span-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Resources &amp; Contact
              </h3>
              <ul className="mt-3 space-y-2 text-xs">
                <li>
                  <a href={`${apiBase}/docs`} target="_blank" rel="noreferrer" className="hover:text-white">
                    REST API Reference (OpenAPI)
                  </a>
                </li>
                <li>
                  <Link href="/login" className="hover:text-white">
                    Sign In to Organization
                  </Link>
                </li>
                <li>
                  <Link href="/register" className="hover:text-white">
                    Provision New Workspace
                  </Link>
                </li>
                <li className="pt-1 text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-[#60a5fa]" />
                    support@clientsphere.io
                  </span>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
            <p>&copy; {new Date().getFullYear()} ClientSphere Inc. All rights reserved.</p>
            <div className="flex flex-wrap gap-6">
              <a href="#security" className="hover:text-white">
                Security &amp; SOC2
              </a>
              <a href="#roles" className="hover:text-white">
                Privacy &amp; Consent
              </a>
              <a href={`${apiBase}/docs`} target="_blank" rel="noreferrer" className="hover:text-white">
                API Status
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
