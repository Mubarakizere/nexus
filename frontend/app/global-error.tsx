'use client';

import Link from 'next/link';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex items-center justify-center bg-[#eef7fc] px-4 py-16 text-[#082e49] antialiased">
        <div className="w-full max-w-lg rounded-2xl border border-rose-200 bg-white p-8 shadow-sm text-center space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-mono font-semibold text-rose-700">
            CRITICAL ERROR · NEXUS
          </div>
          <h1 className="text-2xl font-bold text-[#0a3654]">
            Application Recovery Needed
          </h1>
          <p className="text-sm text-[#3d637a]">
            A root-level error occurred. Click reload below to recover your session.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => reset()}
              className="rounded-lg bg-[#0a3654] px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              Reload Application
            </button>
            <Link
              href="/"
              className="rounded-lg border border-[#bcd8e7] bg-white px-4 py-2.5 text-sm font-medium text-[#0a3654]"
            >
              Go Home
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
