import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const PWA_SESSION_KEY = 'oe_installed_app_session';

function detectInstalledApp(): boolean {
  if (typeof window === 'undefined') return false;

  try {
    const displayModes = [
      '(display-mode: standalone)',
      '(display-mode: fullscreen)',
      '(display-mode: minimal-ui)',
      '(display-mode: window-controls-overlay)',
    ];
    if (displayModes.some((q) => window.matchMedia(q).matches)) {
      window.sessionStorage.setItem(PWA_SESSION_KEY, '1');
      return true;
    }

    if ((window.navigator as unknown as { standalone?: boolean }).standalone === true) {
      window.sessionStorage.setItem(PWA_SESSION_KEY, '1');
      return true;
    }

    if (typeof document !== 'undefined' && document.referrer.startsWith('android-app://')) {
      window.sessionStorage.setItem(PWA_SESSION_KEY, '1');
      return true;
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('source') === 'pwa') {
      window.sessionStorage.setItem(PWA_SESSION_KEY, '1');
      return true;
    }

    if (window.sessionStorage.getItem(PWA_SESSION_KEY) === '1') {
      return true;
    }
  } catch {
    // Ignore storage or matchMedia access errors
  }

  return false;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(() =>
      typeof window !== 'undefined'
        ? ((window.__oeDeferredPwaPrompt as BeforeInstallPromptEvent | null) ?? null)
        : null
    );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectInstalledApp());
  const [isIOS, setIsIOS] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);

  useEffect(() => {
    const installedNow = detectInstalledApp();
    if (installedNow) {
      setIsInstalled(true);
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.get('source') === 'pwa') {
          url.searchParams.delete('source');
          window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
        }
      } catch {
        // Ignore history errors
      }
    }

    const ua = window.navigator.userAgent.toLowerCase();
    const iosDevice =
      /iphone|ipad|ipod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIsIOS(iosDevice);

    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }

    if (window.__oeDeferredPwaPrompt) {
      setDeferredPrompt(window.__oeDeferredPwaPrompt as BeforeInstallPromptEvent);
    }

    const displayQueries = [
      '(display-mode: standalone)',
      '(display-mode: fullscreen)',
      '(display-mode: minimal-ui)',
      '(display-mode: window-controls-overlay)',
    ].map((q) => window.matchMedia(q));

    const handleDisplayModeChange = () => {
      if (detectInstalledApp()) {
        setIsInstalled(true);
      }
    };

    displayQueries.forEach((mq) => mq.addEventListener('change', handleDisplayModeChange));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      window.__oeDeferredPwaPrompt = e as BeforeInstallPromptEvent;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleCustomInstallable = () => {
      if (window.__oeDeferredPwaPrompt) {
        setDeferredPrompt(window.__oeDeferredPwaPrompt as BeforeInstallPromptEvent);
      }
    };

    const handleAppInstalled = () => {
      try {
        window.sessionStorage.setItem(PWA_SESSION_KEY, '1');
      } catch {
        // Ignore storage error
      }
      setIsInstalled(true);
      setDeferredPrompt(null);
      window.__oeDeferredPwaPrompt = null;
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('oe-pwa-installable', handleCustomInstallable);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      displayQueries.forEach((mq) => mq.removeEventListener('change', handleDisplayModeChange));
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('oe-pwa-installable', handleCustomInstallable);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    const promptEvent =
      deferredPrompt ||
      (window.__oeDeferredPwaPrompt as BeforeInstallPromptEvent | null);
    if (!promptEvent) return false;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      try {
        window.sessionStorage.setItem(PWA_SESSION_KEY, '1');
      } catch {
        // Ignore storage error
      }
      setIsInstalled(true);
      setDeferredPrompt(null);
      window.__oeDeferredPwaPrompt = null;
      return true;
    }
    return false;
  }, [deferredPrompt]);

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isInIframe,
    install,
  };
}
