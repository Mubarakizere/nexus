'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth-provider';

interface NavItem {
  label: string;
  href?: string;
  permission?: string;
  badge?: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Workspace',
    items: [{ label: 'Dashboard', href: '/dashboard', badge: 'Live' }],
  },
  {
    title: 'Operations',
    items: [
      { label: 'Materials & Stock', badge: 'Day 2' },
      { label: 'Customers & Rates', badge: 'Day 3' },
      { label: 'Rental Orders', badge: 'Day 4' },
      { label: 'Packlists & Dispatch', badge: 'Day 5' },
      { label: 'Returns & Closing', badge: 'Day 6' },
    ],
  },
  {
    title: 'Finance & Control',
    items: [
      { label: 'Invoices & Payments', badge: 'Day 7' },
      { label: 'Management Control', badge: 'Day 8' },
      { label: 'Reports Center', badge: 'Day 9' },
    ],
  },
  {
    title: 'Administration',
    items: [
      { label: 'Users & Roles', href: '/settings/users', permission: 'manage_users' },
      { label: 'Company Settings', href: '/settings/company' },
      { label: 'Audit Trail', href: '/settings/audit-logs', permission: 'view_audit_logs' },
    ],
  },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function RoleBadge({ role, label }: { role: string; label?: string }) {
  const styles: Record<string, string> = {
    admin: 'bg-amber-500/15 text-amber-800 border-amber-500/30',
    manager: 'bg-sky-500/15 text-sky-800 border-sky-500/30',
    sales: 'bg-emerald-500/15 text-emerald-800 border-emerald-500/30',
    store: 'bg-orange-500/15 text-orange-800 border-orange-500/30',
    finance: 'bg-indigo-500/15 text-indigo-800 border-indigo-500/30',
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${styles[role] ?? 'bg-zinc-100 text-zinc-700 border-zinc-300'}`}
    >
      {label ?? role}
    </span>
  );
}

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, companySettings, isLoading, logout, hasPermission } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!accountMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(event.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

  if (isLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f4f5f2]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-[#13171a] text-amber-400 flex items-center justify-center font-mono text-sm font-bold tracking-tight">
            NX
          </div>
          <p className="text-sm text-zinc-600">Loading NEXUS workspace...</p>
        </div>
      </div>
    );
  }

  const handleSignOut = async () => {
    setAccountMenuOpen(false);
    await logout();
    router.replace('/login');
  };

  const renderSidebar = (scrollable: boolean) => (
    <div className="flex h-full flex-col bg-[#13171a] text-zinc-200 select-none">
      <div className="h-16 shrink-0 border-b border-white/10 px-4 flex items-center">
        <Link href="/dashboard" className="flex items-center gap-3 min-w-0">
          <div className="h-8 w-8 shrink-0 rounded-md bg-amber-500 text-[#13171a] flex items-center justify-center font-mono text-xs font-bold">
            NX
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-white">
              {companySettings?.company_name ?? 'NEXUS Frame Management'}
            </p>
            <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
              Rental &amp; Yard ERP
            </p>
          </div>
        </Link>
      </div>

      <nav
        className={`flex-1 px-3 py-3 space-y-3 ${
          scrollable ? 'overflow-y-auto' : 'overflow-hidden'
        }`}
      >
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.permission || hasPermission(item.permission),
          );

          if (visibleItems.length === 0) {
            return null;
          }

          return (
            <div key={group.title}>
              <p className="px-2.5 mb-1 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                {group.title}
              </p>
              <ul className="space-y-0.5">
                {visibleItems.map((item) => {
                  if (!item.href) {
                    return (
                      <li key={item.label}>
                        <div className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] text-zinc-500 cursor-not-allowed">
                          <span className="truncate">{item.label}</span>
                          {item.badge && (
                            <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-mono text-zinc-500">
                              {item.badge}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  }

                  const active =
                    item.href === '/dashboard'
                      ? pathname === '/dashboard'
                      : pathname.startsWith(item.href);

                  return (
                    <li key={item.label}>
                      <Link
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                          active
                            ? 'bg-amber-500 text-[#13171a]'
                            : 'text-zinc-300 hover:bg-white/8 hover:text-white'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        {item.badge && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-mono ${
                              active
                                ? 'bg-[#13171a]/15 text-[#13171a]'
                                : 'bg-emerald-500/15 text-emerald-300'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-white/10 px-4 py-3 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
          <span className="truncate text-zinc-300 font-medium">{user.role_label}</span>
        </div>
        <span className="font-mono text-[11px] rounded bg-white/10 px-2 py-0.5 text-amber-300 shrink-0">
          {companySettings?.currency ?? 'RWF'}
        </span>
      </div>
    </div>
  );

  const initials = getInitials(user.name);

  return (
    <div className="min-h-screen flex bg-[#f4f5f2]">
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[#dfe3dc]">
        <div className="sticky top-0 h-screen overflow-hidden">
          {renderSidebar(false)}
        </div>
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-68 max-w-[85vw] h-full">
            {renderSidebar(true)}
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 border-b border-[#dfe3dc] bg-white/95 backdrop-blur">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 min-h-16 py-2.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden rounded-lg border border-[#dfe3dc] p-2 text-zinc-700 hover:bg-zinc-100 cursor-pointer"
              >
                <svg
                  viewBox="0 0 20 20"
                  fill="none"
                  className="h-4 w-4"
                  stroke="currentColor"
                  strokeWidth="1.75"
                >
                  <path d="M3 5h14M3 10h14M3 15h14" strokeLinecap="round" />
                </svg>
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-base sm:text-lg font-semibold tracking-tight text-[#14181b]">
                  {title}
                </h1>
                {subtitle && (
                  <p className="hidden sm:block truncate text-xs text-zinc-500">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              {companySettings && (
                <Link
                  href="/settings/company"
                  title="Company billing & document settings"
                  className="hidden xl:inline-flex items-center gap-2 rounded-lg border border-[#dfe3dc] bg-[#f8f9f7] px-3 py-1.5 text-xs text-zinc-700 hover:border-amber-500/60 transition-colors"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span className="font-mono font-semibold text-zinc-900">
                    {companySettings.currency}
                  </span>
                  <span className="text-zinc-300">·</span>
                  <span>Tax {companySettings.tax_rate}%</span>
                  <span className="text-zinc-300">·</span>
                  <span className="font-mono text-zinc-600">
                    {companySettings.order_prefix}
                  </span>
                </Link>
              )}

              <Link
                href="/"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#dfe3dc] bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 hover:text-zinc-900 transition-colors"
              >
                <svg
                  viewBox="0 0 16 16"
                  fill="none"
                  className="h-3.5 w-3.5 text-zinc-500"
                  stroke="currentColor"
                  strokeWidth="1.4"
                >
                  <circle cx="8" cy="8" r="6" />
                  <path d="M2 8h12M8 2a8.5 8.5 0 010 12M8 2a8.5 8.5 0 000 12" />
                </svg>
                <span>Website</span>
              </Link>

              {actions}

              <div className="hidden sm:block h-5 w-px bg-[#dfe3dc]" />

              <div className="relative" ref={accountMenuRef}>
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((v) => !v)}
                  aria-expanded={accountMenuOpen}
                  className="flex items-center gap-2.5 rounded-lg border border-[#dfe3dc] bg-white px-2 py-1.5 hover:border-zinc-400 transition-colors cursor-pointer"
                >
                  <span className="h-7 w-7 rounded-md bg-[#13171a] text-amber-400 flex items-center justify-center font-mono text-[11px] font-bold">
                    {initials}
                  </span>
                  <div className="hidden md:block text-left leading-tight pr-0.5">
                    <p className="text-xs font-semibold text-[#14181b] max-w-[140px] truncate">
                      {user.name}
                    </p>
                    <p className="text-[11px] text-zinc-500">{user.role_label}</p>
                  </div>
                  <svg
                    viewBox="0 0 16 16"
                    fill="none"
                    className="h-3.5 w-3.5 text-zinc-500"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  >
                    <path
                      d="M4.5 6.5L8 10l3.5-3.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>

                {accountMenuOpen && (
                  <div className="absolute right-0 mt-2 w-60 rounded-xl border border-[#dfe3dc] bg-white shadow-lg py-1.5 z-40">
                    <div className="px-3.5 py-2.5 border-b border-[#eceee9]">
                      <p className="text-xs font-semibold text-[#14181b] truncate">
                        {user.name}
                      </p>
                      <p className="text-[11px] text-zinc-500 truncate">{user.email}</p>
                    </div>
                    <div className="py-1">
                      <Link
                        href="/settings/company"
                        onClick={() => setAccountMenuOpen(false)}
                        className="block px-3.5 py-1.5 text-xs text-zinc-700 hover:bg-[#f4f5f2]"
                      >
                        Company Settings
                      </Link>
                      {hasPermission('manage_users') && (
                        <Link
                          href="/settings/users"
                          onClick={() => setAccountMenuOpen(false)}
                          className="block px-3.5 py-1.5 text-xs text-zinc-700 hover:bg-[#f4f5f2]"
                        >
                          Users &amp; Roles
                        </Link>
                      )}
                      {hasPermission('view_audit_logs') && (
                        <Link
                          href="/settings/audit-logs"
                          onClick={() => setAccountMenuOpen(false)}
                          className="block px-3.5 py-1.5 text-xs text-zinc-700 hover:bg-[#f4f5f2]"
                        >
                          Audit Trail
                        </Link>
                      )}
                      <Link
                        href="/"
                        onClick={() => setAccountMenuOpen(false)}
                        className="block sm:hidden px-3.5 py-1.5 text-xs text-zinc-700 hover:bg-[#f4f5f2]"
                      >
                        Public Website
                      </Link>
                    </div>
                    <div className="border-t border-[#eceee9] pt-1">
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="w-full text-left px-3.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
