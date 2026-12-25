import type { User } from 'firebase/auth';
import {
  CalendarClock,
  GraduationCap,
  LogIn,
  Moon,
  Settings2,
  Sun,
  UserCheck,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { ViewScope } from '../domain/types';

export type NavTab = 'grades' | 'attendance' | 'timetable' | 'setup';

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  activeScope: ViewScope;
  onSelectScope: (scope: ViewScope) => void;
  showScopeSwitcher: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  user: User | null;
  isLocalMode: boolean;
  onSignIn: () => void;
  children: ReactNode;
}

const TABS: { id: NavTab; label: string; icon: typeof GraduationCap }[] = [
  { id: 'grades', label: 'Noten', icon: GraduationCap },
  { id: 'attendance', label: 'Anwesenheit', icon: UserCheck },
  { id: 'timetable', label: 'Plan', icon: CalendarClock },
  { id: 'setup', label: 'Setup', icon: Settings2 },
];

const SCOPES: { id: ViewScope; label: string }[] = [
  { id: '1', label: '1. SJ' },
  { id: '2', label: '2. SJ' },
  { id: 'all', label: 'Σ' },
];

export function AppShell({
  activeTab,
  onSelectTab,
  activeScope,
  onSelectScope,
  showScopeSwitcher,
  isDark,
  onToggleTheme,
  user,
  isLocalMode,
  onSignIn,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex flex-col transition-colors duration-150">
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/90">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icons/icon-192.png?v=2"
              alt="Samwise Logo"
              className="w-9 h-9 rounded-xl object-cover shrink-0 shadow-xs ring-1 ring-slate-200/80 dark:ring-emerald-500/30"
            />
            <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
              Samwise
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {showScopeSwitcher && (
              <div
                className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800/90 p-0.5 border border-slate-200/80 dark:border-slate-700/80"
                role="tablist"
                aria-label="Schuljahr wählen"
              >
                {SCOPES.map((scope) => {
                  const selected = activeScope === scope.id;
                  return (
                    <button
                      key={scope.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => onSelectScope(scope.id)}
                      className={`px-2 sm:px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                        selected
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {scope.label}
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              title={isDark ? 'Zu hellem Design wechseln' : 'Zu dunklem Design wechseln'}
              aria-label={isDark ? 'Zu hellem Design wechseln' : 'Zu dunklem Design wechseln'}
              className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-amber-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 flex items-center justify-center transition active:scale-95 cursor-pointer shrink-0"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {!isLocalMode &&
              (user ? (
                <button
                  type="button"
                  onClick={() => onSelectTab('setup')}
                  title={user.email ?? 'Angemeldet'}
                  className="w-9 h-9 rounded-full bg-indigo-50 dark:bg-indigo-500/20 border border-indigo-200 dark:border-indigo-400/40 text-indigo-700 dark:text-indigo-200 font-semibold text-xs flex items-center justify-center overflow-hidden cursor-pointer"
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName ?? 'Konto'}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    (user.displayName?.[0] ?? user.email?.[0] ?? 'K').toUpperCase()
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-indigo-500 active:scale-[0.98] transition cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Anmelden</span>
                </button>
              ))}
          </div>
        </div>
      </header>

      <main
        className={`flex-1 w-full mx-auto pt-4 pb-28 ${
          activeTab === 'timetable' ? 'max-w-4xl px-2 sm:px-4' : 'max-w-3xl px-4'
        }`}
      >
        {children}
      </main>

      <nav
        aria-label="Hauptnavigation"
        className="fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800/90 safe-bottom"
      >
        <div className="max-w-3xl mx-auto grid grid-cols-4 px-2 pt-1.5 pb-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition cursor-pointer ${
                  active
                    ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.25 : 1.8} />
                <span className="text-[11px] leading-tight">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
