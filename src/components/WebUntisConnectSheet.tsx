import { AlertCircle, CheckCircle2, KeyRound, Link2, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  isValidWebUntisServer,
  normalizeWebUntisSecret,
  normalizeWebUntisServer,
  parseUntisQrUri,
} from '../domain/attendance';
import type { WebUntisCredentials } from '../domain/webuntisTypes';

interface WebUntisConnectSheetProps {
  open: boolean;
  isSignedIn: boolean;
  isLocalMode: boolean;
  initialCredentials: WebUntisCredentials | null;
  syncing: boolean;
  onClose: () => void;
  onSignIn: () => void;
  onConnect: (
    creds: WebUntisCredentials
  ) => Promise<{ ok: boolean; error?: string; summary?: string }>;
}

const DEFAULT_SERVER = '';
const DEFAULT_SCHOOL = '';

export function WebUntisConnectSheet({
  open,
  isSignedIn,
  isLocalMode,
  initialCredentials,
  syncing,
  onClose,
  onSignIn,
  onConnect,
}: WebUntisConnectSheetProps) {
  const [mode, setMode] = useState<'manual' | 'qr'>('manual');
  const [server, setServer] = useState(DEFAULT_SERVER);
  const [school, setSchool] = useState(DEFAULT_SCHOOL);
  const [username, setUsername] = useState('');
  const [secret, setSecret] = useState('');
  const [qrUri, setQrUri] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSuccessMsg(null);
    setQrUri('');
    setMode('manual');
    setServer(initialCredentials?.server ?? DEFAULT_SERVER);
    setSchool(initialCredentials?.school ?? DEFAULT_SCHOOL);
    setUsername(initialCredentials?.username ?? '');
    setSecret(initialCredentials?.secret ?? '');
  }, [open, initialCredentials]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    let creds: WebUntisCredentials;
    if (mode === 'qr') {
      const parsed = parseUntisQrUri(qrUri);
      if (!parsed) {
        setError(
          'Ungültiger QR-Code-Link. Erwartet wird eine untis://setschool?...-Adresse mit gültiger *.webuntis.com-Domain.'
        );
        return;
      }
      creds = parsed;
    } else {
      const cleanServer = normalizeWebUntisServer(server);
      const cleanSchool = school.trim();
      const cleanUser = username.trim();
      const cleanSecret = normalizeWebUntisSecret(secret);

      if (!isValidWebUntisServer(cleanServer)) {
        setError(
          'Bitte gib einen gültigen WebUntis-Server an (z. B. schule.webuntis.com).'
        );
        return;
      }
      if (!cleanSchool) {
        setError('Bitte gib den Schulnamen aus WebUntis ein.');
        return;
      }
      if (!cleanUser) {
        setError('Bitte gib deinen WebUntis-Benutzernamen ein.');
        return;
      }
      if (cleanSecret.length < 8 || !/^[A-Z2-7=]+$/.test(cleanSecret)) {
        setError(
          'Ungültiger Schlüssel. Kopiere den App-Schlüssel aus WebUntis (Profil → Freigaben → Zugriff über Untis Mobile).'
        );
        return;
      }
      creds = {
        server: cleanServer,
        school: cleanSchool,
        username: cleanUser,
        secret: cleanSecret,
      };
    }

    const res = await onConnect(creds);
    if (res.ok) {
      setSuccessMsg(res.summary ?? 'WebUntis erfolgreich verbunden!');
      setTimeout(() => {
        onClose();
      }, 900);
    } else {
      setError(res.error ?? 'Verbindung zu WebUntis fehlgeschlagen.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="webuntis-sheet-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 max-h-[92dvh] overflow-y-auto animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-100 dark:border-slate-800 px-5 py-4 flex items-center justify-between">
          <div>
            <h2 id="webuntis-sheet-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
              WebUntis verbinden
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Automatischer Abgleich von Stundenplan &amp; Fehlzeiten
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="w-9 h-9 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!isLocalMode && !isSignedIn && (
            <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 p-3.5 text-xs text-indigo-950 dark:text-indigo-100 space-y-2.5">
              <p>
                Bitte melde dich zuerst mit deinem Google-Konto an, damit dein Stundenplan
                und deine Anwesenheitsstatistik gespeichert werden können.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="rounded-xl bg-indigo-600 text-white px-3.5 py-2 text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
              >
                Mit Google anmelden
              </button>
            </div>
          )}

          {/* Where to find the key */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 px-3.5 py-3 text-xs text-slate-700 dark:text-slate-300 space-y-1">
            <p className="font-semibold text-slate-900 dark:text-slate-100">So findest du Benutzer &amp; Schlüssel:</p>
            <p className="leading-relaxed">
              WebUntis im Browser öffnen → <strong>Profil</strong> (unten links) →{' '}
              <strong>Freigaben</strong> → <strong>Zugriff über Untis Mobile</strong> →{' '}
              <strong>Anzeigen</strong>.
            </p>
          </div>

          {/* Mode switch */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('manual');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                mode === 'manual'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              Benutzer &amp; Schlüssel
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('qr');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                mode === 'qr'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              QR-Code-Link
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
            {mode === 'manual' ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Server</span>
                    <input
                      type="text"
                      required
                      value={server}
                      onChange={(e) => setServer(e.target.value)}
                      placeholder="schule.webuntis.com"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Schule (wie in WebUntis)
                    </span>
                    <input
                      type="text"
                      required
                      value={school}
                      onChange={(e) => setSchool(e.target.value)}
                      placeholder="schulname"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Benutzer</span>
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Benutzername aus Freigaben"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Schlüssel (App-Secret)
                  </span>
                  <input
                    type="password"
                    required
                    autoComplete="off"
                    value={secret}
                    onChange={(e) => setSecret(e.target.value)}
                    placeholder="z. B. 16-stelliger Schlüssel"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm font-mono tracking-wider focus:border-indigo-500 focus:outline-none"
                  />
                </label>
              </>
            ) : (
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  QR-Code-URI (untis://setschool?...)
                </span>
                <textarea
                  rows={3}
                  required
                  value={qrUri}
                  onChange={(e) => setQrUri(e.target.value)}
                  placeholder="untis://setschool?url=schule.webuntis.com&school=schulname&user=...&key=..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-mono focus:border-indigo-500 focus:outline-none"
                />
              </label>
            )}

            <p className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Kein Passwort nötig. Dein Schlüssel bleibt ausschließlich lokal auf diesem
                Gerät gespeichert und wird nie in der Cloud abgelegt.
              </span>
            </p>

            {error && (
              <div
                role="alert"
                className="rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 px-3.5 py-3 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">{error}</p>
              </div>
            )}

            {successMsg && (
              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-3.5 py-3 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">{successMsg}</p>
              </div>
            )}

            <div className="pt-1 safe-bottom">
              <button
                type="submit"
                disabled={syncing || (!isLocalMode && !isSignedIn)}
                className="w-full rounded-2xl bg-indigo-600 text-white py-3 px-4 text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 active:scale-[0.99] transition cursor-pointer"
              >
                {syncing ? 'Verbindet & lädt WebUntis…' : 'Verbinden & synchronisieren'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
