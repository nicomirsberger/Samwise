import { useEffect, useRef, useState } from 'react';
import { parseUntisQrUri } from '../domain/attendance';
import {
  cameraErrorMessage,
  FOREIGN_CODE_MESSAGE,
  QR_LOAD_MESSAGE,
  QrReaderLoadError,
  readQrFromFrame,
} from '../services/qrReader';
import { Button, Highlight, Sheet, cx } from '../ui';

const SCAN_PAUSE_MS = 200;
const FOREIGN_MESSAGE_MS = 3000;

interface QrCameraScannerProps {
  /** Called once, with the text of a WebUntis code. The camera is already off then. */
  onText: (text: string) => void;
  onClose: () => void;
}

type Status = 'starting' | 'scanning' | 'paused' | 'failed';

/** Camera view that reads a WebUntis QR code. The picture and the text stay in the browser. */
export function QrCameraScanner({ onText, onClose }: QrCameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  // Raised to start the camera again after it was stopped.
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<Status>('starting');
  const [error, setError] = useState<string | null>(null);
  const [foreign, setForeign] = useState(false);
  const textHandler = useRef(onText);
  textHandler.current = onText;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    // Also guards against a permission that arrives after closing, and a second StrictMode mount.
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let foreignTimer: ReturnType<typeof setTimeout> | undefined;

    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(foreignTimer);
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
      video.srcObject = null;
    };
    const fail = (message: string) => {
      stop();
      setError(message);
      setStatus('failed');
    };
    const pause = () => {
      stop();
      setStatus('paused');
    };
    const pauseWhenHidden = () => {
      if (document.hidden && !stopped) pause();
    };

    const scan = async () => {
      if (!document.hidden) {
        let text: string | null;
        try {
          text = await readQrFromFrame(video);
        } catch (err) {
          if (!stopped) {
            fail(err instanceof QrReaderLoadError ? QR_LOAD_MESSAGE : cameraErrorMessage(err));
          }
          return;
        }
        if (stopped) return;
        if (text !== null) {
          if (parseUntisQrUri(text)) {
            stop();
            textHandler.current(text);
            return;
          }
          setForeign(true);
          // Every further foreign code keeps the message a little longer.
          clearTimeout(foreignTimer);
          foreignTimer = setTimeout(() => setForeign(false), FOREIGN_MESSAGE_MS);
        }
      }
      // Scheduled only now, so that two pictures are never decoded at the same time.
      timer = setTimeout(() => void scan(), SCAN_PAUSE_MS);
    };

    const start = async () => {
      // Browsers offer no camera at all on an insecure connection.
      if (!navigator.mediaDevices?.getUserMedia) {
        fail(cameraErrorMessage({ name: 'InsecureContext' }));
        return;
      }
      try {
        const granted = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
          audio: false,
        });
        if (stopped) {
          granted.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = granted;
        // The system can take the camera away for good ("ended") or, for example during a call,
        // for a while ("mute"); a restart is better than a frozen or black picture.
        const pauseWhenTaken = () => {
          if (!stopped) pause();
        };
        granted.getVideoTracks().forEach((track) => {
          track.addEventListener('ended', pauseWhenTaken);
          track.addEventListener('mute', pauseWhenTaken);
        });
        video.srcObject = granted;
        await video.play();
      } catch (err) {
        if (!stopped) fail(cameraErrorMessage(err));
        return;
      }
      if (stopped) return;
      setStatus('scanning');
      void scan();
    };

    setError(null);
    setForeign(false);
    setStatus('starting');
    document.addEventListener('visibilitychange', pauseWhenHidden);
    if (document.hidden) pause();
    else void start();

    return () => {
      document.removeEventListener('visibilitychange', pauseWhenHidden);
      stop();
    };
  }, [attempt]);

  const showVideo = status === 'starting' || status === 'scanning';

  return (
    <Sheet open onTop title="QR-Code scannen" onClose={onClose}>
      {/* Stays in the page when hidden, because the camera effect needs the element. */}
      <video
        ref={videoRef}
        playsInline
        muted
        aria-label="Kamerabild"
        className={cx('aspect-square max-h-[60dvh] w-full bg-black object-cover', !showVideo && 'hidden')}
      />

      {showVideo && (
        <p role="status">
          {status === 'starting'
            ? 'Kamera wird gestartet…'
            : 'Halte den QR-Code aus WebUntis vor die Kamera.'}
        </p>
      )}

      {status === 'paused' && (
        <>
          <p role="status">Die Kamera wurde angehalten.</p>
          <Button variant="primary" onClick={() => setAttempt((n) => n + 1)}>
            Kamera wieder starten
          </Button>
        </>
      )}

      {(error !== null || (foreign && showVideo)) && (
        <p role="alert">
          <Highlight>{error ?? FOREIGN_CODE_MESSAGE}</Highlight>
        </p>
      )}
    </Sheet>
  );
}
