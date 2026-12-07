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
  Layers,
  Lock,
  Menu,
  ShieldCheck,
  Sparkles,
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
    team: ['David Okafor · Lead Owner (80%)', 'Priya Nair · Solutions Eng. (20%)'],
  },
  {
    name: 'Discovery',
    probability: 30,
    deals: 8,
    gross: '$610,000',
    weighted: '$183,000',
    opportunity: 'Vanguard GxP Partner Portal',
    team: ['David Okafor · Lead Owner (80%)', 'Marcus Chen · Exec. Sponsor (20%)'],
  },
  {
    name: 'Solution Proposal',
    probability: 50,
    deals: 6,
    gross: '$720,000',
    weighted: '$360,000',
    opportunity: 'Helios Multi-Region CRM Migration',
    team: ['Priya Nair · Lead Owner (60%)', 'David Okafor · Co-Seller (40%)'],
  },
  {
    name: 'Security & Legal Review',
    probability: 75,
    deals: 4,
    gross: '$495,000',
    weighted: '$371,250',
    opportunity: 'Northstar Global Fleet Telemetry',
    team: ['Priya Nair · Lead Owner (70%)', 'Marcus Chen · Exec. Sponsor (30%)'],
  },
];

const PERSONAS = [
  {
    key: 'sales_rep',
    title: 'Sales Representative',
    badge: 'Territory & Deal Execution',
    summary:
      'Manage round-robin assigned leads, convert qualified prospects atomically into accounts and deals, and collaborate on shared opportunity teams.',
    permissions: [
      'Read/write owned leads, contacts, and collaborated deals',
      'Move open pipeline stages with optimistic version checks',
      'Sensitive tax IDs and deal margins masked server-side',
    ],
  },
  {
    key: 'sales_manager',
    title: 'Sales Manager',
    badge: 'Forecasting & Team Oversight',
    summary:
      'Inspect team pipeline conversion funnels, verify sales velocity assumptions, manage team sharing rules, and review immutable deal audit histories.',
    permissions: [
      'Full read/write visibility across team territories',
      'Access weighted, committed, and closed-won forecasts',
      'Reopen closed deals and inspect sensitive read audit trails',
    ],
  },
  {
    key: 'marketing_user',
    title: 'Marketing User',
    badge: 'CSV Imports & Consent Governance',
    summary:
      'Upload lead batches through the Python FastAPI normalization wizard, resolve duplicate candidates, tune lead scoring, and enforce opt-in consent.',
    permissions: [
      'Run idempotent CSV import batches with validation reports',
      'Capture external web leads with explicit marketing consent',
      'Read-only access to accounts with financial fields redacted',
    ],
  },
  {
    key: 'support_user',
    title: 'Support User',
    badge: 'Account Context & Timelines',
    summary:
      'Trace every call, email, meeting, and follow-up across multi-company contacts while keeping commercial margins and private rep notes protected.',
    permissions: [
      'View multi-company contact roles and activity timelines',
      'Create and resolve customer follow-up tasks',
      'Restricted from internal margin percentages and tax IDs',
    ],
  },
  {
    key: 'crm_admin',
    title: 'CRM Administrator',
    badge: 'RBAC, Policies & Telemetry',
    summary:
      'Configure role assignments, field-level redaction policies, team sharing rules, automation dead-letter recovery, and organization backup snapshots.',
    permissions: [
      'Full organizational control across all 12 CRM modules',
      'Unmasked access to sensitive fields logged to audit_logs',
      'Export backup snapshots and monitor Prometheus metrics',
    ],
  },
];

const CORE_MODULES = [
  { icon: Users, name: 'Many-to-Many Contacts', desc: 'Associate one contact across multiple companies with primary flags and distinct titles.' },
  { icon: Layers, name: 'Collaborative Opportunities', desc: 'Assign multi-rep opportunity teams with enforced 100% revenue split caps.' },
  { icon: FileSpreadsheet, name: 'Python CSV Import Wizard', desc: 'Normalize emails & phones, detect fuzzy duplicates, and commit idempotently.' },
  { icon: BarChart3, name: 'FastAPI Sales Intelligence', desc: 'Reproducible sales velocity, stage conversion funnels, and weighted forecasts.' },
  { icon: Workflow, name: 'Loop-Safe Automation', desc: 'Delayed follow-ups, exponential retries, DLQ recovery, and depth-3 loop guards.' },
  { icon: GitBranch, name: 'Webhooks & Consent', desc: 'HMAC-SHA256 telephony webhooks, API-key lead capture, and opt-out enforcement.' },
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
    <div className="min-h-screen bg-[#f3f4f0] text-[#11181c]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#e1e3dc] bg-[#f3f4f0]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-3">
            <BrandMark className="h-9 w-9" />
            <div>
              <div className="text-base font-extrabold tracking-tight text-[#11181c]">
                ClientSphere
              </div>
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#15803d]">
                Revenue &amp; Pipeline OS
              </div>
            </div>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-semibold text-[#434e54] md:flex">
            <a href="#modules" className="transition hover:text-[#11181c]">
              Modules
            </a>
            <a href="#relationships" className="transition hover:text-[#11181c]">
              Data Model
            </a>
            <a href="#roles" className="transition hover:text-[#11181c]">
              User Roles
            </a>
            <a
              href={`${apiBase}/docs`}
              target="_blank"
              rel="noreferrer"
              className="transition hover:text-[#11181c]"
            >
              API Docs
            </a>
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-lg bg-[#11181c] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1f2930]"
              >
                Open Workspace
                <ArrowRight className="h-4 w-4 text-[#22c55e]" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-lg px-3.5 py-2 text-sm font-semibold text-[#11181c] transition hover:bg-[#eaece6]"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803d] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#14532d]"
                >
                  Provision Account
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex items-center justify-center rounded-lg border border-[#d6d9d0] bg-white p-2 text-[#11181c] md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-[#e1e3dc] bg-white px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3 text-sm font-semibold text-[#434e54]">
              <a href="#modules" onClick={() => setMobileMenuOpen(false)}>
                Modules
              </a>
              <a href="#relationships" onClick={() => setMobileMenuOpen(false)}>
                Data Model
              </a>
              <a href="#roles" onClick={() => setMobileMenuOpen(false)}>
                User Roles
              </a>
              <a href={`${apiBase}/docs`} target="_blank" rel="noreferrer">
                OpenAPI Docs
              </a>
              <hr className="border-[#e1e3dc]" />
              {user ? (
                <Link
                  href="/dashboard"
                  className="rounded-lg bg-[#11181c] px-4 py-2.5 text-center text-white"
                >
                  Open Workspace
                </Link>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    href="/login"
                    className="rounded-lg border border-[#d6d9d0] px-3 py-2 text-center text-[#11181c]"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/register"
                    className="rounded-lg bg-[#15803d] px-3 py-2 text-center text-white"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:px-8 lg:pb-20">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#d6d9d0] bg-white px-3.5 py-1 text-xs font-semibold text-[#11181c]">
              <span className="h-2 w-2 rounded-full bg-[#15803d]" />
              Enterprise CRM · Sales Intelligence · Workflow Engine
            </div>

            <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-[#11181c] sm:text-5xl lg:text-[3.35rem]">
              Pipeline precision,{' '}
              <span className="font-serif-display font-medium italic text-[#15803d]">
                engineered for auditability.
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#434e54] sm:text-lg">
              Manage leads, multi-company contacts, collaborative opportunity teams, sales
              forecasting, and automated follow-ups on a modular Next.js, Express, PostgreSQL, and
              Python FastAPI architecture.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href={user ? '/dashboard' : '/login'}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#11181c] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1f2930]"
              >
                {user ? 'Launch CRM Workspace' : 'Sign In to Workspace'}
                <ArrowRight className="h-4 w-4 text-[#22c55e]" />
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center justify-center rounded-lg border border-[#cfd3c8] bg-white px-6 py-3 text-sm font-semibold text-[#11181c] transition hover:border-[#15803d] hover:text-[#15803d]"
              >
                Create Organization Account
              </Link>
            </div>

            <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-[#e1e3dc] pt-6">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#687379]">
                  RBAC Personas
                </dt>
                <dd className="mt-1 text-sm font-bold text-[#11181c]">5 Roles + Masking</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#687379]">
                  FastAPI CSV
                </dt>
                <dd className="mt-1 font-mono-tabular text-sm font-bold text-[#15803d]">
                  2,545 rows/sec
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#687379]">
                  Concurrency
                </dt>
                <dd className="mt-1 text-sm font-bold text-[#11181c]">Optimistic Locks</dd>
              </div>
            </dl>
          </div>

          {/* Hero Visual + Interactive Pipeline Control */}
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-[#d6d9d0] bg-white shadow-sm">
              <div className="bg-[#11181c] p-3 sm:p-4">
                <img
                  src="/images/hero-workspace.svg"
                  alt="ClientSphere sales velocity curve, pipeline Kanban stages, and multi-company relationship graph"
                  className="h-auto w-full rounded-xl"
                />
              </div>

              <div className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#687379]">
                      Interactive Pipeline Snapshot
                    </p>
                    <p className="text-sm font-bold text-[#11181c]">{stage.opportunity}</p>
                  </div>
                  <span className="rounded-full bg-[#ecfdf3] px-3 py-1 font-mono-tabular text-xs font-bold text-[#15803d]">
                    {stage.probability}% Win Prob.
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {PIPELINE_STAGES.map((s, idx) => (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() => setStageIdx(idx)}
                      className={`rounded-lg border px-2.5 py-2 text-left transition ${
                        idx === stageIdx
                          ? 'border-[#11181c] bg-[#11181c] text-white'
                          : 'border-[#e1e3dc] bg-[#f8f9f6] text-[#434e54] hover:border-[#15803d]'
                      }`}
                    >
                      <div className="truncate text-[11px] font-bold">{s.name}</div>
                      <div
                        className={`mt-0.5 font-mono-tabular text-[11px] ${
                          idx === stageIdx ? 'text-[#86efac]' : 'text-[#687379]'
                        }`}
                      >
                        {s.weighted}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {stage.team.map((member) => (
                    <span
                      key={member}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#e1e3dc] bg-[#f8f9f6] px-2.5 py-1 text-xs font-medium text-[#434e54]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#15803d]" />
                      {member}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Modules Grid */}
      <section id="modules" className="border-t border-[#e1e3dc] bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#15803d]">
              12 Core CRM Modules
            </p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#11181c] sm:text-3xl">
              Every commercial workflow enforced by backend transactions
            </h2>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {CORE_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <div
                  key={mod.name}
                  className="rounded-xl border border-[#e1e3dc] bg-[#f8f9f6] p-6 transition hover:border-[#15803d]/60"
                >
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#11181c] text-[#4ade80]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-[#11181c]">{mod.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#434e54]">{mod.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Many-to-Many Data Model & FastAPI Intelligence Visual Showcase */}
      <section id="relationships" className="border-t border-[#e1e3dc] bg-[#f3f4f0] py-16 lg:py-20">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div className="overflow-hidden rounded-2xl border border-[#d6d9d0] bg-white p-6">
            <img
              src="/images/relationship-graph.svg"
              alt="Many-to-many contact to company and multi-rep opportunity team graph"
              className="h-auto w-full rounded-xl"
            />
            <div className="mt-5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#b45309]">
                <Building2 className="h-3.5 w-3.5" />
                Domain Capstone Challenge
              </div>
              <h3 className="mt-1.5 text-xl font-bold text-[#11181c]">
                Many-to-Many Contact &amp; Opportunity Graphs
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#434e54]">
                A single contact can advise or lead multiple companies simultaneously via{' '}
                <code className="rounded bg-[#eaece6] px-1.5 py-0.5 text-xs">contact_companies</code>
                , while multiple representatives collaborate on shared opportunities with validated
                split percentages and team visibility rules.
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#d6d9d0] bg-white p-6">
            <img
              src="/images/intelligence-visual.svg"
              alt="Stage conversion funnel and weighted revenue velocity visualization"
              className="h-auto w-full rounded-xl"
            />
            <div className="mt-5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#15803d]">
                <Sparkles className="h-3.5 w-3.5" />
                Python FastAPI Intelligence
              </div>
              <h3 className="mt-1.5 text-xl font-bold text-[#11181c]">
                Explainable Scoring &amp; Reproducible Forecasting
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#434e54]">
                Stateless Python FastAPI endpoints normalize CSV imports, detect duplicate
                candidates, explain every point of a lead&apos;s 0–100 score, and compute sales
                velocity while strictly excluding Closed-Lost opportunities from forecasts.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 5-Role Business Users Section */}
      <section id="roles" className="border-t border-[#e1e3dc] bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#15803d]">
                Server-Side Access Control
              </p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#11181c] sm:text-3xl">
                Five organizational roles with field-level protection
              </h2>
            </div>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#15803d] hover:underline"
            >
              Sign in with your role <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            <div className="flex flex-col gap-2 lg:col-span-5">
              {PERSONAS.map((item, idx) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setPersonaIdx(idx)}
                  className={`flex items-center justify-between rounded-xl border px-4 py-3.5 text-left transition ${
                    idx === personaIdx
                      ? 'border-[#11181c] bg-[#11181c] text-white'
                      : 'border-[#e1e3dc] bg-[#f8f9f6] text-[#11181c] hover:border-[#15803d]'
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold">{item.title}</div>
                    <div
                      className={`text-xs ${
                        idx === personaIdx ? 'text-[#86efac]' : 'text-[#687379]'
                      }`}
                    >
                      {item.badge}
                    </div>
                  </div>
                  <Lock
                    className={`h-4 w-4 shrink-0 ${
                      idx === personaIdx ? 'text-[#f59e0b]' : 'text-[#687379]'
                    }`}
                  />
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-[#d6d9d0] bg-[#f8f9f6] p-6 sm:p-8 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#ecfdf3] px-3 py-1 text-xs font-bold text-[#15803d]">
                <ShieldCheck className="h-3.5 w-3.5" />
                {persona.badge}
              </div>
              <h3 className="mt-4 text-2xl font-bold text-[#11181c]">{persona.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#434e54]">{persona.summary}</p>

              <div className="mt-6 border-t border-[#e1e3dc] pt-5">
                <div className="text-xs font-bold uppercase tracking-wider text-[#687379]">
                  Enforced Authorization Boundaries
                </div>
                <ul className="mt-3 space-y-2.5">
                  {persona.permissions.map((perm) => (
                    <li key={perm} className="flex items-start gap-2.5 text-sm text-[#11181c]">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803d]" />
                      <span>{perm}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#e1e3dc] bg-[#11181c] py-10 text-[#d4d8d2]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <BrandMark className="h-7 w-7" />
            <div>
              <div className="text-sm font-bold text-white">ClientSphere Enterprise CRM</div>
              <div className="text-xs text-[#9ca3af]">
                Next.js · Express · PostgreSQL · Redis · FastAPI
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-semibold">
            <Link href="/login" className="hover:text-white">
              Sign In
            </Link>
            <Link href="/register" className="hover:text-white">
              Register
            </Link>
            <a href={`${apiBase}/docs`} target="_blank" rel="noreferrer" className="hover:text-white">
              OpenAPI Swagger
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
