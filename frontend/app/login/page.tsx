'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { ApiError } from '@/lib/api';

const DEV_ACCOUNTS = [
  { label: 'Administrator', email: 'admin@nexus.local', role: 'Admin' },
  { label: 'Manager', email: 'manager@nexus.local', role: 'Manager' },
  { label: 'Rental / Sales', email: 'sales@nexus.local', role: 'Sales' },
  { label: 'Store Staff', email: 'store@nexus.local', role: 'Store' },
  { label: 'Finance Staff', email: 'finance@nexus.local', role: 'Finance' },
];

export default function LoginPage() {
  const { user, isLoading, login } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && user) {
      router.replace('/');
    }
  }, [isLoading, user, router]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      await login(email, password);
      router.replace('/');
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage(
          'Unable to reach the NEXUS backend API. Ensure Laravel is running on port 8000.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#f4f5f2]">
      <div className="lg:col-span-5 bg-[#13171a] text-white p-8 sm:p-12 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-amber-500 text-[#13171a] flex items-center justify-center font-mono text-base font-bold">
              NX
            </div>
            <div>
              <p className="text-base font-semibold tracking-tight">
                NEXUS Frame Management
              </p>
              <p className="text-xs font-mono uppercase tracking-wider text-zinc-400">
                Construction Material Rental System
              </p>
            </div>
          </div>

          <div className="mt-12 space-y-5">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              One operational hub from yard allocation to final settlement.
            </h2>
            <p className="text-sm leading-relaxed text-zinc-300">
              Manage NEXUS-owned inventory and supplier-rented shortfalls on unified
              customer orders, issue price-free packlists, track returns, and settle
              invoices with full audit history.
            </p>
          </div>
        </div>

        <div className="mt-12 border-t border-white/10 pt-6 grid grid-cols-2 gap-4 text-xs">
          <div>
            <p className="font-mono uppercase text-amber-400">Stock Control</p>
            <p className="mt-1 text-zinc-400">Date-based availability &amp; conditions</p>
          </div>
          <div>
            <p className="font-mono uppercase text-amber-400">Mixed Sourcing</p>
            <p className="mt-1 text-zinc-400">Owned + supplier allocations</p>
          </div>
          <div>
            <p className="font-mono uppercase text-amber-400">Documents</p>
            <p className="mt-1 text-zinc-400">Proforma, Packlist, DN &amp; Closing</p>
          </div>
          <div>
            <p className="font-mono uppercase text-amber-400">Audit Trail</p>
            <p className="mt-1 text-zinc-400">Role-based access &amp; logs</p>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-6">
          <div className="rounded-2xl border border-[#dfe3dc] bg-white p-7 sm:p-8 shadow-sm">
            <div className="mb-6">
              <p className="text-xs font-mono uppercase tracking-wider text-amber-700">
                Staff Sign In
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#14181b]">
                Access NEXUS Workspace
              </h1>
              <p className="mt-1 text-sm text-zinc-500">
                Sign in with your assigned staff email and password.
              </p>
            </div>

            {errorMessage && (
              <div className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                {errorMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-zinc-800 mb-1.5"
                >
                  Work Email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@nexus.local"
                  className="w-full rounded-lg border border-[#d6dbd2] bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-zinc-800 mb-1.5"
                >
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-[#d6dbd2] bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#13171a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#232a30] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'Signing in...' : 'Sign in'}
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-[#dfe3dc] bg-white/80 p-4">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <p className="text-xs font-medium text-zinc-700">
                Seeded Demo Staff Accounts (Password:{' '}
                <code className="font-mono text-zinc-900">Nexus@2026</code>)
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {DEV_ACCOUNTS.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  onClick={() => {
                    setEmail(acct.email);
                    setPassword('Nexus@2026');
                    setErrorMessage(null);
                  }}
                  className="rounded-md border border-[#d6dbd2] bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-amber-500 hover:text-amber-800 transition-colors cursor-pointer"
                >
                  {acct.role}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
