'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { AlertCircle, ArrowLeft, CheckCircle2, UserPlus } from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { useAuth } from '@/components/Providers';
import { ApiError } from '@/lib/api';

const registerSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters'),
  email: z.string().email('Please enter a valid work email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  organizationName: z.string().optional(),
  role: z.enum(['sales_rep', 'sales_manager', 'marketing_user', 'support_user']),
});

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [role, setRole] = useState<'sales_rep' | 'sales_manager' | 'marketing_user' | 'support_user'>('sales_rep');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = registerSchema.safeParse({
      fullName,
      email,
      password,
      organizationName: organizationName.trim() || undefined,
      role,
    });
    if (!parsed.success) {
      setError(parsed.error.errors[0]?.message ?? 'Please check your input');
      return;
    }

    setSubmitting(true);
    try {
      await register(parsed.data);
      router.push('/dashboard');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Registration failed. Please verify the API server is running.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-[#f8fafc] lg:grid-cols-12">
      <div className="flex flex-col justify-between px-4 py-8 sm:px-10 lg:col-span-6 lg:px-16">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#475569] transition hover:text-[#0f172a]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to ClientSphere
          </Link>
        </div>

        <main className="mx-auto my-8 w-full max-w-md rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-3">
            <BrandMark className="h-9 w-9" />
            <div>
              <h1 className="font-display text-xl font-bold text-[#0f172a]">
                Create ClientSphere Account
              </h1>
              <p className="text-xs text-[#64748b]">
                Join Meridian Enterprise or provision an isolated organization workspace.
              </p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="fullName" className="block text-xs font-bold text-[#0f172a]">
                Full Name
              </label>
              <input
                id="fullName"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Alex Mercer"
                className="mt-1.5 w-full rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm outline-none focus:border-[#2563eb] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="email" className="block text-xs font-bold text-[#0f172a]">
                Work Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex.mercer@company.com"
                className="mt-1.5 w-full rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm outline-none focus:border-[#2563eb] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-bold text-[#0f172a]">
                Password (min. 8 characters)
              </label>
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
                className="mt-1.5 w-full rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm outline-none focus:border-[#2563eb] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="role" className="block text-xs font-bold text-[#0f172a]">
                Workspace Role
              </label>
              <select
                id="role"
                value={role}
                onChange={(e) => setRole(e.target.value as typeof role)}
                className="mt-1.5 w-full rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm outline-none focus:border-[#2563eb] focus:bg-white"
              >
                <option value="sales_rep">Sales Representative</option>
                <option value="sales_manager">Sales Manager</option>
                <option value="marketing_user">Marketing User</option>
                <option value="support_user">Support User</option>
              </select>
            </div>

            <div>
              <label htmlFor="orgName" className="block text-xs font-bold text-[#0f172a]">
                New Organization Name <span className="font-normal text-[#64748b]">(optional)</span>
              </label>
              <input
                id="orgName"
                type="text"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                placeholder="Leave blank to join Meridian Enterprise"
                className="mt-1.5 w-full rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm outline-none focus:border-[#2563eb] focus:bg-white"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2563eb] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#1d4ed8] disabled:opacity-60"
            >
              <UserPlus className="h-4 w-4" />
              {submitting ? 'Provisioning Account...' : 'Create Account'}
            </button>
          </form>

          <p className="mt-6 border-t border-[#e2e8f0] pt-4 text-center text-xs text-[#475569]">
            Already have credentials?{' '}
            <Link href="/login" className="font-bold text-[#2563eb] hover:underline">
              Sign in
            </Link>
          </p>
        </main>

        <div />
      </div>

      <aside className="relative hidden overflow-hidden bg-[#070b14] lg:col-span-6 lg:block">
        <img
          src="/images/auth-hq.jpg"
          alt="Modern enterprise office tower"
          className="h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070b14] via-[#070b14]/65 to-[#070b14]/45" />
        <div className="absolute inset-x-0 bottom-0 p-12 text-white">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
            Multi-Tenant Ready
          </span>
          <h2 className="font-display mt-4 max-w-md text-3xl font-bold leading-tight">
            Launch an isolated organization pipeline in seconds.
          </h2>
          <ul className="mt-5 space-y-2.5 text-sm text-slate-200">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-[#10b981]" />
              Automatic default sales pipeline &amp; stage win probabilities
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-[#10b981]" />
              Immediate CSV import scoring and sales intelligence dashboards
            </li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
