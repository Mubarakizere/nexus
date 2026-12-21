'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { ApiError } from '@/lib/api';

const TEST_ACCOUNTS = [
  { role: 'Admin', email: 'admin@nexus.local' },
  { role: 'Manager', email: 'manager@nexus.local' },
  { role: 'Sales', email: 'sales@nexus.local' },
  { role: 'Store', email: 'store@nexus.local' },
  { role: 'Finance', email: 'finance@nexus.local' },
];

export default function LoginPage() {
  const { user, isLoading, login } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && user) {
      router.replace('/dashboard');
    }
  }, [isLoading, user, router]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      await login(email, password);
      router.replace('/dashboard');
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Could not reach server. Check that the API is running.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f6f5f0] text-[#111315]">
      <header className="px-4 sm:px-8 h-16 flex items-center justify-between border-b border-[#e4e2da]">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="h-7 w-7 rounded bg-[#111315] text-[#f6f5f0] flex items-center justify-center font-mono text-[11px] font-bold">
            NX
          </span>
          <span className="text-sm font-semibold tracking-tight">NEXUS</span>
        </Link>

        <Link
          href="/"
          className="text-xs font-medium text-zinc-600 hover:text-[#111315] transition-colors"
        >
          ← Back to website
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-[380px] space-y-6">
          <div className="rounded-lg border border-[#dfddd6] bg-white p-6 sm:p-8 shadow-[0_1px_2px_rgba(17,19,21,0.04)]">
            <div className="mb-6">
              <h1 className="text-xl font-semibold tracking-tight text-[#111315]">
                Sign in
              </h1>
              <p className="mt-1 text-sm text-zinc-500">
                Staff portal access
              </p>
            </div>

            {errorMessage && (
              <div className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800">
                {errorMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="block text-xs font-medium text-zinc-700 mb-1.5"
                >
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@nexus.local"
                  className="w-full rounded-md border border-[#d6d3cb] bg-white px-3 py-2 text-sm text-[#111315] placeholder:text-zinc-400 focus:border-[#111315] focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="password"
                    className="block text-xs font-medium text-zinc-700"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="text-[11px] font-medium text-zinc-500 hover:text-[#111315] cursor-pointer"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-md border border-[#d6d3cb] bg-white px-3 py-2 text-sm text-[#111315] placeholder:text-zinc-400 focus:border-[#111315] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-md bg-[#111315] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#262a2e] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'Signing in...' : 'Sign in'}
              </button>
            </form>
          </div>

          <details className="text-xs text-zinc-500 px-1">
            <summary className="cursor-pointer select-none hover:text-zinc-700">
              Test accounts
            </summary>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {TEST_ACCOUNTS.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  onClick={() => {
                    setEmail(acct.email);
                    setPassword('Nexus@2026');
                    setErrorMessage(null);
                  }}
                  className="rounded border border-[#d6d3cb] bg-white px-2 py-1 text-[11px] text-zinc-700 hover:border-[#111315] cursor-pointer"
                >
                  {acct.role}
                </button>
              ))}
            </div>
          </details>
        </div>
      </main>
    </div>
  );
}
