'use client';

import Link from 'next/link';

interface ErrorLandingProps {
  code: string;
  badge: string;
  title: string;
  description: string;
  tone?: 'teal' | 'amber' | 'rose';
  detail?: string;
  primaryAction?: {
    label: string;
    onClick?: () => void;
    href?: string;
  };
}

export function ErrorLanding({
  code,
  badge,
  title,
  description,
  tone = 'teal',
  detail,
  primaryAction,
}: ErrorLandingProps) {
  const badgeStyle =
    tone === 'rose'
      ? 'border-rose-200 bg-rose-50 text-rose-700'
      : tone === 'amber'
        ? 'border-amber-200 bg-amber-50 text-amber-800'
        : 'border-[#bcd8e7] bg-[#f4fafe] text-[#0d9488]';

  const cardBorder =
    tone === 'rose'
      ? 'border-rose-200'
      : tone === 'amber'
        ? 'border-amber-200'
        : 'border-[#cbe2ee]';

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#eef7fc] px-4 py-16 text-[#082e49]">
      <div
        className={`w-full max-w-lg rounded-2xl border ${cardBorder} bg-white p-8 shadow-sm text-center space-y-5`}
      >
        <div
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-mono font-semibold ${badgeStyle}`}
        >
          ERROR {code} · {badge}
        </div>

        <h1 className="text-3xl font-bold tracking-tight text-[#0a3654]">
          {title}
        </h1>

        <p className="text-sm text-[#3d637a] leading-relaxed">{description}</p>

        {detail && (
          <p className="font-mono text-xs text-[#557a90] break-all">{detail}</p>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {primaryAction?.onClick ? (
            <button
              type="button"
              onClick={primaryAction.onClick}
              className="rounded-lg bg-[#0a3654] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0d466d] cursor-pointer transition-colors"
            >
              {primaryAction.label}
            </button>
          ) : primaryAction?.href ? (
            <Link
              href={primaryAction.href}
              className="rounded-lg bg-[#0a3654] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0d466d] transition-colors"
            >
              {primaryAction.label}
            </Link>
          ) : (
            <Link
              href="/"
              className="rounded-lg bg-[#0a3654] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0d466d] transition-colors"
            >
              Back to Home
            </Link>
          )}

          <Link
            href="/dashboard"
            className="rounded-lg bg-[#14b8a6] px-4 py-2.5 text-sm font-semibold text-[#04282b] hover:bg-[#2dd4bf] transition-colors"
          >
            Open ERP Dashboard
          </Link>

          <Link
            href="/"
            className="rounded-lg border border-[#bcd8e7] bg-white px-4 py-2.5 text-sm font-medium text-[#0a3654] hover:border-[#0d9488] transition-colors"
          >
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
