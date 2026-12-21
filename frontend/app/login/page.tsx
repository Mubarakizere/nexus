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

function StructuralBlueprintGraphic() {
  return (
    <svg
      viewBox="0 0 480 340"
      className="w-full max-w-md h-auto select-none"
      role="img"
      aria-label="NEXUS modular frame structural blueprint"
    >
      <defs>
        <pattern id="loginGrid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path
            d="M 24 0 L 0 0 0 24"
            fill="none"
            stroke="rgba(255,255,255,0.05)"
            strokeWidth="1"
          />
        </pattern>
      </defs>

      <rect
        x="1"
        y="1"
        width="478"
        height="338"
        rx="10"
        fill="url(#loginGrid)"
        stroke="rgba(255,255,255,0.1)"
      />

      {/* Datum baseline */}
      <line
        x1="44"
        y1="278"
        x2="436"
        y2="278"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1.25"
      />

      {/* Isometric-inspired multi-bay frame elevation */}
      {[96, 200, 280, 384].map((x) => (
        <g key={x}>
          <rect x={x - 8} y="272" width="16" height="6" fill="#d97706" rx="1" />
          <line x1={x} y1="252" x2={x} y2="272" stroke="#d97706" strokeWidth="2.5" />
          <line x1={x} y1="74" x2={x} y2="252" stroke="#e4e4e7" strokeWidth="2.5" />
        </g>
      ))}

      {/* Top guardrails */}
      <path
        d="M96 74 V56 H200 V74 M280 74 V56 H384 V74"
        fill="none"
        stroke="#71717a"
        strokeWidth="1.75"
      />

      {/* Horizontal ledgers + decks */}
      {[94, 174, 252].map((y) => (
        <g key={y}>
          <line x1="96" y1={y} x2="200" y2={y} stroke="#f4f4f5" strokeWidth="2.5" />
          <line x1="280" y1={y} x2="384" y2={y} stroke="#f4f4f5" strokeWidth="2.5" />
          <line
            x1="200"
            y1={y}
            x2="280"
            y2={y}
            stroke="#52525b"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
        </g>
      ))}

      {/* Working platform planks */}
      <rect x="98" y="88" width="100" height="5" fill="#d97706" rx="1" />
      <rect x="282" y="88" width="100" height="5" fill="#d97706" rx="1" />

      {/* Diagonal bracing */}
      <g stroke="#a1a1aa" strokeWidth="1.25" opacity="0.8">
        <line x1="96" y1="94" x2="200" y2="174" />
        <line x1="200" y1="94" x2="96" y2="174" />
        <line x1="96" y1="174" x2="200" y2="252" />
        <line x1="200" y1="174" x2="96" y2="252" />

        <line x1="280" y1="94" x2="384" y2="174" />
        <line x1="384" y1="94" x2="280" y2="174" />
        <line x1="280" y1="174" x2="384" y2="252" />
        <line x1="384" y1="174" x2="280" y2="252" />
      </g>

      {/* Architectural axis & spec labels */}
      <line
        x1="96"
        y1="302"
        x2="200"
        y2="302"
        stroke="rgba(217,119,6,0.75)"
        strokeWidth="1"
      />
      <text
        x="148"
        y="316"
        textAnchor="middle"
        fill="#d97706"
        fontSize="10"
        fontFamily="monospace"
      >
        1700 mm
      </text>

      <line
        x1="414"
        y1="94"
        x2="414"
        y2="252"
        stroke="rgba(217,119,6,0.75)"
        strokeWidth="1"
      />
      <text x="422" y="177" fill="#d97706" fontSize="10" fontFamily="monospace">
        3.4 m
      </text>

      <text x="24" y="30" fill="#71717a" fontSize="10" fontFamily="monospace">
        SYS-01 · FRAME &amp; SHORING CONTROL
      </text>
      <circle cx="448" cy="26" r="3" fill="#10b981" />
    </svg>
  );
}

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
        setErrorMessage('Unable to connect to the API server on port 8000.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#f6f5f0] text-[#111315]">
      {/* Left Architectural Panel (Desktop) */}
      <aside className="hidden lg:flex lg:col-span-6 relative overflow-hidden bg-[#111315] text-white p-10 xl:p-14 flex-col justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              'radial-gradient(circle at 18% 15%, rgba(217,119,6,0.18), transparent 45%)',
          }}
        />

        <div className="relative flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <span className="h-9 w-9 rounded-md bg-amber-500 text-[#111315] flex items-center justify-center font-mono text-xs font-bold tracking-tight">
              NX
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">
                NEXUS
              </p>
              <p className="text-[11px] font-mono uppercase tracking-widest text-zinc-400">
                Frame Management
              </p>
            </div>
          </Link>

          <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[11px] text-zinc-300">
            Operations Portal
          </span>
        </div>

        <div className="relative my-auto py-8 flex flex-col items-start gap-8">
          <StructuralBlueprintGraphic />
          <div className="max-w-md space-y-2">
            <h2 className="text-2xl xl:text-3xl font-semibold tracking-tight leading-snug text-white">
              Precision control from yard to job site.
            </h2>
            <p className="font-mono text-xs tracking-wide text-zinc-400">
              INVENTORY · ALLOCATIONS · DISPATCH · INVOICING
            </p>
          </div>
        </div>

        <div className="relative flex items-center justify-between border-t border-white/10 pt-5 text-xs text-zinc-400">
          <span>NEXUS Frame Management System</span>
          <span className="font-mono text-zinc-500">v1.0</span>
        </div>
      </aside>

      {/* Right Sign-In Column */}
      <div className="lg:col-span-6 flex flex-col min-h-screen">
        <header className="px-5 sm:px-8 h-16 flex items-center justify-between border-b border-[#e4e2da] lg:border-b-0">
          <Link href="/" className="flex lg:hidden items-center gap-2.5">
            <span className="h-8 w-8 rounded-md bg-[#111315] text-amber-400 flex items-center justify-center font-mono text-xs font-bold">
              NX
            </span>
            <span className="text-sm font-semibold tracking-tight">NEXUS</span>
          </Link>

          <div className="hidden lg:block" />

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#dfddd6] bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-[#111315] hover:text-[#111315] transition-colors"
          >
            <svg
              viewBox="0 0 16 16"
              fill="none"
              className="h-3.5 w-3.5"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path d="M10 3.5L5.5 8L10 12.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Back to website
          </Link>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 sm:px-8 py-8 sm:py-12">
          <div className="w-full max-w-[420px] space-y-5">
            <div className="rounded-xl border border-[#dfddd6] bg-white shadow-[0_14px_36px_-16px_rgba(17,19,21,0.12)] overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-[#111315] via-[#b45309] to-amber-500" />

              <div className="p-6 sm:p-8">
                <div className="mb-6">
                  <p className="font-mono text-[11px] font-medium uppercase tracking-widest text-[#b45309]">
                    Staff Portal
                  </p>
                  <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#111315]">
                    Sign in to NEXUS
                  </h1>
                  <p className="mt-1 text-sm text-zinc-500">
                    Enter your credentials to continue.
                  </p>
                </div>

                {errorMessage && (
                  <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                    <svg
                      viewBox="0 0 16 16"
                      fill="currentColor"
                      className="h-4 w-4 shrink-0 mt-0.5 text-rose-600"
                    >
                      <path d="M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM7.25 4.75a.75.75 0 011.5 0v3.5a.75.75 0 01-1.5 0v-3.5zm.75 6.5a.875.875 0 110-1.75.875.875 0 010 1.75z" />
                    </svg>
                    <span>{errorMessage}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="email"
                      className="block text-xs font-medium text-zinc-700 mb-1.5"
                    >
                      Work Email
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-zinc-400">
                        <svg
                          viewBox="0 0 16 16"
                          fill="none"
                          className="h-4 w-4"
                          stroke="currentColor"
                          strokeWidth="1.4"
                        >
                          <rect x="2" y="3.5" width="12" height="9" rx="1.5" />
                          <path d="M2.5 4.5L8 8.75L13.5 4.5" strokeLinecap="round" />
                        </svg>
                      </span>
                      <input
                        id="email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@nexus.local"
                        className="w-full rounded-lg border border-[#d6d3cb] bg-[#fcfcfa] pl-9 pr-3.5 py-2.5 text-sm text-[#111315] placeholder:text-zinc-400 focus:border-[#b45309] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#b45309]/15 transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="password"
                      className="block text-xs font-medium text-zinc-700 mb-1.5"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-zinc-400">
                        <svg
                          viewBox="0 0 16 16"
                          fill="none"
                          className="h-4 w-4"
                          stroke="currentColor"
                          strokeWidth="1.4"
                        >
                          <rect x="3" y="7" width="10" height="6.5" rx="1.5" />
                          <path d="M5.25 7V5.25a2.75 2.75 0 115.5 0V7" />
                        </svg>
                      </span>
                      <input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-lg border border-[#d6d3cb] bg-[#fcfcfa] pl-9 pr-11 py-2.5 text-sm text-[#111315] placeholder:text-zinc-400 focus:border-[#b45309] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#b45309]/15 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute inset-y-0 right-2.5 flex items-center px-1 text-zinc-400 hover:text-[#111315] cursor-pointer"
                      >
                        {showPassword ? (
                          <svg
                            viewBox="0 0 16 16"
                            fill="none"
                            className="h-4 w-4"
                            stroke="currentColor"
                            strokeWidth="1.4"
                          >
                            <path d="M2 2l12 12" strokeLinecap="round" />
                            <path
                              d="M6.5 3.7A6.7 6.7 0 0114 8a6.8 6.8 0 01-2.1 2.7M4.1 5.3A6.8 6.8 0 002 8a6.8 6.8 0 006 4.5c.8 0 1.6-.15 2.3-.4"
                              strokeLinecap="round"
                            />
                          </svg>
                        ) : (
                          <svg
                            viewBox="0 0 16 16"
                            fill="none"
                            className="h-4 w-4"
                            stroke="currentColor"
                            strokeWidth="1.4"
                          >
                            <path d="M1.8 8S4.2 3.5 8 3.5 14.2 8 14.2 8 11.8 12.5 8 12.5 1.8 8 1.8 8z" />
                            <circle cx="8" cy="8" r="1.8" />
                          </svg>
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="mt-2 w-full h-11 rounded-lg bg-[#111315] px-4 text-sm font-medium text-white hover:bg-[#1e2328] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>{submitting ? 'Signing in...' : 'Sign in'}</span>
                    {!submitting && (
                      <svg
                        viewBox="0 0 16 16"
                        fill="none"
                        className="h-4 w-4"
                        stroke="currentColor"
                        strokeWidth="1.5"
                      >
                        <path
                          d="M3.5 8h9m-3.5-3.5L12.5 8 9 11.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </button>
                </form>
              </div>

              <div className="border-t border-[#efede6] bg-[#faf9f5] px-6 sm:px-8 py-3 flex items-center justify-between text-[11px] text-zinc-500">
                <span>Role-based staff access</span>
                <span className="font-mono text-zinc-400">Sanctum API</span>
              </div>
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
                    className="rounded-md border border-[#d6d3cb] bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:border-[#b45309] hover:text-[#111315] cursor-pointer transition-colors"
                  >
                    {acct.role}
                  </button>
                ))}
              </div>
            </details>
          </div>
        </main>
      </div>
    </div>
  );
}
