'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';

const PUBLIC_LINKS = [
  { label: 'Home', href: '/' },
  { label: 'Equipment', href: '/equipment' },
  { label: 'Contact', href: '/contact' },
];

export function SiteHeader() {
  const { user } = useAuth();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-[#cbe2ee] bg-[#eef7fc]/95 backdrop-blur">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="h-8 w-8 rounded-md bg-[#0a3654] text-[#2dd4bf] flex items-center justify-center font-mono text-xs font-bold tracking-tight">
            NX
          </span>
          <span className="text-sm font-semibold tracking-tight text-[#082e49]">
            NEXUS
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-7">
          {PUBLIC_LINKS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`text-sm transition-colors ${
                  active
                    ? 'font-semibold text-[#0a3654] underline decoration-[#14b8a6] decoration-2 underline-offset-8'
                    : 'text-[#3d637a] hover:text-[#082e49]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          <Link
            href={user ? '/dashboard' : '/login'}
            className="rounded-md bg-[#0a3654] px-4 py-2 text-xs font-medium text-white hover:bg-[#0e4d73] transition-colors"
          >
            {user ? 'Workspace' : 'Staff Login'}
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="Toggle navigation"
          className="md:hidden rounded-md border border-[#bcd8e7] bg-white px-3 py-1.5 text-xs font-medium text-[#082e49]"
        >
          {menuOpen ? 'Close' : 'Menu'}
        </button>
      </div>

      {menuOpen && (
        <div className="md:hidden border-t border-[#cbe2ee] bg-[#eef7fc] px-4 py-4 space-y-3">
          <div className="flex flex-col space-y-2">
            {PUBLIC_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className={`py-1.5 text-sm ${
                  pathname === item.href
                    ? 'font-semibold text-[#0d9488]'
                    : 'text-[#3d637a]'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
          <Link
            href={user ? '/dashboard' : '/login'}
            onClick={() => setMenuOpen(false)}
            className="block w-full text-center rounded-md bg-[#0a3654] px-4 py-2.5 text-xs font-medium text-white"
          >
            {user ? 'Open Workspace' : 'Staff Login'}
          </Link>
        </div>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-[#cbe2ee] bg-[#e1f0f8]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6 text-sm text-[#3d637a]">
        <div>
          <p className="font-semibold text-[#082e49]">NEXUS Frame Management</p>
          <p className="mt-1 text-xs text-[#557a90]">
            Scaffolding, shoring props &amp; formwork rentals · Mon–Sat 07:00–17:30
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-5 text-xs">
          <Link href="/" className="hover:text-[#082e49]">
            Home
          </Link>
          <Link href="/equipment" className="hover:text-[#082e49]">
            Equipment
          </Link>
          <Link href="/contact" className="hover:text-[#082e49]">
            Contact
          </Link>
          <Link href="/login" className="font-medium text-[#0f766e] hover:underline">
            Staff Portal
          </Link>
        </div>
      </div>
    </footer>
  );
}
