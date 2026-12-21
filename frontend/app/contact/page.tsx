'use client';

import { FormEvent, Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { SiteFooter, SiteHeader } from '@/components/site-chrome';

function ContactQuoteForm() {
  const searchParams = useSearchParams();
  const initialItem = searchParams.get('item') ?? '';

  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [contact, setContact] = useState('');
  const [equipment, setEquipment] = useState(initialItem);
  const [dates, setDates] = useState('');
  const [siteLocation, setSiteLocation] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="rounded-lg border border-[#dfddd6] bg-white p-6 sm:p-8 space-y-4">
        <p className="font-mono text-xs uppercase text-emerald-700">Request noted</p>
        <h2 className="text-xl font-semibold text-[#111315]">
          Thank you, {name}.
        </h2>
        <p className="text-sm text-zinc-600 leading-relaxed">
          Your rental inquiry for{' '}
          <strong className="text-[#111315]">{equipment || 'site materials'}</strong>{' '}
          {dates ? `(${dates}) ` : ''}
          is ready for our sales team. Call our yard directly for urgent same-day
          dispatch.
        </p>
        <button
          type="button"
          onClick={() => {
            setSubmitted(false);
            setName('');
            setCompany('');
            setContact('');
            setEquipment('');
            setDates('');
            setSiteLocation('');
          }}
          className="rounded-md border border-[#d6d3cb] px-4 py-2 text-xs font-medium text-[#111315] hover:border-[#111315] cursor-pointer"
        >
          Send another inquiry
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-lg border border-[#dfddd6] bg-white p-6 sm:p-8 space-y-4"
    >
      <h2 className="text-lg font-semibold text-[#111315]">Request a Quote</h2>
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">
            Your Name
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
            className="w-full rounded-md border border-[#d6d3cb] px-3 py-2 text-sm focus:border-[#111315] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">
            Company
          </label>
          <input
            type="text"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Contractor or site name"
            className="w-full rounded-md border border-[#d6d3cb] px-3 py-2 text-sm focus:border-[#111315] focus:outline-none"
          />
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">
            Phone or Email
          </label>
          <input
            type="text"
            required
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="+250 788 ... or email"
            className="w-full rounded-md border border-[#d6d3cb] px-3 py-2 text-sm focus:border-[#111315] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">
            Rental Dates
          </label>
          <input
            type="text"
            value={dates}
            onChange={(e) => setDates(e.target.value)}
            placeholder="e.g. Jan 10 – Feb 14"
            className="w-full rounded-md border border-[#d6d3cb] px-3 py-2 text-sm focus:border-[#111315] focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-zinc-700 mb-1">
          Job Site Location
        </label>
        <input
          type="text"
          value={siteLocation}
          onChange={(e) => setSiteLocation(e.target.value)}
          placeholder="District / street / landmark"
          className="w-full rounded-md border border-[#d6d3cb] px-3 py-2 text-sm focus:border-[#111315] focus:outline-none"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-zinc-700 mb-1">
          Materials &amp; Quantities
        </label>
        <textarea
          rows={3}
          required
          value={equipment}
          onChange={(e) => setEquipment(e.target.value)}
          placeholder="e.g. 120 H-Frames, 200 steel props (3.5m)"
          className="w-full rounded-md border border-[#d6d3cb] px-3 py-2 text-sm focus:border-[#111315] focus:outline-none"
        />
      </div>

      <button
        type="submit"
        className="w-full sm:w-auto rounded-md bg-[#111315] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#262a2e] transition-colors cursor-pointer"
      >
        Send Inquiry
      </button>
    </form>
  );
}

export default function ContactPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#f6f5f0] text-[#111315]">
      <SiteHeader />

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-10 sm:py-14">
        <div className="grid lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 space-y-6">
            <div>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
                Contact &amp; Yard
              </h1>
              <p className="mt-2 text-sm sm:text-base text-zinc-600 leading-relaxed">
                Check availability by date range or schedule a yard inspection and site
                delivery.
              </p>
            </div>

            <dl className="divide-y divide-[#dfddd6] border-y border-[#dfddd6] text-sm">
              <div className="py-3.5 flex justify-between gap-4">
                <dt className="text-zinc-500">Dispatch Hours</dt>
                <dd className="font-medium text-right">Mon–Sat · 07:00–17:30</dd>
              </div>
              <div className="py-3.5 flex justify-between gap-4">
                <dt className="text-zinc-500">Phone</dt>
                <dd className="font-mono text-xs sm:text-sm text-right">
                  +250 788 000 001
                </dd>
              </div>
              <div className="py-3.5 flex justify-between gap-4">
                <dt className="text-zinc-500">Email</dt>
                <dd className="text-right">ops@nexus.local</dd>
              </div>
              <div className="py-3.5 flex justify-between gap-4">
                <dt className="text-zinc-500">Yard</dt>
                <dd className="text-right">Industrial Zone · Plot 14</dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-7">
            <Suspense
              fallback={
                <div className="rounded-lg border border-[#dfddd6] bg-white p-8 text-sm text-zinc-500">
                  Loading form...
                </div>
              }
            >
              <ContactQuoteForm />
            </Suspense>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
