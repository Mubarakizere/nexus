'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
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
    title: 'Core Workspace',
    items: [{ label: 'Dashboard', href: '/dashboard', badge: 'Live' }],
  },
  {
    title: 'Operations Roadmap',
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

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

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
    await logout();
    router.replace('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#13171a] text-zinc-200">
      <div className="border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 shrink-0 rounded-lg bg-amber-500 text-[#13171a] flex items-center justify-center font-mono text-sm font-bold">
            NX
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-white">
              {companySettings?.company_name ?? 'NEXUS Frame Management'}
            </p>
            <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              Rental &amp; Yard ERP
            </p>
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.permission || hasPermission(item.permission),
          );

          if (visibleItems.length === 0) {
            return null;
          }

          return (
            <div key={group.title}>
              <p className="px-3 mb-1.5 text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                {group.title}
              </p>
              <ul className="space-y-1">
                {visibleItems.map((item) => {
                  if (!item.href) {
                    return (
                      <li key={item.label}>
                        <div className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-zinc-500 cursor-not-allowed">
                          <span>{item.label}</span>
                          {item.badge && (
                            <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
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
                        className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                          active
                            ? 'bg-amber-500 text-[#13171a]'
                            : 'text-zinc-300 hover:bg-white/8 hover:text-white'
                        }`}
                      >
                        <span>{item.label}</span>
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

      <div className="border-t border-white/10 p-4 space-y-3">
        <div className="rounded-lg bg-white/5 p-3">
          <p className="truncate text-sm font-medium text-white">{user.name}</p>
          <p className="truncate text-xs text-zinc-400">{user.email}</p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-300">
              {user.role_label}
            </span>
            <span className="text-[11px] font-mono text-zinc-400">
              {companySettings?.currency ?? 'USD'}
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          <Link
            href="/"
            className="flex-1 text-center rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-white/10 transition-colors"
          >
            Website
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex-1 rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f4f5f2]">
      <aside className="hidden lg:block w-68 shrink-0 border-r border-[#dfe3dc]">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full">{sidebarContent}</div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 border-b border-[#dfe3dc] bg-white/95 backdrop-blur">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden rounded-lg border border-[#dfe3dc] px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
              >
                Menu
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-lg sm:text-xl font-semibold tracking-tight text-[#14181b]">
                  {title}
                </h1>
                {subtitle && (
                  <p className="truncate text-xs sm:text-sm text-zinc-500">{subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3">
              {companySettings && (
                <div className="hidden md:flex items-center gap-2 rounded-lg border border-[#dfe3dc] bg-[#f8f9f7] px-3 py-1.5 text-xs text-zinc-600">
                  <span className="font-mono font-semibold text-zinc-900">
                    {companySettings.currency}
                  </span>
                  <span className="text-zinc-300">|</span>
                  <span>Tax {companySettings.tax_rate}%</span>
                  <span className="text-zinc-300">|</span>
                  <span className="font-mono">{companySettings.order_prefix}</span>
                </div>
              )}
              {actions}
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
