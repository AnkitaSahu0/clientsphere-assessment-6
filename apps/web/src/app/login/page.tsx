'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Lock } from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { useAuth } from '@/components/Providers';
import { ApiError } from '@/lib/api';

const loginSchema = z.object({
  email: z.string().email('Please enter a valid work email address'),
  password: z.string().min(1, 'Password is required'),
});

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.errors[0]?.message ?? 'Invalid credentials');
      return;
    }

    setSubmitting(true);
    try {
      await login(parsed.data.email, parsed.data.password);
      router.push('/dashboard');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to reach authentication server. Please verify the API is running.');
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
                Sign in to ClientSphere
              </h1>
              <p className="text-xs text-[#64748b]">
                Enter your organizational credentials to open your CRM workspace.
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
              <label htmlFor="email" className="block text-xs font-bold text-[#0f172a]">
                Work Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="mt-1.5 w-full rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#0f172a] outline-none transition focus:border-[#2563eb] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-bold text-[#0f172a]">
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-[#cbd5e1] bg-[#f8fafc] py-2.5 pl-3.5 pr-10 text-sm text-[#0f172a] outline-none transition focus:border-[#2563eb] focus:bg-white"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#64748b] hover:text-[#0f172a]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2563eb] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#1d4ed8] disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              {submitting ? 'Authenticating...' : 'Sign In'}
            </button>
          </form>

          <p className="mt-6 border-t border-[#e2e8f0] pt-4 text-center text-xs text-[#475569]">
            Need a new CRM user or organization?{' '}
            <Link href="/register" className="font-bold text-[#2563eb] hover:underline">
              Create an account
            </Link>
          </p>
        </main>

        <p className="text-center text-[11px] text-[#64748b] lg:text-left">
          Protected by rotating JWT tokens, server-side RBAC, and immutable audit trails.
        </p>
      </div>

      {/* Bold Architectural Photo Split Panel */}
      <aside className="relative hidden overflow-hidden bg-[#070b14] lg:col-span-6 lg:block">
        <img
          src="/images/auth-hq.jpg"
          alt="Modern glass enterprise headquarters"
          className="h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070b14] via-[#070b14]/65 to-[#070b14]/45" />
        <div className="absolute inset-x-0 bottom-0 p-12 text-white">
          <span className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/15 px-3 py-1 text-xs font-bold text-blue-300">
            Enterprise Security Standard
          </span>
          <h2 className="font-display mt-4 max-w-md text-3xl font-bold leading-tight">
            Built for revenue teams that audit every stage, split, and sensitive record.
          </h2>
          <ul className="mt-5 space-y-2.5 text-sm text-slate-200">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-[#10b981]" />
              Automatic refresh token rotation &amp; session revocation
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-[#10b981]" />
              Role-scoped field masking &amp; sensitive access audit logs
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-[#10b981]" />
              Optimistic concurrency locks on every deal transition
            </li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
