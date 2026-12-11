import { ArrowLeftRight, CheckCircle2, Download, Globe, Share, Smartphone, X } from 'lucide-react';
import { useState } from 'react';

interface PWAInstallModalProps {
  mode: 'welcome' | 'guide';
  isInstallable: boolean;
  isIOS: boolean;
  onInstall: () => Promise<'accepted' | 'dismissed' | 'manual'>;
  onContinueInWeb?: () => void;
  onClose: () => void;
}

export function PWAInstallModal({
  mode,
  isInstallable,
  isIOS,
  onInstall,
  onContinueInWeb,
  onClose,
}: PWAInstallModalProps) {
  const [installing, setInstalling] = useState(false);
  const [showManualSteps, setShowManualSteps] = useState(mode === 'guide');

  const handleInstallClick = async () => {
    setInstalling(true);
    try {
      const outcome = await onInstall();
      if (outcome === 'accepted') {
        onClose();
      } else if (outcome === 'manual') {
        setShowManualSteps(true);
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleContinueInWeb = () => {
    onContinueInWeb?.();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-modal-title"
      data-testid="pwa-install-modal"
    >
      <div className="w-full max-w-md rounded-3xl border border-white/15 bg-[#121833] p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 shadow-md shadow-violet-950/50">
              <ArrowLeftRight className="h-6 w-6 text-white" />
            </div>
            <div>
              <h2
                id="pwa-install-modal-title"
                className="font-display text-lg font-bold text-white leading-tight"
              >
                {showManualSteps && !isInstallable
                  ? 'Add SkillSwap to Home Screen'
                  : 'Install SkillSwap App'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Fast app experience, instant launch &amp; offline support
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={mode === 'welcome' ? handleContinueInWeb : onClose}
            aria-label="Close install dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#0D132B] text-slate-300 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {showManualSteps ? (
          <div className="rounded-2xl border border-white/10 bg-[#0D132B] p-4 space-y-3 text-xs text-slate-200">
            <div className="flex items-center gap-2 font-semibold text-violet-300">
              <Smartphone className="h-4 w-4 shrink-0" />
              <span>
                {isIOS ? 'Steps for iPhone & iPad (Safari)' : 'Steps to install from your browser'}
              </span>
            </div>

            {isIOS ? (
              <ol className="space-y-2 text-slate-300 leading-relaxed list-decimal list-inside">
                <li>
                  Tap the <span className="font-semibold text-white inline-flex items-center gap-1">Share <Share className="h-3.5 w-3.5 inline" /></span> button in Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and tap <span className="font-semibold text-white">Add to Home Screen</span>.
                </li>
                <li>
                  Tap <span className="font-semibold text-white">Add</span> in the top-right corner.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2 text-slate-300 leading-relaxed list-decimal list-inside">
                <li>
                  Open your browser menu (<span className="font-semibold text-white">⋮</span> or address bar install icon).
                </li>
                <li>
                  Choose <span className="font-semibold text-white">Install SkillSwap</span> or{' '}
                  <span className="font-semibold text-white">Add to Home screen</span>.
                </li>
                <li>Confirm to launch SkillSwap in its own app window.</li>
              </ol>
            )}
          </div>
        ) : (
          <ul className="rounded-2xl border border-white/10 bg-[#0D132B] p-4 space-y-2.5 text-xs text-slate-200">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>One-tap launch directly from your home screen or desktop</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>Full-screen interface without browser tabs getting in the way</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>Works reliably even on spotty mobile connections</span>
            </li>
          </ul>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5">
          {(!showManualSteps || isInstallable) && (
            <button
              type="button"
              onClick={handleInstallClick}
              disabled={installing}
              data-testid="pwa-install-btn"
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-5 text-sm font-semibold text-white shadow-md shadow-violet-950/50 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-60 transition-all"
            >
              <Download className="h-4 w-4" />
              <span>{installing ? 'Preparing install...' : 'Install App'}</span>
            </button>
          )}

          {mode === 'welcome' ? (
            <button
              type="button"
              onClick={handleContinueInWeb}
              data-testid="pwa-continue-web-btn"
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-[#0D132B] px-5 text-sm font-semibold text-slate-200 hover:border-white/30 hover:text-white transition-colors"
            >
              <Globe className="h-4 w-4" />
              <span>Continue in Web</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              data-testid="pwa-guide-close-btn"
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-[#0D132B] px-5 text-sm font-semibold text-slate-200 hover:border-white/30 hover:text-white transition-colors"
            >
              <span>Got it</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
