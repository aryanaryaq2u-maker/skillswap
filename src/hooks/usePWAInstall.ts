import { useCallback, useEffect, useState } from 'react';
import {
  readPwaChoiceCookie,
  shouldShowFirstVisitInstallPopup,
  writePwaChoiceCookie,
  type PwaChoiceValue,
} from '../utils/pwaInstall';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  return /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [isIOS] = useState<boolean>(() => detectIOS());
  const [cookieChoice, setCookieChoice] = useState<PwaChoiceValue | null>(() =>
    readPwaChoiceCookie()
  );

  useEffect(() => {
    const standalone = detectStandalone();
    if (standalone) {
      setIsInstalled(true);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      writePwaChoiceCookie('installed');
      setCookieChoice('installed');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'manual'> => {
    if (!deferredPrompt) {
      return 'manual';
    }
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      writePwaChoiceCookie('installed');
      setCookieChoice('installed');
      return 'accepted';
    }
    return 'dismissed';
  }, [deferredPrompt]);

  const continueInWeb = useCallback(() => {
    writePwaChoiceCookie('web');
    setCookieChoice('web');
  }, []);

  const effectiveInstalled = isInstalled || cookieChoice === 'installed';
  const showWelcomePopup = shouldShowFirstVisitInstallPopup({
    isStandalone: effectiveInstalled,
    cookieChoice,
  });

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled: effectiveInstalled,
    isIOS,
    showWelcomePopup,
    install,
    continueInWeb,
  };
}
