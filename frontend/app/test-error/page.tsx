'use client';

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
      <div className="w-full max-w-md rounded-2xl border border-[#cbe2ee] bg-white p-8 shadow-sm text-center space-y-4">
        <h1 className="text-xl font-bold text-[#0a3654]">
          Error Page Test Utility
        </h1>
        <p className="text-sm text-[#3d637a]">
          Click below (or visit <code className="font-mono text-xs">/test-error?trigger=500</code>) to
          preview the 500 error landing page.
        </p>
        <button
          type="button"
          onClick={() => setManualCrash(true)}
          className="rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 cursor-pointer"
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
