import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  CalendarDays,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  ShieldAlert,
  Sparkles,
  Terminal,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { GitHubSky } from '@/components/ui/git-hub-sky';
import { useAuth } from '../lib/auth';
import { Button } from './ui';

const NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/projects', label: 'Projects', icon: Terminal },
  { to: '/admin/events', label: 'Events', icon: CalendarDays },
  { to: '/admin/registrations', label: 'Registrations', icon: Users },
  { to: '/admin/members', label: 'Members', icon: UserRound },
  { to: '/admin/applications', label: 'Applications', icon: Sparkles },
  { to: '/admin/messages', label: 'Messages', icon: Mail },
];

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-0.5">
      {NAV.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'group relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-[12.5px] font-medium transition-colors',
              isActive
                ? 'bg-violet/12 text-white'
                : 'text-white/45 hover:bg-white/[0.045] hover:text-white/85'
            )
          }
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <motion.span
                  layoutId="admin-nav-indicator"
                  className="absolute top-1/2 left-0 h-5 w-[2px] -translate-y-1/2 rounded-full bg-violet-soft"
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                />
              )}
              <item.icon
                className={cn(
                  'size-4 shrink-0 transition-colors',
                  isActive ? 'text-violet-soft' : 'text-white/35 group-hover:text-white/65'
                )}
              />
              {item.label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const { user, signOut } = useAuth();
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="flex size-8 items-center justify-center rounded-lg border border-violet/30 bg-violet/12">
          <Terminal className="size-4 text-violet-soft" />
        </div>
        <div className="min-w-0">
          <p className="truncate font-display text-[13px] font-semibold tracking-tight text-white">
            Coders&apos; Club
          </p>
          <p className="font-mono-tech text-[9px] tracking-[0.2em] text-white/35 uppercase">
            Admin Console
          </p>
        </div>
      </div>

      <div className="mx-5 mb-4 h-px bg-white/8" />

      <div className="flex-1 overflow-y-auto px-3">
        <p className="mb-1.5 px-3 font-mono-tech text-[9px] tracking-[0.22em] text-white/25 uppercase">
          Manage
        </p>
        <NavItems onNavigate={onNavigate} />
      </div>

      <div className="mt-auto border-t border-white/8 p-3">
        <Link
          to="/"
          onClick={onNavigate}
          className="mb-2 flex items-center justify-between rounded-lg px-3 py-2 text-[11.5px] text-white/40 transition-colors hover:bg-white/[0.045] hover:text-white/80"
        >
          View public site
          <ExternalLink className="size-3" />
        </Link>
        <div className="rounded-lg border border-white/8 bg-white/[0.025] p-2.5">
          <p className="truncate text-[11.5px] font-medium text-white/80">{user?.email}</p>
          <p className="mt-0.5 flex items-center gap-1 font-mono-tech text-[9px] tracking-[0.14em] text-[#7ce8b4] uppercase">
            <span className="size-1.5 rounded-full bg-[#3ecf8e]" /> Administrator
          </p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-2 flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-[11px] text-white/40 transition-colors hover:bg-white/6 hover:text-[#ff9a9a]"
          >
            <LogOut className="size-3" /> Sign out
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminLayout() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <div className="min-h-screen bg-ink text-white">
      <GitHubSky variant="background" starCount={240} seed={84} />
      <div className="pointer-events-none fixed inset-0 z-0">
        <div className="absolute top-[-24%] left-[18%] h-[420px] w-[420px] rounded-full bg-violet/10 blur-[150px]" />
        <div className="bg-grid-lines absolute inset-0 opacity-30" />
      </div>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[236px] border-r border-white/8 bg-[#08060d]/85 backdrop-blur-xl lg:block">
        <SidebarBody />
      </aside>

      {/* Mobile sidebar */}
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
            />
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-y-0 left-0 z-50 w-[248px] border-r border-white/10 bg-[#08060d] lg:hidden"
            >
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close navigation"
                className="absolute top-4 right-3 rounded-lg p-1.5 text-white/40 hover:bg-white/8 hover:text-white"
              >
                <X className="size-4" />
              </button>
              <SidebarBody onNavigate={() => setOpen(false)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main */}
      <div className="relative z-10 lg:pl-[236px]">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-white/8 bg-ink/75 px-4 py-3 backdrop-blur-xl lg:hidden">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg border border-white/10 p-1.5 text-white/60 hover:bg-white/6 hover:text-white"
            >
              <Menu className="size-4" />
            </button>
            <span className="font-display text-[13px] font-semibold">Admin Console</span>
          </div>
          <Link to="/" className="text-[11px] text-white/40 hover:text-white/80">
            Public site <ArrowUpRight className="inline size-3" />
          </Link>
        </header>

        <main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

/** Rendered when a signed-in account is not on the administrator allowlist. */
export function ForbiddenPage() {
  const { user, signOut, recheck } = useAuth();
  return (
    <div className="flex min-h-screen items-center justify-center bg-ink px-4">
      <div className="w-full max-w-md rounded-2xl border border-[#ef4444]/25 bg-[#ef4444]/[0.04] p-6 text-center">
        <div className="mx-auto mb-4 flex size-11 items-center justify-center rounded-xl border border-[#ef4444]/30 bg-[#ef4444]/10">
          <ShieldAlert className="size-5 text-[#ff9a9a]" />
        </div>
        <h1 className="font-display text-[19px] font-semibold text-white">Access denied</h1>
        <p className="mt-2 text-[12.5px] leading-relaxed text-white/50">
          The account <span className="text-white/80">{user?.email}</span> is signed in but is not
          registered as a Coder Club administrator. The database refused the admin check — this page is
          not the security boundary.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Button variant="secondary" onClick={() => void recheck()}>
            Re-check access
          </Button>
          <Button variant="primary" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </div>
    </div>
  );
}
