import { getStandaloneUrl } from '../services/firebase';
import { Button, Highlight, buttonClass } from '../ui';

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
    <div className="shrink-0 space-y-2.5 border-b border-druck px-seite pt-1.5 pb-4 text-klein">
      {!isSignedIn && !authError && (
        <div className="space-y-2.5">
          <p className="max-w-[70ch]">
            <strong className="font-semibold">Vorschau-Modus:</strong> Deine Fächer kannst du im
            Setup anlegen oder aus WebUntis übernehmen. Beim ersten Speichern meldest du dich mit
            Google an, damit deine Daten sicher erhalten bleiben.
          </p>
          <Button onClick={onSignIn} className="shrink-0">
            Mit Google anmelden
          </Button>
        </div>
      )}

      {authError && (
        <div role="alert" className="space-y-2.5">
          <p>
            <Highlight>{authError}</Highlight>
          </p>
          {showOpenInBrowser && (
            <a
              href={standaloneUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClass('secondary')}
            >
              Im Browser öffnen zum Anmelden
            </a>
          )}
        </div>
      )}

      {!authError && !isSignedIn && isEmbeddedFrame && (
        <div className="flex flex-wrap items-center gap-x-2">
          <p>Für Google-Anmeldung am besten direkt im Browser öffnen.</p>
          <a
            href={standaloneUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClass('text')}
          >
            Im Browser öffnen
          </a>
        </div>
      )}
    </div>
  );
}
