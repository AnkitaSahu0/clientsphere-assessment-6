'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { ArrowLeft, Eye, EyeOff, Lock, AlertCircle } from 'lucide-react';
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
    <div className="flex min-h-screen flex-col justify-between bg-[#f7f6f2] px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-md">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4a575c] transition hover:text-[#0f4c5c]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to ClientSphere Home
        </Link>
      </div>

      <main className="mx-auto my-8 w-full max-w-md rounded-2xl border border-[#dcd8ce] bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-2.5">
          <BrandMark className="h-8 w-8" />
          <div>
            <h1 className="text-lg font-bold text-[#0c2d36]">Sign in to ClientSphere</h1>
            <p className="text-xs text-[#707d82]">
              Enter your organizational credentials to access your CRM workspace.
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
            <label htmlFor="email" className="block text-xs font-semibold text-[#141c1f]">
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
              className="mt-1.5 w-full rounded-lg border border-[#d6d1c6] bg-[#fbfaf7] px-3.5 py-2.5 text-sm text-[#141c1f] outline-none transition focus:border-[#0f4c5c] focus:bg-white focus:ring-2 focus:ring-[#0f4c5c]/15"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-semibold text-[#141c1f]">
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
                className="w-full rounded-lg border border-[#d6d1c6] bg-[#fbfaf7] py-2.5 pl-3.5 pr-10 text-sm text-[#141c1f] outline-none transition focus:border-[#0f4c5c] focus:bg-white focus:ring-2 focus:ring-[#0f4c5c]/15"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((p) => !p)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#707d82] hover:text-[#141c1f]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0f4c5c] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0a3540] disabled:opacity-60"
          >
            <Lock className="h-4 w-4" />
            {submitting ? 'Authenticating...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-6 border-t border-[#e8e5dd] pt-4 text-center text-xs text-[#4a575c]">
          Need a new CRM user or tenant?{' '}
          <Link href="/register" className="font-semibold text-[#0f4c5c] hover:underline">
            Create an account
          </Link>
        </p>
      </main>

      <p className="text-center text-[11px] text-[#707d82]">
        Protected by JWT rotation, RBAC authorization, and server-side audit logging.
      </p>
    </div>
  );
}
