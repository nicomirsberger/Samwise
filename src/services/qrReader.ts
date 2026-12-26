/**
 * Reads a QR code from an image, only in the browser. The text may hold a secret key:
 * never log it, never upload it, never store it here.
 */

export interface RgbaImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

type JsQr = typeof import('jsqr').default;

const FIRST_MAX_EDGE = 1600;
const SECOND_MAX_EDGE = 4000;
const FRAME_MAX_EDGE = 800;

export const QR_LOAD_MESSAGE =
  'Der QR-Leser konnte nicht geladen werden. Prüfe die Verbindung und lade die Seite neu.';
export const FOREIGN_CODE_MESSAGE =
  'Das ist kein WebUntis-Code. Du findest ihn unter Profil → Freigaben → Zugriff über Untis Mobile.';

/** jsqr itself could not be loaded (offline, or an old tab after an update). */
export class QrReaderLoadError extends Error {
  name = 'QrReaderLoadError';
}

const CAMERA_MESSAGES: Record<string, string> = {
  NotAllowedError:
    'Samwise darf die Kamera nicht nutzen. Erlaube sie in den Browser-Einstellungen oder wähle einen Screenshot.',
  NotFoundError: 'Keine Kamera gefunden. Wähle stattdessen einen Screenshot.',
  InsecureContext: 'Die Kamera geht nur über eine sichere Verbindung (https).',
};

export function cameraErrorMessage(err: unknown): string {
  const name = String((err as { name?: unknown } | null | undefined)?.name);
  return Object.hasOwn(CAMERA_MESSAGES, name)
    ? CAMERA_MESSAGES[name]
    : 'Die Kamera konnte nicht gestartet werden.';
}

async function loadJsQr(): Promise<JsQr> {
  let exported: unknown;
  try {
    exported = (await import('jsqr')).default;
  } catch {
    throw new QrReaderLoadError();
  }
  // jsqr is CommonJS: depending on the bundler the function is wrapped in `default` once or twice.
  return typeof exported === 'function' ? (exported as JsQr) : (exported as { default: JsQr }).default;
}

export async function decodeQr(image: RgbaImage): Promise<string | null> {
  const jsQR = await loadJsQr();
  const code = jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' });
  // jsqr also reports codes it found but could not read any text from.
  return code?.data || null;
}

function fitWithin(width: number, height: number, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function rasterize(source: CanvasImageSource, width: number, height: number): RgbaImage {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas is not available');
  // Transparent areas would otherwise read as black.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);
  const image = context.getImageData(0, 0, width, height);
  // Frees the canvas memory now; iOS Safari limits the total of all canvases.
  canvas.width = 0;
  canvas.height = 0;
  return image;
}

/** Reads the current camera picture; null if there is no picture yet or no code in it. */
export async function readQrFromFrame(video: HTMLVideoElement): Promise<string | null> {
  const { videoWidth, videoHeight } = video;
  if (!videoWidth || !videoHeight) return null;
  const size = fitWithin(videoWidth, videoHeight, FRAME_MAX_EDGE);
  return decodeQr(rasterize(video, size.width, size.height));
}

/**
 * Resolves to null if there is no code; rejects if the file cannot be opened as an image, and with
 * QrReaderLoadError if the reader cannot be loaded.
 */
export async function readQrFromFile(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  try {
    const first = fitWithin(bitmap.width, bitmap.height, FIRST_MAX_EDGE);
    const found = await decodeQr(rasterize(bitmap, first.width, first.height));
    if (found !== null) return found;

    const second = fitWithin(bitmap.width, bitmap.height, SECOND_MAX_EDGE);
    if (second.width === first.width && second.height === first.height) return null;
    return await decodeQr(rasterize(bitmap, second.width, second.height));
  } finally {
    bitmap.close();
  }
}
