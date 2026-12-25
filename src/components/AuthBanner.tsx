import { AlertCircle, ExternalLink, LogIn } from 'lucide-react';
import { getStandaloneUrl } from '../services/firebase';

interface AuthBannerProps {
  isSignedIn: boolean;
  isLocalMode: boolean;
  authError: string | null;
  needsBrowserLink: boolean;
  isEmbeddedFrame: boolean;
  onSignIn: () => void;
}

export function AuthBanner({
  isSignedIn,
  isLocalMode,
  authError,
  needsBrowserLink,
  isEmbeddedFrame,
  onSignIn,
}: AuthBannerProps) {
  if ((isLocalMode || isSignedIn) && !authError) return null;

  const standaloneUrl = getStandaloneUrl();
  const showOpenInBrowser = needsBrowserLink || isEmbeddedFrame;

  return (
    <div className="mb-4 space-y-2">
      {!isSignedIn && !authError && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-indigo-50/80 dark:bg-indigo-500/15 border border-indigo-200/80 dark:border-indigo-500/30 px-4 py-3 text-xs text-indigo-950 dark:text-indigo-100">
          <p className="leading-relaxed">
            <strong className="font-semibold">Vorschau-Modus:</strong> Deine Fächer kannst du im
            Setup anlegen oder aus WebUntis übernehmen. Beim ersten Speichern meldest du dich mit
            Google an, damit deine Daten sicher erhalten bleiben.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-3 py-2 text-xs font-semibold hover:bg-indigo-700 active:scale-[0.98] transition cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            Mit Google anmelden
          </button>
        </div>
      )}

      {authError && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 px-4 py-3 text-xs text-rose-900 dark:text-rose-200 space-y-2"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{authError}</p>
          </div>
          {showOpenInBrowser && (
            <a
              href={standaloneUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 text-white px-3 py-2 text-xs font-semibold hover:bg-rose-700 transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Im Browser öffnen zum Anmelden
            </a>
          )}
        </div>
      )}

      {!authError && !isSignedIn && isEmbeddedFrame && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
          <span>Für Google-Anmeldung am besten direkt im Browser öffnen.</span>
          <a
            href={standaloneUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 inline-flex items-center gap-1 font-semibold underline underline-offset-2"
          >
            Im Browser öffnen
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}
    </div>
  );
}
