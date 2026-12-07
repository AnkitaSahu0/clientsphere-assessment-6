'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { AlertCircle, ArrowLeft, UserPlus } from 'lucide-react';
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
            <h1 className="text-lg font-bold text-[#0c2d36]">Create ClientSphere Account</h1>
            <p className="text-xs text-[#707d82]">
              Join the Meridian workspace or provision a new isolated tenant.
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
            <label htmlFor="fullName" className="block text-xs font-semibold text-[#141c1f]">
              Full Name
            </label>
            <input
              id="fullName"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Alex Mercer"
              className="mt-1.5 w-full rounded-lg border border-[#d6d1c6] bg-[#fbfaf7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0f4c5c] focus:bg-white"
            />
          </div>

          <div>
            <label htmlFor="email" className="block text-xs font-semibold text-[#141c1f]">
              Work Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex.mercer@company.com"
              className="mt-1.5 w-full rounded-lg border border-[#d6d1c6] bg-[#fbfaf7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0f4c5c] focus:bg-white"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-semibold text-[#141c1f]">
              Password (min. 8 characters)
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
              className="mt-1.5 w-full rounded-lg border border-[#d6d1c6] bg-[#fbfaf7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0f4c5c] focus:bg-white"
            />
          </div>

          <div>
            <label htmlFor="role" className="block text-xs font-semibold text-[#141c1f]">
              Workspace Role
            </label>
            <select
              id="role"
              value={role}
              onChange={(e) => setRole(e.target.value as typeof role)}
              className="mt-1.5 w-full rounded-lg border border-[#d6d1c6] bg-[#fbfaf7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0f4c5c] focus:bg-white"
            >
              <option value="sales_rep">Sales Representative</option>
              <option value="sales_manager">Sales Manager</option>
              <option value="marketing_user">Marketing User</option>
              <option value="support_user">Support User</option>
            </select>
          </div>

          <div>
            <label htmlFor="orgName" className="block text-xs font-semibold text-[#141c1f]">
              New Organization Name <span className="font-normal text-[#707d82]">(optional)</span>
            </label>
            <input
              id="orgName"
              type="text"
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              placeholder="Leave blank to join Meridian Enterprise"
              className="mt-1.5 w-full rounded-lg border border-[#d6d1c6] bg-[#fbfaf7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0f4c5c] focus:bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0f4c5c] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0a3540] disabled:opacity-60"
          >
            <UserPlus className="h-4 w-4" />
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 border-t border-[#e8e5dd] pt-4 text-center text-xs text-[#4a575c]">
          Already have credentials?{' '}
          <Link href="/login" className="font-semibold text-[#0f4c5c] hover:underline">
            Sign in
          </Link>
        </p>
      </main>

      <div />
    </div>
  );
}
