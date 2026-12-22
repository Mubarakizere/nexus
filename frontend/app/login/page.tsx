'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { useToast } from '@/components/toast-provider';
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
            stroke="rgba(238,247,252,0.07)"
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
        stroke="rgba(225,240,248,0.14)"
      />

      {/* Datum baseline */}
      <line
        x1="44"
        y1="278"
        x2="436"
        y2="278"
        stroke="rgba(225,240,248,0.35)"
        strokeWidth="1.25"
      />

      {/* Isometric-inspired multi-bay frame elevation */}
      {[96, 200, 280, 384].map((x) => (
        <g key={x}>
          <rect x={x - 8} y="272" width="16" height="6" fill="#2dd4bf" rx="1" />
          <line x1={x} y1="252" x2={x} y2="272" stroke="#2dd4bf" strokeWidth="2.5" />
          <line x1={x} y1="74" x2={x} y2="252" stroke="#eef7fc" strokeWidth="2.5" />
        </g>
      ))}

      {/* Top guardrails */}
      <path
        d="M96 74 V56 H200 V74 M280 74 V56 H384 V74"
        fill="none"
        stroke="#9ec6dc"
        strokeWidth="1.75"
      />

      {/* Horizontal ledgers + decks */}
      {[94, 174, 252].map((y) => (
        <g key={y}>
          <line x1="96" y1={y} x2="200" y2={y} stroke="#ffffff" strokeWidth="2.5" />
          <line x1="280" y1={y} x2="384" y2={y} stroke="#ffffff" strokeWidth="2.5" />
          <line
            x1="200"
            y1={y}
            x2="280"
            y2={y}
            stroke="#6ca2c0"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
        </g>
      ))}

      {/* Working platform planks (Aqua Green accent) */}
      <rect x="98" y="88" width="100" height="5" fill="#14b8a6" rx="1" />
      <rect x="282" y="88" width="100" height="5" fill="#14b8a6" rx="1" />

      {/* Diagonal bracing */}
      <g stroke="#9ec6dc" strokeWidth="1.25" opacity="0.85">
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
        stroke="rgba(45,212,191,0.85)"
        strokeWidth="1"
      />
      <text
        x="148"
        y="316"
        textAnchor="middle"
        fill="#2dd4bf"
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
        stroke="rgba(45,212,191,0.85)"
        strokeWidth="1"
      />
      <text x="422" y="177" fill="#2dd4bf" fontSize="10" fontFamily="monospace">
        3.4 m
      </text>

      <text x="24" y="30" fill="#9ec6dc" fontSize="10" fontFamily="monospace">
        SYS-01 · FRAME &amp; SHORING CONTROL
      </text>
      <circle cx="448" cy="26" r="3" fill="#2dd4bf" />
    </svg>
  );
}

export default function LoginPage() {
  const { user, isLoading, login } = useAuth();
  const toast = useToast();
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
      toast.success('Signed in successfully.');
      router.replace('/dashboard');
    } catch (error) {
      const msg =
        error instanceof ApiError
          ? error.message
          : 'Unable to connect to the API server on port 8000.';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#eef7fc] text-[#082e49]">
      {/* Left Ocean Architectural Panel (30% Secondary) */}
      <aside className="hidden lg:flex lg:col-span-6 relative overflow-hidden bg-[#0a3654] text-white p-10 xl:p-14 flex-col justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              'radial-gradient(circle at 18% 15%, rgba(20,184,166,0.20), transparent 48%)',
          }}
        />

        <div className="relative flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <span className="h-9 w-9 rounded-md bg-[#14b8a6] text-[#05292c] flex items-center justify-center font-mono text-xs font-bold tracking-tight">
              NX
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">NEXUS</p>
              <p className="text-[11px] font-mono uppercase tracking-widest text-[#9ec6dc]">
                Frame Management
              </p>
            </div>
          </Link>

          <span className="rounded-full border border-white/15 bg-white/8 px-3 py-1 font-mono text-[11px] text-[#cbe2ee]">
            Operations Portal
          </span>
        </div>

        <div className="relative my-auto py-8 flex flex-col items-start gap-8">
          <StructuralBlueprintGraphic />
          <div className="max-w-md space-y-2">
            <h2 className="text-2xl xl:text-3xl font-semibold tracking-tight leading-snug text-white">
              Precision control from yard to job site.
            </h2>
            <p className="font-mono text-xs tracking-wide text-[#9ec6dc]">
              INVENTORY · ALLOCATIONS · DISPATCH · INVOICING
            </p>
          </div>
        </div>

        <div className="relative flex items-center justify-between border-t border-white/15 pt-5 text-xs text-[#b8d7e8]">
          <span>NEXUS Frame Management System</span>
          <span className="font-mono text-[#2dd4bf]">RWF · v1.0</span>
        </div>
      </aside>

      {/* Right Ice Blue Sign-In Column (60% Main) */}
      <div className="lg:col-span-6 flex flex-col min-h-screen">
        <header className="px-5 sm:px-8 h-16 flex items-center justify-between border-b border-[#cbe2ee] lg:border-b-0">
          <Link href="/" className="flex lg:hidden items-center gap-2.5">
            <span className="h-8 w-8 rounded-md bg-[#0a3654] text-[#2dd4bf] flex items-center justify-center font-mono text-xs font-bold">
              NX
            </span>
            <span className="text-sm font-semibold tracking-tight text-[#082e49]">
              NEXUS
            </span>
          </Link>

          <div className="hidden lg:block" />

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#cbe2ee] bg-white px-3 py-1.5 text-xs font-medium text-[#3d637a] hover:border-[#0a3654] hover:text-[#082e49] transition-colors"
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
            <div className="rounded-xl border border-[#cbe2ee] bg-white shadow-[0_14px_36px_-16px_rgba(10,54,84,0.14)] overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-[#0a3654] via-[#0e7490] to-[#14b8a6]" />

              <div className="p-6 sm:p-8">
                <div className="mb-6">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[#0d9488]">
                    Staff Portal
                  </p>
                  <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#082e49]">
                    Sign in to NEXUS
                  </h1>
                  <p className="mt-1 text-sm text-[#557a90]">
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
                      className="block text-xs font-medium text-[#0a3654] mb-1.5"
                    >
                      Work Email
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[#557a90]">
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
                        className="w-full rounded-lg border border-[#bcd8e7] bg-[#f7fbfe] pl-9 pr-3.5 py-2.5 text-sm text-[#082e49] placeholder:text-[#7da1b6] focus:border-[#0d9488] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#14b8a6]/20 transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="password"
                      className="block text-xs font-medium text-[#0a3654] mb-1.5"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[#557a90]">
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
                        className="w-full rounded-lg border border-[#bcd8e7] bg-[#f7fbfe] pl-9 pr-11 py-2.5 text-sm text-[#082e49] placeholder:text-[#7da1b6] focus:border-[#0d9488] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#14b8a6]/20 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute inset-y-0 right-2.5 flex items-center px-1 text-[#557a90] hover:text-[#082e49] cursor-pointer"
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
                    className="mt-2 w-full h-11 rounded-lg bg-[#0a3654] px-4 text-sm font-medium text-white hover:bg-[#0e4d73] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>{submitting ? 'Signing in...' : 'Sign in'}</span>
                    {!submitting && (
                      <svg
                        viewBox="0 0 16 16"
                        fill="none"
                        className="h-4 w-4 text-[#2dd4bf]"
                        stroke="currentColor"
                        strokeWidth="1.6"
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

              <div className="border-t border-[#e1f0f8] bg-[#f4fafe] px-6 sm:px-8 py-3 flex items-center justify-between text-[11px] text-[#557a90]">
                <span>Role-based staff access</span>
                <span className="font-mono text-[#0f766e]">Sanctum API</span>
              </div>
            </div>

            <details className="text-xs text-[#557a90] px-1">
              <summary className="cursor-pointer select-none hover:text-[#082e49]">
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
                    className="rounded-md border border-[#bcd8e7] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0a3654] hover:border-[#0d9488] hover:text-[#0f766e] cursor-pointer transition-colors"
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
