'use client';

import Link from 'next/link';
import { useEffect } from 'react';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('NEXUS application error:', error);
  }, [error]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#eef7fc] px-4 py-16 text-[#082e49]">
      <div className="w-full max-w-lg rounded-2xl border border-rose-200 bg-white p-8 shadow-sm text-center space-y-5">
        <div className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-mono font-semibold text-rose-700">
          ERROR 500 · SOMETHING WENT WRONG
        </div>

        <h1 className="text-3xl font-bold tracking-tight text-[#0a3654]">
          Unexpected Application Error
        </h1>

        <p className="text-sm text-[#3d637a] leading-relaxed">
          An unexpected error occurred while loading this page. You can try again or return to
          the dashboard.
        </p>

        {error?.digest && (
          <p className="font-mono text-xs text-[#557a90]">
            Reference ID: {error.digest}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-lg bg-[#0a3654] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0d466d] cursor-pointer transition-colors"
          >
            Try Again
          </button>
          <Link
            href="/dashboard"
            className="rounded-lg bg-[#14b8a6] px-4 py-2.5 text-sm font-semibold text-[#04282b] hover:bg-[#2dd4bf] transition-colors"
          >
            ERP Dashboard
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
