'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  GitBranch,
  Layers,
  Lock,
  Menu,
  ShieldCheck,
  Workflow,
  X,
} from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { useAuth } from '@/components/Providers';

const PREVIEW_STAGES = [
  {
    name: 'Qualification',
    probability: 15,
    deals: 12,
    totalValue: '$540,000',
    weightedValue: '$81,000',
    sampleDeal: 'Kestrel EMEA Dealer Automation',
    collaborators: ['David Okafor (Owner 80%)', 'Priya Nair (SE 20%)'],
  },
  {
    name: 'Discovery',
    probability: 30,
    deals: 8,
    totalValue: '$610,000',
    weightedValue: '$183,000',
    sampleDeal: 'Vanguard GxP Partner Portal',
    collaborators: ['David Okafor (Owner 80%)', 'Marcus Chen (Sponsor 20%)'],
  },
  {
    name: 'Solution Proposal',
    probability: 50,
    deals: 6,
    totalValue: '$720,000',
    weightedValue: '$360,000',
    sampleDeal: 'Helios Multi-Region CRM Migration',
    collaborators: ['Priya Nair (Owner 60%)', 'David Okafor (Co-Seller 40%)'],
  },
  {
    name: 'Security & Legal Review',
    probability: 75,
    deals: 4,
    totalValue: '$495,000',
    weightedValue: '$371,250',
    sampleDeal: 'Northstar Global Fleet Rollout',
    collaborators: ['Priya Nair (Owner 70%)', 'Marcus Chen (Sponsor 30%)'],
  },
];

const ROLES = [
  {
    role: 'Sales Representative',
    scope: 'Pipeline execution, lead conversion & multi-rep deals',
    detail:
      'Manage owned leads, convert qualified prospects atomically into accounts and deals, and collaborate on shared opportunity teams.',
  },
  {
    role: 'Sales Manager',
    scope: 'Team forecasting, velocity & quota visibility',
    detail:
      'Inspect weighted stage forecasts, sales velocity calculations, team sharing rules, and full deal audit trails across territories.',
  },
  {
    role: 'Marketing User',
    scope: 'CSV import wizard, scoring & consent compliance',
    detail:
      'Upload lead sheets through Python FastAPI normalization, resolve duplicate candidates, and enforce opt-in/opt-out consent.',
  },
  {
    role: 'Support User',
    scope: 'Customer context, multi-company contacts & timelines',
    detail:
      'View company hierarchies, contact roles across multiple organizations, and complete activity logs with sensitive financial fields masked.',
  },
  {
    role: 'CRM Administrator',
    scope: 'RBAC, field-level policies & operational telemetry',
    detail:
      'Configure role permissions, field redaction policies, audit sensitive record reads, and monitor automation dead-letter queues.',
  },
];

export default function HomePage() {
  const { user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeStageIdx, setActiveStageIdx] = useState(3);
  const activeStage = PREVIEW_STAGES[activeStageIdx];
  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

  return (
    <div className="min-h-screen bg-[#f7f6f2] text-[#141c1f]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#e2dfd7] bg-[#f7f6f2]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark className="h-8 w-8" />
            <div className="flex flex-col">
              <span className="text-base font-bold tracking-tight text-[#0c2d36]">
                ClientSphere
              </span>
              <span className="text-[11px] font-medium tracking-wide text-[#707d82]">
                ENTERPRISE CRM
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-[#4a575c] md:flex">
            <a href="#capabilities" className="transition hover:text-[#0f4c5c]">
              Capabilities
            </a>
            <a href="#roles" className="transition hover:text-[#0f4c5c]">
              Roles &amp; Security
            </a>
            <a href="#architecture" className="transition hover:text-[#0f4c5c]">
              Architecture
            </a>
            <a
              href={`${apiBase}/docs`}
              target="_blank"
              rel="noreferrer"
              className="transition hover:text-[#0f4c5c]"
            >
              OpenAPI Docs
            </a>
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-lg bg-[#0f4c5c] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#0a3540]"
              >
                Open Workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-lg px-3.5 py-2 text-sm font-semibold text-[#0c2d36] transition hover:bg-[#efede7]"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f4c5c] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#0a3540]"
                >
                  Create Account
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-lg border border-[#e2dfd7] bg-white p-2 text-[#141c1f] md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[#e2dfd7] bg-white px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3 text-sm font-medium text-[#4a575c]">
              <a href="#capabilities" onClick={() => setMobileMenuOpen(false)}>
                Capabilities
              </a>
              <a href="#roles" onClick={() => setMobileMenuOpen(false)}>
                Roles &amp; Security
              </a>
              <a href="#architecture" onClick={() => setMobileMenuOpen(false)}>
                Architecture
              </a>
              <a href={`${apiBase}/docs`} target="_blank" rel="noreferrer">
                OpenAPI Docs
              </a>
              <hr className="border-[#e2dfd7]" />
              {user ? (
                <Link
                  href="/dashboard"
                  className="rounded-lg bg-[#0f4c5c] px-4 py-2.5 text-center font-semibold text-white"
                >
                  Open Workspace
                </Link>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <Link
                    href="/login"
                    className="rounded-lg border border-[#e2dfd7] px-3 py-2 text-center font-semibold text-[#141c1f]"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/register"
                    className="rounded-lg bg-[#0f4c5c] px-3 py-2 text-center font-semibold text-white"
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
      <section className="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 sm:pt-16 lg:px-8 lg:pb-24">
        <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#dfd9cd] bg-white px-3.5 py-1 text-xs font-semibold text-[#0f4c5c]">
              <span className="h-2 w-2 rounded-full bg-[#c2610c]" />
              Multi-Tenant CRM • FastAPI Intelligence • Audit-First
            </div>

            <h1 className="mt-5 text-4xl font-bold leading-[1.1] tracking-tight text-[#0c2d36] sm:text-5xl lg:text-[3.25rem]">
              Revenue operations built with{' '}
              <span className="font-serif-display font-normal italic text-[#0f4c5c]">
                relational rigor.
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#4a575c] sm:text-lg">
              ClientSphere unifies lead scoring, many-to-many contact and company relationships,
              collaborative sales pipelines, and idempotent workflow automation behind strict
              server-side access control.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href={user ? '/dashboard' : '/login'}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0f4c5c] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0a3540]"
              >
                {user ? 'Go to CRM Dashboard' : 'Sign In to Workspace'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center justify-center rounded-lg border border-[#d6d1c6] bg-white px-6 py-3 text-sm font-semibold text-[#141c1f] transition hover:border-[#0f4c5c] hover:text-[#0f4c5c]"
              >
                Create Organization Account
              </Link>
            </div>

            <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-[#e2dfd7] pt-6">
              <div>
                <dt className="text-xs font-medium text-[#707d82]">Access Control</dt>
                <dd className="mt-1 text-sm font-bold text-[#0c2d36]">5 Roles + Field Masking</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#707d82]">CSV Engine</dt>
                <dd className="mt-1 text-sm font-bold text-[#0c2d36]">2,500+ Rows/sec</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#707d82]">Data Integrity</dt>
                <dd className="mt-1 text-sm font-bold text-[#0c2d36]">Optimistic Locks</dd>
              </div>
            </dl>
          </div>

          {/* Interactive Pipeline Preview Panel */}
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-[#dcd8ce] bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e8e5dd] bg-[#fbfaf7] px-5 py-3.5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#707d82]">
                    Interactive Pipeline Snapshot
                  </p>
                  <p className="text-sm font-bold text-[#0c2d36]">
                    Enterprise B2B Pipeline
                  </p>
                </div>
                <span className="rounded-md bg-[#eef4f5] px-2.5 py-1 font-mono-tabular text-xs font-semibold text-[#0f4c5c]">
                  {activeStage.probability}% Win Prob.
                </span>
              </div>

              <div className="p-5">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {PREVIEW_STAGES.map((stage, idx) => (
                    <button
                      key={stage.name}
                      type="button"
                      onClick={() => setActiveStageIdx(idx)}
                      className={`rounded-lg border px-3 py-2 text-left transition ${
                        idx === activeStageIdx
                          ? 'border-[#0f4c5c] bg-[#0f4c5c] text-white'
                          : 'border-[#e2dfd7] bg-[#fbfaf7] text-[#4a575c] hover:border-[#0f4c5c]/50'
                      }`}
                    >
                      <div className="truncate text-xs font-semibold">{stage.name}</div>
                      <div
                        className={`mt-0.5 font-mono-tabular text-[11px] ${
                          idx === activeStageIdx ? 'text-[#d9ebee]' : 'text-[#707d82]'
                        }`}
                      >
                        {stage.deals} deals
                      </div>
                    </button>
                  ))}
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-[#ece9e1] bg-[#f9f8f4] p-4">
                  <div>
                    <div className="text-xs text-[#707d82]">Stage Gross Value</div>
                    <div className="mt-1 font-mono-tabular text-xl font-bold text-[#141c1f]">
                      {activeStage.totalValue}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#707d82]">Weighted Forecast</div>
                    <div className="mt-1 font-mono-tabular text-xl font-bold text-[#0f4c5c]">
                      {activeStage.weightedValue}
                    </div>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-[#e2dfd7] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#c2610c]">
                        Active Opportunity Team
                      </span>
                      <h3 className="mt-0.5 text-sm font-bold text-[#141c1f]">
                        {activeStage.sampleDeal}
                      </h3>
                    </div>
                    <span className="rounded bg-[#fdf3ea] px-2 py-0.5 text-[11px] font-semibold text-[#c2610c]">
                      M:N Split
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {activeStage.collaborators.map((collab) => (
                      <span
                        key={collab}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#e2dfd7] bg-[#fbfaf7] px-2.5 py-1 text-xs font-medium text-[#4a575c]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#0f4c5c]" />
                        {collab}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Section */}
      <section id="capabilities" className="border-t border-[#e2dfd7] bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-[#c2610c]">
              Core Platform Modules
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#0c2d36] sm:text-3xl">
              Every CRM workflow backed by verifiable backend rules
            </h2>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Building2,
                title: 'Many-to-Many Contact Graph',
                desc: 'Link a single contact across multiple companies with distinct role titles, departments, and primary indicators without duplicating records.',
              },
              {
                icon: Layers,
                title: 'Collaborative Pipeline Kanban',
                desc: 'Drag-and-drop stage progression with optimistic version locking, closed-stage protections, and multi-rep revenue split caps.',
              },
              {
                icon: BarChart3,
                title: 'FastAPI Sales Intelligence',
                desc: 'Python service delivering reproducible pipeline conversion funnels, sales velocity formulas, weighted forecasts, and explainable lead scores.',
              },
              {
                icon: Workflow,
                title: 'Loop-Safe Workflow Engine',
                desc: 'Trigger tasks and email sandboxes automatically with idempotency keys, exponential retries, dead-letter recovery, and depth-3 loop guards.',
              },
              {
                icon: ShieldCheck,
                title: 'Field Masking & Audit Trail',
                desc: 'Restrict sensitive tax IDs, personal phones, and deal margins by role while recording every unmasked read in immutable audit logs.',
              },
              {
                icon: GitBranch,
                title: 'Signed Webhooks & Consent',
                desc: 'Verify inbound telephony webhooks with HMAC-SHA256 replay protection and enforce marketing consent opt-outs before outbound delivery.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-xl border border-[#e2dfd7] bg-[#fbfaf7] p-6 transition hover:border-[#0f4c5c]/40"
                >
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#eef4f5] text-[#0f4c5c]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-[#0c2d36]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#4a575c]">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Roles Section */}
      <section id="roles" className="border-t border-[#e2dfd7] bg-[#f7f6f2] py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-widest text-[#0f4c5c]">
                Role-Based Access Control
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#0c2d36] sm:text-3xl">
                Five organizational personas enforced at API and database boundaries
              </h2>
            </div>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0f4c5c] hover:underline"
            >
              Sign in with your assigned role
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {ROLES.map((item) => (
              <div
                key={item.role}
                className="flex flex-col justify-between rounded-xl border border-[#e2dfd7] bg-white p-5"
              >
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#c2610c]">
                    <Lock className="h-3.5 w-3.5" />
                    RBAC Persona
                  </div>
                  <h3 className="mt-2 text-base font-bold text-[#0c2d36]">{item.role}</h3>
                  <p className="mt-1 text-xs font-medium text-[#0f4c5c]">{item.scope}</p>
                  <p className="mt-3 text-xs leading-relaxed text-[#4a575c]">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Architecture Strip */}
      <section id="architecture" className="border-t border-[#e2dfd7] bg-[#0c2d36] py-16 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <p className="text-xs font-bold uppercase tracking-widest text-[#f2a666]">
                Multi-Service Stack
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                Clean service boundaries built for scale and auditability
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#c6d6da]">
                Next.js handles responsive presentation; Express owns transactional CRM business
                rules and RBAC; Python FastAPI isolates CSV parsing, scoring, and forecasting;
                PostgreSQL serves as the authoritative system of record.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
              {[
                { label: 'Frontend', stack: 'Next.js App Router, TypeScript, Tailwind CSS, TanStack Query' },
                { label: 'Core API & Worker', stack: 'Node.js, Express 5, Zod, JWT Rotation, BullMQ / Redis' },
                { label: 'Intelligence Service', stack: 'Python 3, FastAPI, Pydantic, Explainable Scoring' },
                { label: 'System of Record', stack: 'PostgreSQL Constraints, Transactions, Audit History' },
              ].map((s) => (
                <div
                  key={s.label}
                  className="rounded-xl border border-white/15 bg-white/5 p-4"
                >
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#f2a666]">
                    {s.label}
                  </div>
                  <div className="mt-1.5 text-sm font-medium text-white">{s.stack}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#e2dfd7] bg-[#f7f6f2] py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 text-xs text-[#707d82] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 font-semibold text-[#0c2d36]">
            <BrandMark className="h-5 w-5" />
            ClientSphere Enterprise CRM
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/login" className="hover:text-[#0f4c5c]">
              Sign In
            </Link>
            <Link href="/register" className="hover:text-[#0f4c5c]">
              Register
            </Link>
            <a href={`${apiBase}/docs`} target="_blank" rel="noreferrer" className="hover:text-[#0f4c5c]">
              Swagger API Docs
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
