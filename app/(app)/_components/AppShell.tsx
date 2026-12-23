'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { Sidebar } from './Sidebar';
import { ThemeToggle } from './ThemeToggle';
import { FeedbackButton } from './FeedbackButton';
import { PublicFooter } from '@/components/legal/PublicFooter';
import { cn } from '@/lib/utils';
import { getPageTitle } from '@/lib/utils/page-title';

interface SidebarUser {
  name?: string | null;
  email?: string | null;
  image?: string | null;
  role?: string | null;
  moduleWork?: boolean;
  moduleFinance?: boolean;
  employmentType?: string | null;
}

export function AppShell({
  user,
  pendingCount,
  children,
}: {
  user: SidebarUser;
  pendingCount?: number;
  children: ReactNode;
}): React.JSX.Element {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const pageTitle = getPageTitle(pathname);
  const isAdmin = user.role === 'ADMIN';
  const hasPending = isAdmin && (pendingCount ?? 0) > 0;

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <Sidebar user={user} mobileOpen={mobileOpen} onMobileClose={() => setMobileOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Floating top bar */}
        <div className="shrink-0 px-3 pt-3 pb-1">
          <header
            className={cn(
              'flex h-14 items-center justify-between px-4',
              'rounded-2xl border border-border/60 bg-background/90 backdrop-blur-sm',
              'shadow-[0_4px_20px_rgba(0,0,0,0.08),0_1px_4px_rgba(0,0,0,0.05)]',
              'dark:shadow-[0_4px_20px_rgba(0,0,0,0.4),0_1px_4px_rgba(0,0,0,0.25)]',
            )}
          >
            {/* Left: hamburger (mobile) + page title */}
            <div className="flex min-w-0 items-center gap-1 md:gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground md:hidden"
                aria-label="Open navigation"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 12h18M3 6h18M3 18h18" />
                </svg>
              </button>
              <h1 className="truncate text-base font-semibold text-foreground">
                {pageTitle}
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <FeedbackButton />
              {isAdmin && (
                <Link
                  href="/admin/users"
                  aria-label={hasPending ? `${pendingCount} pending approval${(pendingCount ?? 0) > 1 ? 's' : ''}` : 'Notifications'}
                  className="inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground md:size-auto md:p-1.5"
                >
                  <span className="relative inline-flex">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                    </svg>
                    {hasPending && (
                      <span className="absolute -right-1.5 -top-1.5 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold leading-none text-white dark:bg-destructive/60">
                        {(pendingCount ?? 0) > 9 ? '9+' : pendingCount}
                      </span>
                    )}
                  </span>
                </Link>
              )}
              {/* No room for the 3-way toggle at phone width — the mobile drawer carries it instead */}
              <div className="hidden md:block">
                <ThemeToggle />
              </div>
            </div>
          </header>
        </div>

        <main id="main-content" tabIndex={-1} className="flex-1 overflow-y-auto p-4 outline-none sm:p-6">
          {children}
          <PublicFooter className="mt-8" />
        </main>
      </div>
    </div>
  );
}
