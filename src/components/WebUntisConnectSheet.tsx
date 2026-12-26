import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  isValidWebUntisSecret,
  isValidWebUntisServer,
  normalizeWebUntisSecret,
  normalizeWebUntisServer,
  parseUntisQrUri,
} from '../domain/attendance';
import type { WebUntisCredentials } from '../domain/webuntisTypes';
import {
  FOREIGN_CODE_MESSAGE,
  QR_LOAD_MESSAGE,
  QrReaderLoadError,
  readQrFromFile,
} from '../services/qrReader';
import { Button, Field, Highlight, Sheet } from '../ui';
import { QrCameraScanner } from './QrCameraScanner';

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
  const [mode, setMode] = useState<'choose' | 'manual' | 'link'>('choose');
  const [server, setServer] = useState(DEFAULT_SERVER);
  const [school, setSchool] = useState(DEFAULT_SCHOOL);
  const [username, setUsername] = useState('');
  const [secret, setSecret] = useState('');
  const [qrUri, setQrUri] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  // Only the result of the latest read counts.
  const readId = useRef(0);

  useEffect(() => {
    readId.current += 1;
    setReading(false);
    if (!open) {
      // Otherwise the camera would start by itself when the sheet is opened again.
      setScanning(false);
      // Not below: a successful connection changes initialCredentials and would erase its own message.
      setSuccessMsg(null);
      return;
    }
    setImageError(null);
    setNotice(null);
    setError(null);
    setQrUri('');
    setMode(initialCredentials ? 'manual' : 'choose');
    setServer(initialCredentials?.server ?? DEFAULT_SERVER);
    setSchool(initialCredentials?.school ?? DEFAULT_SCHOOL);
    setUsername(initialCredentials?.username ?? '');
    setSecret(initialCredentials?.secret ?? '');
  }, [open, initialCredentials]);

  if (!open) return null;

  /** Drops a pending image read and the messages that belong to the previous input. */
  const resetRead = () => {
    readId.current += 1;
    setReading(false);
    setImageError(null);
    setError(null);
    setNotice(null);
  };

  const switchMode = (next: 'manual' | 'link') => {
    resetRead();
    setMode(next);
  };

  const openScanner = () => {
    resetRead();
    setSuccessMsg(null);
    setScanning(true);
  };

  /** Fills the form from the text of a QR code, whether it came from an image or the camera. */
  const applyQrText = (text: string) => {
    const creds = parseUntisQrUri(text);
    if (!creds) {
      setImageError(FOREIGN_CODE_MESSAGE);
      return;
    }
    setServer(creds.server);
    setSchool(creds.school);
    setUsername(creds.username);
    setSecret(creds.secret);
    setMode('manual');
    setNotice('Code gelesen. Prüfe die Angaben und tippe unten auf „WebUntis verbinden“.');
  };

  const handleScanned = (text: string) => {
    resetRead();
    setScanning(false);
    applyQrText(text);
  };

  const handleImage = async (file: File) => {
    resetRead();
    const id = readId.current;
    setReading(true);
    setSuccessMsg(null);

    let text: string | null;
    try {
      text = await readQrFromFile(file);
    } catch (err) {
      if (id !== readId.current) return;
      setReading(false);
      setImageError(
        err instanceof QrReaderLoadError ? QR_LOAD_MESSAGE : 'Das Bild konnte nicht geöffnet werden.'
      );
      return;
    }
    if (id !== readId.current) return;
    setReading(false);

    if (text === null) {
      setImageError('Im Bild ist kein QR-Code zu erkennen.');
      return;
    }
    applyQrText(text);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setNotice(null);
    setImageError(null);
    if (mode === 'choose') return;

    let creds: WebUntisCredentials;
    if (mode === 'link') {
      const parsed = parseUntisQrUri(qrUri);
      if (!parsed) {
        setError(
          'Ungültiger QR-Code-Link. Erwartet wird eine untis://setschool?...-Adresse mit gültiger *.webuntis.com-Domain und richtigem Schlüssel.'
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
      if (!isValidWebUntisSecret(cleanSecret)) {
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
    <>
      <Sheet
        open
        title="WebUntis verbinden"
        intro="Stundenplan und Fehlzeiten kommen dann automatisch."
        onClose={onClose}
      >
        {!isLocalMode && !isSignedIn && (
          <div className="space-y-2.5">
            <p>
              Bitte melde dich zuerst mit deinem Google-Konto an, damit dein Stundenplan und deine
              Anwesenheitsstatistik gespeichert werden können.
            </p>
            <Button onClick={onSignIn}>Mit Google anmelden</Button>
          </div>
        )}

        <div>
          <h3 className="font-semibold">So findest du Code und Schlüssel</h3>
          <p className="text-pretty">
            Öffne WebUntis im Browser. Tippe unten links auf <strong>Profil</strong>, dann auf{' '}
            <strong>Freigaben</strong>, <strong>Zugriff über Untis Mobile</strong> und{' '}
            <strong>Anzeigen</strong>.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <Button
            variant={mode === 'choose' ? 'primary' : 'secondary'}
            className="px-1 text-klein"
            onClick={openScanner}
            disabled={syncing}
          >
            QR-Code scannen
          </Button>
          <Button
            className="px-1 text-klein"
            onClick={() => fileInput.current?.click()}
            disabled={syncing}
          >
            {reading ? 'Bild wird gelesen…' : 'Screenshot wählen'}
          </Button>
          <Button
            className="px-1 text-klein"
            pressed={mode === 'manual'}
            onClick={() => switchMode('manual')}
          >
            Von Hand eingeben
          </Button>
          <Button className="px-1 text-klein" pressed={mode === 'link'} onClick={() => switchMode('link')}>
            Link einfügen
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              // Reset, so that choosing the same file again fires another change event.
              e.target.value = '';
              if (file) void handleImage(file);
            }}
          />
        </div>
        {imageError && <ErrorText message={imageError} />}
        {notice && (
          <p role="status" className="font-semibold">
            {notice}
          </p>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {mode === 'choose' ? null : mode === 'manual' ? (
            <>
              <Field label="Server">
                <input
                  type="text"
                  required
                  autoCapitalize="none"
                  spellCheck={false}
                  value={server}
                  onChange={(e) => setServer(e.target.value)}
                  placeholder="schule.webuntis.com"
                />
              </Field>
              <Field label="Schule (wie in WebUntis)">
                <input
                  type="text"
                  required
                  autoCapitalize="none"
                  spellCheck={false}
                  value={school}
                  onChange={(e) => setSchool(e.target.value)}
                  placeholder="schulname"
                />
              </Field>
              <Field label="Benutzer">
                <input
                  type="text"
                  required
                  autoCapitalize="none"
                  spellCheck={false}
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Benutzername aus Freigaben"
                />
              </Field>
              <Field label="Schlüssel (App-Secret)">
                <input
                  type="password"
                  required
                  autoComplete="off"
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                  placeholder="z. B. 16-stelliger Schlüssel"
                />
              </Field>
            </>
          ) : (
            <Field label="Link aus dem QR-Code" hint="Er beginnt mit untis://setschool?">
              <textarea
                rows={4}
                required
                autoCapitalize="none"
                spellCheck={false}
                value={qrUri}
                onChange={(e) => setQrUri(e.target.value)}
                placeholder="untis://setschool?url=schule.webuntis.com&school=schulname&user=...&key=..."
                className="break-all"
              />
            </Field>
          )}

          <p className="text-klein text-pretty">
            Dein Schlüssel wird nur auf diesem Gerät gespeichert. Bei jedem Aktualisieren geht er
            verschlüsselt an deinen Samwise-Server, der ihn nicht speichert.
          </p>

          {error && <ErrorText message={error} />}
          {successMsg && (
            <p role="status" className="font-semibold">
              {successMsg}
            </p>
          )}

          {mode !== 'choose' && (
            <Button
              variant="primary"
              type="submit"
              className="w-full"
              disabled={syncing || reading || (!isLocalMode && !isSignedIn)}
            >
              {syncing ? 'WebUntis wird geladen…' : 'WebUntis verbinden'}
            </Button>
          )}
        </form>
      </Sheet>
      {scanning && <QrCameraScanner onText={handleScanned} onClose={() => setScanning(false)} />}
    </>
  );
}

function ErrorText({ message }: { message: string }) {
  return (
    <p role="alert">
      <Highlight>{message}</Highlight>
    </p>
  );
}
