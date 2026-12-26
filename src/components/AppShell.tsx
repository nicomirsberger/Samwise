import type { User } from 'firebase/auth';
import { Moon, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, IconButton, cx } from '../ui';

export type NavTab = 'grades' | 'attendance' | 'timetable' | 'setup';

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  user: User | null;
  isLocalMode: boolean;
  onSignIn: () => void;
  children: ReactNode;
}

const TABS: { id: NavTab; label: string }[] = [
  { id: 'grades', label: 'Noten' },
  { id: 'attendance', label: 'Anwesenheit' },
  { id: 'timetable', label: 'Plan' },
  { id: 'setup', label: 'Setup' },
];

function AccountImage({ user }: { user: User }) {
  return (
    <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-[4px] border-[1.5px] border-tinte text-klein font-semibold text-tinte">
      {user.photoURL ? (
        <img
          src={user.photoURL}
          alt=""
          className="size-full object-cover"
          referrerPolicy="no-referrer"
        />
      ) : (
        (user.displayName?.[0] ?? user.email?.[0] ?? 'K').toUpperCase()
      )}
    </span>
  );
}

export function AppShell({
  activeTab,
  onSelectTab,
  isDark,
  onToggleTheme,
  user,
  isLocalMode,
  onSignIn,
  children,
}: AppShellProps) {
  const themeLabel = isDark ? 'Zu hellem Design wechseln' : 'Zu dunklem Design wechseln';
  const accountLabel = `Konto: ${user?.displayName ?? user?.email ?? 'angemeldet'}`;

  return (
    <div className="min-h-dvh">
      <header className="border-b border-kaestchen pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-[720px] items-center justify-between gap-2 pr-1.5 pl-seite">
          <p className="text-zeile font-bold">Samwise</p>
          <div className="flex min-h-12 items-center gap-1">
            <IconButton onClick={onToggleTheme} aria-label={themeLabel} title={themeLabel}>
              {isDark ? <Sun className="size-5" /> : <Moon className="size-5" />}
            </IconButton>
            {!isLocalMode &&
              (user ? (
                <IconButton
                  onClick={() => onSelectTab('setup')}
                  aria-label={accountLabel}
                  title={user.email ?? 'Angemeldet'}
                >
                  <AccountImage user={user} />
                </IconButton>
              ) : (
                <Button variant="text" onClick={onSignIn} className="px-2.5">
                  Anmelden
                </Button>
              ))}
          </div>
        </div>
      </header>

      {/* One column at every width: this is an app for the phone that also runs on a PC. */}
      <main className="mx-auto max-w-[720px] pb-[calc(84px+env(safe-area-inset-bottom))]">
        {children}
      </main>

      <nav
        aria-label="Hauptnavigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-druck bg-blatt pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto flex max-w-[720px] px-1">
          {TABS.map(({ id, label }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(id)}
                className={cx(
                  'relative flex min-h-14 flex-auto items-center justify-center px-1.5 text-center text-text transition-colors duration-[120ms] active:bg-taste focus-visible:-outline-offset-3 pointer-fine:hover:bg-taste',
                  active
                    ? 'font-bold text-tinte before:absolute before:inset-x-1.5 before:-top-px before:h-1 before:bg-tinte'
                    : 'font-medium'
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
