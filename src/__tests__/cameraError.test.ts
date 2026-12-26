import { describe, expect, it } from 'vitest';
import { cameraErrorMessage } from '../services/qrReader';

const named = (name: string) => Object.assign(new Error('raw browser text'), { name });

describe('cameraErrorMessage', () => {
  it('explains a denied permission', () => {
    expect(cameraErrorMessage(named('NotAllowedError'))).toBe(
      'Samwise darf die Kamera nicht nutzen. Erlaube sie in den Browser-Einstellungen oder wähle einen Screenshot.'
    );
  });

  it('explains a missing camera', () => {
    expect(cameraErrorMessage(named('NotFoundError'))).toBe(
      'Keine Kamera gefunden. Wähle stattdessen einen Screenshot.'
    );
  });

  it('explains an insecure connection', () => {
    expect(cameraErrorMessage(named('InsecureContext'))).toBe(
      'Die Kamera geht nur über eine sichere Verbindung (https).'
    );
  });

  it('never shows the raw text of other errors', () => {
    const general = 'Die Kamera konnte nicht gestartet werden.';
    for (const err of [named('NotReadableError'), new Error('raw'), 'raw', null, undefined]) {
      expect(cameraErrorMessage(err)).toBe(general);
    }
  });
});
