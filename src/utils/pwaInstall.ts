export const PWA_CHOICE_COOKIE_NAME = 'skillswap_pwa_choice';
export type PwaChoiceValue = 'web' | 'installed';

export function parseCookieValue(cookieHeader: string, name: string): string | null {
  if (!cookieHeader || !name) return null;
  const pairs = cookieHeader.split(';');
  for (const rawPair of pairs) {
    const eqIndex = rawPair.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = rawPair.slice(0, eqIndex).trim();
    if (key === name) {
      const val = rawPair.slice(eqIndex + 1).trim();
      try {
        return decodeURIComponent(val);
      } catch {
        return val;
      }
    }
  }
  return null;
}

export function formatPwaChoiceCookie(
  value: PwaChoiceValue,
  options?: { isHttps?: boolean; maxAgeSeconds?: number }
): string {
  const maxAge = options?.maxAgeSeconds ?? 60 * 60 * 24 * 365;
  const sameSite = options?.isHttps ? 'SameSite=None; Secure' : 'SameSite=Lax';
  return `${PWA_CHOICE_COOKIE_NAME}=${encodeURIComponent(value)}; Max-Age=${maxAge}; Path=/; ${sameSite}`;
}

export function readPwaChoiceCookie(): PwaChoiceValue | null {
  if (typeof document === 'undefined') return null;
  const val = parseCookieValue(document.cookie || '', PWA_CHOICE_COOKIE_NAME);
  if (val === 'web' || val === 'installed') return val;
  return null;
}

export function writePwaChoiceCookie(value: PwaChoiceValue): void {
  if (typeof document === 'undefined') return;
  const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
  document.cookie = formatPwaChoiceCookie(value, { isHttps });
}

export function shouldShowFirstVisitInstallPopup(params: {
  isStandalone: boolean;
  cookieChoice: PwaChoiceValue | null;
}): boolean {
  if (params.isStandalone) return false;
  if (params.cookieChoice === 'web' || params.cookieChoice === 'installed') {
    return false;
  }
  return true;
}
