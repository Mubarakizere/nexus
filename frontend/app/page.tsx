import Link from 'next/link';
import { YardElevationIllustration } from '@/components/frame-illustrations';
import { SiteFooter, SiteHeader } from '@/components/site-chrome';

const PILLARS = [
  {
    index: '01',
    title: 'Inspected Yard Stock',
    detail: 'Steel frames, props, and beams checked before every dispatch.',
  },
  {
    index: '02',
    title: 'Full Job Coverage',
    detail: 'Partner sourcing bridges peak demand under one delivery.',
  },
  {
    index: '03',
    title: 'Clear Documentation',
    detail: 'Packlists, delivery notes, return checks, and clear billing.',
  },
];

const FEATURED_FLEET = [
  {
    code: 'FRM-H170',
    name: 'H-Frame Scaffolding Set',
    spec: '1.7m × 1.2m galvanized steel · 22 kN/leg',
    rate: 'Daily / Weekly / Monthly',
  },
  {
    code: 'PRP-350',
    name: 'Adjustable Steel Prop',
    spec: '2.0m–3.5m telescopic · heavy-duty collar',
    rate: 'Daily / Weekly / Monthly',
  },
  {
    code: 'FWK-H20',
    name: 'H20 Timber Formwork Beam',
    spec: '3.9m & 2.9m lengths · reinforced ends',
    rate: 'Weekly / Monthly',
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#f6f5f0] text-[#111315]">
      <SiteHeader />

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 sm:px-6 pt-10 pb-14 sm:pt-16 sm:pb-20">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-[#111315]">
                Scaffolding and formwork, ready on site.
              </h1>
              <p className="text-base sm:text-lg text-zinc-600 max-w-md leading-relaxed">
                Reliable frame, prop, and shoring rentals for contractors and civil
                works—dispatched from our yard on your schedule.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/equipment"
                  className="rounded-md bg-[#111315] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#262a2e] transition-colors"
                >
                  Browse Equipment
                </Link>
                <Link
                  href="/contact"
                  className="rounded-md border border-[#cfccc3] bg-white px-5 py-2.5 text-sm font-medium text-[#111315] hover:border-[#111315] transition-colors"
                >
                  Request Quote
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <YardElevationIllustration />
            </div>
          </div>
        </section>

        <section className="border-y border-[#dfddd6] bg-white">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 grid md:grid-cols-3 gap-8 md:divide-x md:divide-[#e8e6de]">
            {PILLARS.map((item, idx) => (
              <div key={item.index} className={idx > 0 ? 'md:pl-8' : ''}>
                <p className="font-mono text-xs text-[#b45309]">{item.index}</p>
                <h2 className="mt-2 text-base font-semibold text-[#111315]">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-sm text-zinc-600 leading-relaxed">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-14 sm:py-16">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#111315]">
                Core Rental Fleet
              </h2>
              <p className="mt-1 text-sm text-zinc-600">
                Standardized dimensions ready for multi-week or custom site schedules.
              </p>
            </div>
            <Link
              href="/equipment"
              className="text-sm font-medium text-[#b45309] hover:underline"
            >
              View full catalogue →
            </Link>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            {FEATURED_FLEET.map((item) => (
              <div
                key={item.code}
                className="rounded-lg border border-[#dfddd6] bg-white p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <span className="font-mono text-xs text-zinc-500">{item.code}</span>
                  <h3 className="mt-1 text-base font-semibold text-[#111315]">
                    {item.name}
                  </h3>
                  <p className="mt-1.5 text-sm text-zinc-600">{item.spec}</p>
                </div>
                <div className="pt-3 border-t border-[#efede6] flex items-center justify-between text-xs">
                  <span className="text-zinc-500">{item.rate}</span>
                  <Link
                    href={`/contact?item=${encodeURIComponent(item.name)}`}
                    className="font-medium text-[#111315] hover:underline"
                  >
                    Inquire
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 sm:px-6 pb-16">
          <div className="rounded-lg border border-[#dfddd6] bg-[#111315] text-white px-6 py-8 sm:px-10 sm:py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <h2 className="text-xl font-semibold tracking-tight">
                Planning an upcoming slab or facade?
              </h2>
              <p className="mt-1 text-sm text-zinc-400">
                Send your dates and quantities for availability confirmation.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/contact"
                className="rounded-md bg-white px-4 py-2.5 text-sm font-medium text-[#111315] hover:bg-zinc-200 transition-colors"
              >
                Request Quote
              </Link>
              <Link
                href="/login"
                className="rounded-md border border-white/20 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/10 transition-colors"
              >
                Staff Portal
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
