'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';

function TestErrorTrigger() {
  const searchParams = useSearchParams();
  const [manualCrash, setManualCrash] = useState(false);

  if (manualCrash || searchParams.get('trigger') === '500') {
    throw new Error('Test 500 error triggered for NEXUS error landing page verification.');
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#eef7fc] px-4 py-16 text-[#082e49]">
      <div className="w-full max-w-lg rounded-2xl border border-[#cbe2ee] bg-white p-8 shadow-sm text-center space-y-5">
        <h1 className="text-xl font-bold text-[#0a3654]">
          NEXUS Error Landing Pages Directory
        </h1>
        <p className="text-sm text-[#3d637a]">
          Use these links to preview every HTTP error landing page:
        </p>
        <div className="grid sm:grid-cols-2 gap-3 text-sm">
          <Link
            href="/unauthorized"
            className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 font-semibold text-amber-800 hover:bg-amber-100"
          >
            401 · Unauthorized
          </Link>
          <Link
            href="/forbidden"
            className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 font-semibold text-rose-700 hover:bg-rose-100"
          >
            403 · Forbidden
          </Link>
          <Link
            href="/this-page-does-not-exist"
            className="rounded-lg border border-[#bcd8e7] bg-[#f4fafe] px-4 py-2.5 font-semibold text-[#0a3654] hover:bg-[#e1f0f8]"
          >
            404 · Not Found
          </Link>
          <Link
            href="/maintenance"
            className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 font-semibold text-amber-800 hover:bg-amber-100"
          >
            503 · Maintenance
          </Link>
        </div>
        <button
          type="button"
          onClick={() => setManualCrash(true)}
          className="w-full rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 cursor-pointer"
        >
          Trigger 500 Error Page
        </button>
      </div>
    </main>
  );
}

export default function TestErrorPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Loading...</div>}>
      <TestErrorTrigger />
    </Suspense>
  );
}
