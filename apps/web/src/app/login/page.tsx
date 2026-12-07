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
    <div className="grid min-h-screen bg-[#f3f4f0] lg:grid-cols-12">
      {/* Left Form Column */}
      <div className="flex flex-col justify-between px-4 py-8 sm:px-10 lg:col-span-6 lg:px-16">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#434e54] transition hover:text-[#11181c]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to ClientSphere
          </Link>
        </div>

        <main className="mx-auto my-8 w-full max-w-md rounded-2xl border border-[#d6d9d0] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-3">
            <BrandMark className="h-9 w-9" />
            <div>
              <h1 className="text-xl font-extrabold text-[#11181c]">Sign in to ClientSphere</h1>
              <p className="text-xs text-[#687379]">
                Access your organization&apos;s CRM workspace and pipeline.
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
              <label htmlFor="email" className="block text-xs font-bold text-[#11181c]">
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
                className="mt-1.5 w-full rounded-lg border border-[#cfd3c8] bg-[#f8f9f6] px-3.5 py-2.5 text-sm text-[#11181c] outline-none transition focus:border-[#15803d] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-bold text-[#11181c]">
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
                  className="w-full rounded-lg border border-[#cfd3c8] bg-[#f8f9f6] py-2.5 pl-3.5 pr-10 text-sm text-[#11181c] outline-none transition focus:border-[#15803d] focus:bg-white"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#687379] hover:text-[#11181c]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#11181c] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1f2930] disabled:opacity-60"
            >
              <Lock className="h-4 w-4 text-[#22c55e]" />
              {submitting ? 'Authenticating...' : 'Sign In'}
            </button>
          </form>

          <p className="mt-6 border-t border-[#e1e3dc] pt-4 text-center text-xs text-[#434e54]">
            Need a new CRM user or tenant?{' '}
            <Link href="/register" className="font-bold text-[#15803d] hover:underline">
              Create an account
            </Link>
          </p>
        </main>

        <p className="text-center text-[11px] text-[#687379] lg:text-left">
          Protected by JWT rotation, server-side RBAC, and immutable audit trails.
        </p>
      </div>

      {/* Right Editorial Showcase Column */}
      <aside className="hidden flex-col justify-between bg-[#11181c] p-12 text-white lg:col-span-6 lg:flex">
        <div className="max-w-md">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-[#86efac]">
            Zero-Trust Revenue Operations
          </span>
          <h2 className="mt-5 text-3xl font-bold leading-tight">
            Built for teams that audit every stage, split, and sensitive record.
          </h2>
          <ul className="mt-6 space-y-3 text-sm text-[#d4d8d2]">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-[#22c55e]" />
              Rotating refresh tokens with automatic family revocation
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-[#22c55e]" />
              Role-scoped field masking &amp; sensitive access logging
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-[#22c55e]" />
              Optimistic concurrency locks on every lead and deal transition
            </li>
          </ul>
        </div>

        <div className="mt-8 overflow-hidden rounded-2xl border border-white/10">
          <img
            src="/images/auth-showcase.svg"
            alt="ClientSphere geometric security and data integrity showcase"
            className="max-h-[340px] w-full object-cover"
          />
        </div>
      </aside>
    </div>
  );
}
