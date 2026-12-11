import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PWA_CHOICE_COOKIE_NAME,
  formatPwaChoiceCookie,
  parseCookieValue,
  shouldShowFirstVisitInstallPopup,
} from './pwaInstall';

test('parseCookieValue reads saved PWA choice from cookie string', () => {
  const header = `other=1; ${PWA_CHOICE_COOKIE_NAME}=web; theme=dark`;
  assert.equal(parseCookieValue(header, PWA_CHOICE_COOKIE_NAME), 'web');
  assert.equal(parseCookieValue('foo=bar', PWA_CHOICE_COOKIE_NAME), null);
});

test('formatPwaChoiceCookie formats persistent 1-year cookie attributes cleanly', () => {
  const httpCookie = formatPwaChoiceCookie('web', { isHttps: false });
  assert.match(httpCookie, /skillswap_pwa_choice=web/);
  assert.match(httpCookie, /Max-Age=31536000/);
  assert.match(httpCookie, /Path=\//);
  assert.match(httpCookie, /SameSite=Lax/);

  const httpsCookie = formatPwaChoiceCookie('installed', { isHttps: true });
  assert.match(httpsCookie, /skillswap_pwa_choice=installed/);
  assert.match(httpsCookie, /SameSite=None; Secure/);
});

test('shouldShowFirstVisitInstallPopup shows only for new non-standalone visitors without cookie choice', () => {
  assert.equal(
    shouldShowFirstVisitInstallPopup({ isStandalone: false, cookieChoice: null }),
    true
  );
  assert.equal(
    shouldShowFirstVisitInstallPopup({ isStandalone: false, cookieChoice: 'web' }),
    false
  );
  assert.equal(
    shouldShowFirstVisitInstallPopup({ isStandalone: false, cookieChoice: 'installed' }),
    false
  );
  assert.equal(
    shouldShowFirstVisitInstallPopup({ isStandalone: true, cookieChoice: null }),
    false
  );
});
