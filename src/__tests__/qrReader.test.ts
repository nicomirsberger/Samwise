import QRCode from 'qrcode';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseUntisQrUri } from '../domain/attendance';
import {
  decodeQr,
  readQrFromFile,
  readQrFromFrame,
} from '../services/qrReader';

const URI =
  'untis://setschool?url=schule.webuntis.com&school=demo-schule&user=max.muster&key=JBSWY3DPEHPK3PXP&schoolNumber=123456';

const PX_PER_MODULE = 4;
const QUIET_MODULES = 4;

function paint(width: number, height: number, isDark: (x: number, y: number) => boolean) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const value = isDark(x, y) ? 0 : 255;
      data.set([value, value, value, 255], (y * width + x) * 4);
    }
  }
  return { data, width, height };
}

function render(text: string, { inverted = false } = {}) {
  const { modules } = QRCode.create(text);
  const side = (modules.size + 2 * QUIET_MODULES) * PX_PER_MODULE;
  return paint(side, side, (x, y) => {
    const column = Math.floor(x / PX_PER_MODULE) - QUIET_MODULES;
    const row = Math.floor(y / PX_PER_MODULE) - QUIET_MODULES;
    const inside = column >= 0 && row >= 0 && column < modules.size && row < modules.size;
    const dark = inside && Boolean(modules.get(row, column));
    return dark !== inverted;
  });
}

const blank = (width: number, height: number) => paint(width, height, () => false);

describe('decodeQr', () => {
  it('reads a rendered code', async () => {
    expect(await decodeQr(render(URI))).toBe(URI);
  });

  it('reads an inverted code from a dark mode screenshot', async () => {
    expect(await decodeQr(render(URI, { inverted: true }))).toBe(URI);
  });

  it('returns null for an image without a code', async () => {
    expect(await decodeQr(blank(200, 200))).toBeNull();
  });

  it('delivers a URI that parses to the credentials', async () => {
    const text = await decodeQr(render(URI));
    expect(parseUntisQrUri(text!)?.secret).toBe('JBSWY3DPEHPK3PXP');
    expect(parseUntisQrUri(URI.replace('JBSWY3DPEHPK3PXP', '01890189'))).toBeNull();
  });
});

describe('readQrFromFile', () => {
  const file = new File(['x'], 'screenshot.png', { type: 'image/png' });

  /** Fakes the browser image APIs; `pixels` decides what each scan size shows. */
  function stubImage(
    width: number,
    height: number,
    pixels: (w: number, h: number) => ReturnType<typeof blank>
  ) {
    const scans: string[] = [];
    const close = vi.fn();
    const canvases: { width: number; height: number }[] = [];
    vi.stubGlobal('createImageBitmap', async () => ({ width, height, close }));
    vi.stubGlobal('document', {
      createElement: () => {
        const canvas = {
          width: 0,
          height: 0,
          getContext: () => ({
            fillRect: () => {},
            drawImage: () => {},
            getImageData: () => {
              scans.push(`${canvas.width}x${canvas.height}`);
              return pixels(canvas.width, canvas.height);
            },
          }),
        };
        canvases.push(canvas);
        return canvas;
      },
    });
    return { scans, close, canvases };
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps a small image at its size, scans once and releases it', async () => {
    const { scans, close } = stubImage(800, 600, () => render(URI));
    expect(await readQrFromFile(file)).toBe(URI);
    expect(scans).toEqual(['800x600']);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('shrinks a large image to 1600 px and retries at original size', async () => {
    const { scans } = stubImage(3200, 2000, (w) => (w === 3200 ? render(URI) : blank(50, 50)));
    expect(await readQrFromFile(file)).toBe(URI);
    expect(scans).toEqual(['1600x1000', '3200x2000']);
  });

  it('limits the second attempt to 4000 px and returns null without a code', async () => {
    const { scans, close } = stubImage(8000, 4000, () => blank(50, 50));
    expect(await readQrFromFile(file)).toBeNull();
    expect(scans).toEqual(['1600x800', '4000x2000']);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('releases every canvas after reading its pixels', async () => {
    const { canvases } = stubImage(3200, 2000, () => blank(50, 50));
    await readQrFromFile(file);
    expect(canvases.map((c) => [c.width, c.height])).toEqual([
      [0, 0],
      [0, 0],
    ]);
  });

  it('scales a camera frame to 800 px on the long edge and releases the canvas', async () => {
    const { scans, canvases } = stubImage(0, 0, () => render(URI));
    const video = { videoWidth: 1080, videoHeight: 1920 } as HTMLVideoElement;
    expect(await readQrFromFrame(video)).toBe(URI);
    expect(scans).toEqual(['450x800']);
    expect(canvases[0].width).toBe(0);
  });

  it('skips a video that has no picture yet', async () => {
    const { scans } = stubImage(0, 0, () => render(URI));
    const video = { videoWidth: 0, videoHeight: 0 } as HTMLVideoElement;
    expect(await readQrFromFrame(video)).toBeNull();
    expect(scans).toEqual([]);
  });

  it('rejects when the file is not a readable image', async () => {
    vi.stubGlobal('createImageBitmap', async () => {
      throw new Error('decode failed');
    });
    await expect(readQrFromFile(file)).rejects.toThrow();
  });
});

describe('loading the QR reader', () => {
  afterEach(() => {
    vi.doUnmock('jsqr');
    vi.resetModules();
  });

  it('counts a code without text as no code', async () => {
    vi.resetModules();
    vi.doMock('jsqr', () => ({ default: () => ({ data: '' }) }));
    const reader = await import('../services/qrReader');
    expect(await reader.decodeQr(blank(10, 10))).toBeNull();
  });

  it('fails with its own error when jsqr cannot be loaded', async () => {
    vi.resetModules();
    vi.doMock('jsqr', () => {
      throw new Error('Failed to fetch dynamically imported module');
    });
    const reader = await import('../services/qrReader');
    await expect(reader.decodeQr(blank(10, 10))).rejects.toBeInstanceOf(reader.QrReaderLoadError);
  });
});
