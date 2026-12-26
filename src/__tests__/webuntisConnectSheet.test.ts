import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WebUntisConnectSheet } from '../components/WebUntisConnectSheet';

const render = (isSignedIn: boolean, isLocalMode: boolean) =>
  renderToStaticMarkup(
    createElement(WebUntisConnectSheet, {
      open: true,
      isSignedIn,
      isLocalMode,
      initialCredentials: null,
      syncing: false,
      onClose: () => {},
      onSignIn: () => {},
      onConnect: async () => ({ ok: true }),
    })
  );

describe('WebUntisConnectSheet', () => {
  it('asks for the sign-in only when an account is needed', () => {
    expect(render(false, false)).toContain('Mit Google anmelden');
    expect(render(true, false)).not.toContain('Mit Google anmelden');
    expect(render(false, true)).not.toContain('Mit Google anmelden');
  });

  it('says where the key is stored before anything is typed', () => {
    const html = render(false, true);
    expect(html).toContain('nur auf diesem Gerät gespeichert');
    expect(html).toContain('der ihn nicht speichert');
  });
});
