'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  Building2,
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
  ExternalLink,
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
  crm_admin: 'CRM Admin',
  sales_manager: 'Sales Manager',
  sales_rep: 'Sales Rep',
  marketing_user: 'Marketing',
  support_user: 'Support',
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
      <div className="flex min-h-screen items-center justify-center bg-[#f7f6f2] text-sm text-[#4a575c]">
        Loading workspace...
      </div>
    );
  }

  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0c2d36] text-white">
      <div>
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark className="h-7 w-7" />
            <div>
              <div className="text-sm font-bold tracking-tight text-white">ClientSphere</div>
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#9db6bd]">
                Enterprise CRM
              </div>
            </div>
          </Link>
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setDrawerOpen(false)}
            className="rounded p-1 text-[#9db6bd] hover:text-white lg:hidden"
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
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? 'bg-[#0f4c5c] text-white shadow-xs'
                    : 'text-[#c2d4d9] hover:bg-white/10 hover:text-white'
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
            className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-[#c2d4d9] transition hover:bg-white/10 hover:text-white"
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
        <div className="rounded-lg bg-white/5 p-3">
          <div className="truncate text-xs font-semibold text-white">{user.fullName}</div>
          <div className="truncate text-[11px] text-[#9db6bd]">{user.email}</div>
          <span className="mt-2 inline-block rounded bg-[#c2610c] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
            {ROLE_LABELS[user.role] ?? user.role}
          </span>
        </div>
        <button
          type="button"
          onClick={async () => {
            await logout();
            router.push('/login');
          }}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-[#d9e5e8] transition hover:bg-white/10 hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f7f6f2]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw]">{SidebarContent}</aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#e2dfd7] bg-[#f7f6f2]/95 px-4 py-3 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center justify-center rounded-lg border border-[#d6d1c6] bg-white p-2 text-[#141c1f] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#707d82]">
              Meridian Enterprise Workspace
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden rounded-md border border-[#e2dfd7] bg-white px-2.5 py-1 text-xs font-medium text-[#4a575c] sm:inline-block">
              {ROLE_LABELS[user.role] ?? user.role}
            </span>
            <Link
              href="/pipelines"
              className="rounded-lg bg-[#0f4c5c] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0a3540]"
            >
              View Pipeline
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
