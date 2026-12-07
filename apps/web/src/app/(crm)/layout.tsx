'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  Building2,
  ExternalLink,
  FileSpreadsheet,
  GitMerge,
  Kanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Plug,
  Shield,
  Target,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { useAuth } from '@/components/Providers';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/leads', label: 'Leads', icon: Target },
  { href: '/contacts', label: 'Contacts', icon: Users },
  { href: '/companies', label: 'Companies', icon: Building2 },
  { href: '/pipelines', label: 'Pipeline Kanban', icon: Kanban },
  { href: '/activities', label: 'Activities & Tasks', icon: Activity },
  { href: '/imports', label: 'Import Wizard', icon: FileSpreadsheet },
  { href: '/automations', label: 'Automations', icon: Workflow },
  { href: '/integrations', label: 'Integrations', icon: Plug },
  { href: '/admin', label: 'Admin & Audit', icon: Shield },
];

const ROLE_LABELS: Record<string, string> = {
  crm_admin: 'CRM Administrator',
  sales_manager: 'Sales Manager',
  sales_rep: 'Sales Representative',
  marketing_user: 'Marketing User',
  support_user: 'Support User',
};

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  const { user, ready, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (ready && !user) {
      router.replace('/login');
    }
  }, [ready, user, router]);

  if (!ready || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] text-sm font-semibold text-[#475569]">
        Loading ClientSphere workspace...
      </div>
    );
  }

  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#070b14] text-white">
      <div>
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark className="h-8 w-8" />
            <div>
              <div className="font-display text-sm font-bold tracking-tight text-white">
                ClientSphere
              </div>
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#60a5fa]">
                Revenue Cloud
              </div>
            </div>
          </Link>
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setDrawerOpen(false)}
            className="rounded p-1 text-slate-400 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1 px-3 py-4" aria-label="CRM Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setDrawerOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-[#2563eb] text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}

          <a
            href={`${apiBase}/docs`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <span className="flex items-center gap-3">
              <GitMerge className="h-4 w-4 shrink-0" />
              API Docs
            </span>
            <ExternalLink className="h-3.5 w-3.5 opacity-70" />
          </a>
        </nav>
      </div>

      <div className="border-t border-white/10 p-4">
        <div className="rounded-xl border border-white/10 bg-white/5 p-3">
          <div className="truncate text-xs font-bold text-white">{user.fullName}</div>
          <div className="truncate text-[11px] text-slate-400">{user.email}</div>
          <span className="mt-2 inline-block rounded-full bg-[#10b981] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-950">
            {ROLE_LABELS[user.role] ?? user.role}
          </span>
        </div>
        <button
          type="button"
          onClick={async () => {
            await logout();
            router.push('/login');
          }}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10 hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f8fafc]">
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {SidebarContent}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/55" onClick={() => setDrawerOpen(false)} />
          <aside className="relative z-10 h-full w-72 max-w-[85vw]">{SidebarContent}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#e2e8f0] bg-white/95 px-4 py-3 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center justify-center rounded-lg border border-[#cbd5e1] bg-white p-2 text-[#0f172a] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#64748b]">
              Meridian Enterprise CRM
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden rounded-full border border-[#e2e8f0] bg-[#f8fafc] px-3 py-1 text-xs font-bold text-[#334155] sm:inline-block">
              {ROLE_LABELS[user.role] ?? user.role}
            </span>
            <Link
              href="/imports"
              className="hidden rounded-lg border border-[#cbd5e1] bg-white px-3 py-1.5 text-xs font-bold text-[#0f172a] hover:border-[#2563eb] sm:inline-block"
            >
              Import CSV
            </Link>
            <Link
              href="/pipelines"
              className="rounded-lg bg-[#2563eb] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#1d4ed8]"
            >
              Pipeline Kanban
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
