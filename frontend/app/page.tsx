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
    <div className="min-h-screen flex flex-col bg-[#eef7fc] text-[#082e49]">
      <SiteHeader />

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 sm:px-6 pt-10 pb-14 sm:pt-16 sm:pb-20">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-[#082e49]">
                Scaffolding and formwork, ready on site.
              </h1>
              <p className="text-base sm:text-lg text-[#3d637a] max-w-md leading-relaxed">
                Reliable frame, prop, and shoring rentals for contractors and civil
                works—dispatched from our yard on your schedule.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/equipment"
                  className="rounded-md bg-[#0a3654] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#0e4d73] transition-colors"
                >
                  Browse Equipment
                </Link>
                <Link
                  href="/contact"
                  className="rounded-md border border-[#14b8a6] bg-white px-5 py-2.5 text-sm font-medium text-[#0f766e] hover:bg-[#f0fdfa] transition-colors"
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

        <section className="border-y border-[#cbe2ee] bg-white">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 grid md:grid-cols-3 gap-8 md:divide-x md:divide-[#e1f0f8]">
            {PILLARS.map((item, idx) => (
              <div key={item.index} className={idx > 0 ? 'md:pl-8' : ''}>
                <p className="font-mono text-xs font-semibold text-[#0d9488]">
                  {item.index}
                </p>
                <h2 className="mt-2 text-base font-semibold text-[#082e49]">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-sm text-[#3d637a] leading-relaxed">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-14 sm:py-16">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#082e49]">
                Core Rental Fleet
              </h2>
              <p className="mt-1 text-sm text-[#3d637a]">
                Standardized dimensions ready for multi-week or custom site schedules.
              </p>
            </div>
            <Link
              href="/equipment"
              className="text-sm font-medium text-[#0f766e] hover:underline"
            >
              View full catalogue →
            </Link>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            {FEATURED_FLEET.map((item) => (
              <div
                key={item.code}
                className="rounded-lg border border-[#cbe2ee] bg-white p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <span className="font-mono text-xs text-[#0d9488]">{item.code}</span>
                  <h3 className="mt-1 text-base font-semibold text-[#082e49]">
                    {item.name}
                  </h3>
                  <p className="mt-1.5 text-sm text-[#3d637a]">{item.spec}</p>
                </div>
                <div className="pt-3 border-t border-[#e1f0f8] flex items-center justify-between text-xs">
                  <span className="text-[#557a90]">{item.rate}</span>
                  <Link
                    href={`/contact?item=${encodeURIComponent(item.name)}`}
                    className="font-medium text-[#0a3654] hover:text-[#0d9488]"
                  >
                    Inquire
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 sm:px-6 pb-16">
          <div className="rounded-lg border border-[#0e4d73] bg-[#0a3654] text-white px-6 py-8 sm:px-10 sm:py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <h2 className="text-xl font-semibold tracking-tight">
                Planning an upcoming slab or facade?
              </h2>
              <p className="mt-1 text-sm text-[#b8d7e8]">
                Send your dates and quantities for availability confirmation.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/contact"
                className="rounded-md bg-[#14b8a6] px-4 py-2.5 text-sm font-semibold text-[#05282c] hover:bg-[#2dd4bf] transition-colors"
              >
                Request Quote
              </Link>
              <Link
                href="/login"
                className="rounded-md border border-white/25 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/10 transition-colors"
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
