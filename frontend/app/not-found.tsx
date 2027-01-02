import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-[#eef7fc] px-4 py-16 text-[#082e49]">
      <div className="w-full max-w-lg rounded-2xl border border-[#cbe2ee] bg-white p-8 shadow-sm text-center space-y-5">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#bcd8e7] bg-[#f4fafe] px-3 py-1 text-xs font-mono font-semibold text-[#0d9488]">
          ERROR 404 · PAGE NOT FOUND
        </div>

        <h1 className="text-3xl font-bold tracking-tight text-[#0a3654]">
          We couldn&apos;t find that page
        </h1>

        <p className="text-sm text-[#3d637a] leading-relaxed">
          The page or record you requested may have been moved, renamed, or does not exist on
          NEXUS Frame Management.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/"
            className="rounded-lg bg-[#0a3654] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0d466d] transition-colors"
          >
            Back to Home
          </Link>
          <Link
            href="/dashboard"
            className="rounded-lg bg-[#14b8a6] px-4 py-2.5 text-sm font-semibold text-[#04282b] hover:bg-[#2dd4bf] transition-colors"
          >
            Open ERP Dashboard
          </Link>
          <Link
            href="/equipment"
            className="rounded-lg border border-[#bcd8e7] bg-white px-4 py-2.5 text-sm font-medium text-[#0a3654] hover:border-[#0d9488] transition-colors"
          >
            View Equipment
          </Link>
        </div>
      </div>
    </main>
  );
}
