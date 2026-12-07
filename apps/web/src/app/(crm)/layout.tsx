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
      <div className="flex min-h-screen items-center justify-center bg-[#f3f4f0] text-sm font-medium text-[#434e54]">
        Loading ClientSphere workspace...
      </div>
    );
  }

  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#11181c] text-white">
      <div>
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark className="h-8 w-8" />
            <div>
              <div className="text-sm font-extrabold tracking-tight text-white">ClientSphere</div>
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#4ade80]">
                Revenue OS
              </div>
            </div>
          </Link>
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setDrawerOpen(false)}
            className="rounded p-1 text-[#9ca3af] hover:text-white lg:hidden"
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
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-[#15803d] text-white shadow-xs'
                    : 'text-[#cbd2d6] hover:bg-white/10 hover:text-white'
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
            className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-[#cbd2d6] transition hover:bg-white/10 hover:text-white"
          >
            <span className="flex items-center gap-3">
              <GitMerge className="h-4 w-4 shrink-0" />
              OpenAPI Docs
            </span>
            <ExternalLink className="h-3.5 w-3.5 opacity-70" />
          </a>
        </nav>
      </div>

      <div className="border-t border-white/10 p-4">
        <div className="rounded-xl border border-white/10 bg-white/5 p-3">
          <div className="truncate text-xs font-bold text-white">{user.fullName}</div>
          <div className="truncate text-[11px] text-[#9ca3af]">{user.email}</div>
          <span className="mt-2 inline-block rounded-full bg-[#b45309] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
            {ROLE_LABELS[user.role] ?? user.role}
          </span>
        </div>
        <button
          type="button"
          onClick={async () => {
            await logout();
            router.push('/login');
          }}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-[#d4d8d2] transition hover:bg-white/10 hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f3f4f0]">
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {SidebarContent}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setDrawerOpen(false)} />
          <aside className="relative z-10 h-full w-72 max-w-[85vw]">{SidebarContent}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#e1e3dc] bg-[#f3f4f0]/95 px-4 py-3 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center justify-center rounded-lg border border-[#cfd3c8] bg-white p-2 text-[#11181c] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#687379]">
              Meridian Enterprise CRM
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden rounded-full border border-[#d6d9d0] bg-white px-3 py-1 text-xs font-semibold text-[#434e54] sm:inline-block">
              {ROLE_LABELS[user.role] ?? user.role}
            </span>
            <Link
              href="/imports"
              className="hidden rounded-lg border border-[#cfd3c8] bg-white px-3 py-1.5 text-xs font-semibold text-[#11181c] hover:border-[#15803d] sm:inline-block"
            >
              Import CSV
            </Link>
            <Link
              href="/pipelines"
              className="rounded-lg bg-[#11181c] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1f2930]"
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
