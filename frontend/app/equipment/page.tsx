'use client';

import Link from 'next/link';
import { useState } from 'react';
import { EquipmentAssemblyIllustration } from '@/components/frame-illustrations';
import { SiteFooter, SiteHeader } from '@/components/site-chrome';

type Category = 'All' | 'Scaffolding' | 'Props & Shoring' | 'Formwork' | 'Accessories';

interface EquipmentItem {
  code: string;
  name: string;
  category: Exclude<Category, 'All'>;
  spec: string;
  unit: string;
  terms: string;
}

const CATEGORIES: Category[] = [
  'All',
  'Scaffolding',
  'Props & Shoring',
  'Formwork',
  'Accessories',
];

const EQUIPMENT_LIST: EquipmentItem[] = [
  {
    code: 'FRM-H170',
    name: 'H-Frame Scaffolding Set',
    category: 'Scaffolding',
    spec: '1.7m × 1.2m galvanized steel · 22 kN/leg',
    unit: 'Set',
    terms: 'Daily / Weekly / Monthly',
  },
  {
    code: 'FRM-CUPL',
    name: 'Cuplock Vertical Standard',
    category: 'Scaffolding',
    spec: '2.0m & 3.0m · 48.3mm OD high-grade tube',
    unit: 'Piece',
    terms: 'Weekly / Monthly',
  },
  {
    code: 'PRP-350',
    name: 'Adjustable Steel Prop (3.5m)',
    category: 'Props & Shoring',
    spec: '2.0m–3.5m extension · 20 kN load capacity',
    unit: 'Piece',
    terms: 'Daily / Weekly / Monthly',
  },
  {
    code: 'PRP-450',
    name: 'Heavy-Duty Shoring Prop (4.5m)',
    category: 'Props & Shoring',
    spec: '2.6m–4.5m extension · 28 kN load capacity',
    unit: 'Piece',
    terms: 'Daily / Weekly / Monthly',
  },
  {
    code: 'FWK-H20',
    name: 'H20 Timber Formwork Beam',
    category: 'Formwork',
    spec: '2.9m & 3.9m · reinforced plastic end caps',
    unit: 'Piece',
    terms: 'Weekly / Monthly',
  },
  {
    code: 'FWK-PLY18',
    name: 'Phenolic Formwork Plywood',
    category: 'Formwork',
    spec: '1220mm × 2440mm × 18mm film-faced',
    unit: 'Sheet',
    terms: 'Weekly / Monthly',
  },
  {
    code: 'ACC-JACK',
    name: 'U-Head & Base Jack',
    category: 'Accessories',
    spec: '38mm solid screw · 600mm adjustment',
    unit: 'Piece',
    terms: 'Daily / Weekly / Monthly',
  },
  {
    code: 'ACC-CLMP',
    name: 'Swivel & Right-Angle Coupler',
    category: 'Accessories',
    spec: '48.3mm drop-forged steel clamp',
    unit: 'Piece',
    terms: 'Daily / Weekly / Monthly',
  },
];

export default function EquipmentPage() {
  const [selectedCategory, setSelectedCategory] = useState<Category>('All');

  const filtered =
    selectedCategory === 'All'
      ? EQUIPMENT_LIST
      : EQUIPMENT_LIST.filter((item) => item.category === selectedCategory);

  return (
    <div className="min-h-screen flex flex-col bg-[#eef7fc] text-[#082e49]">
      <SiteHeader />

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-10 sm:py-14 space-y-10">
        <div className="grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-3">
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#082e49]">
              Rental Equipment
            </h1>
            <p className="text-sm sm:text-base text-[#3d637a] leading-relaxed max-w-lg">
              Standardized scaffolding, adjustable props, and formwork components checked
              for load readiness before dispatch.
            </p>
            <div className="pt-2 flex flex-wrap gap-2 text-xs text-[#3d637a]">
              <span className="rounded border border-[#cbe2ee] bg-white px-2.5 py-1">
                Daily, weekly &amp; monthly rates
              </span>
              <span className="rounded border border-[#cbe2ee] bg-white px-2.5 py-1">
                Yard pickup or site delivery
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <EquipmentAssemblyIllustration />
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-[#cbe2ee] pb-4">
          {CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488] hover:text-[#082e49]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <div
              key={item.code}
              className="rounded-lg border border-[#cbe2ee] bg-white p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-[#557a90]">{item.code}</span>
                  <span className="text-[11px] text-[#0f766e] font-medium">
                    {item.category}
                  </span>
                </div>
                <h2 className="mt-1.5 text-base font-semibold text-[#082e49]">
                  {item.name}
                </h2>
                <p className="mt-1 text-sm text-[#3d637a]">{item.spec}</p>
              </div>

              <div className="pt-3 border-t border-[#e1f0f8] flex items-center justify-between text-xs">
                <span className="text-[#557a90]">
                  Unit: <strong className="text-[#082e49]">{item.unit}</strong> ·{' '}
                  {item.terms}
                </span>
                <Link
                  href={`/contact?item=${encodeURIComponent(item.name)}`}
                  className="font-medium text-[#0f766e] hover:underline shrink-0 ml-2"
                >
                  Quote →
                </Link>
              </div>
            </div>
          ))}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
