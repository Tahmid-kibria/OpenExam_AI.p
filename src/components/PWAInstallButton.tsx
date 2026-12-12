import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ExternalLink,
  Share,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'hero' | 'drawer';
  label?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'hero',
  label = 'Install OpenExam AI mobile App',
}) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [installing, setInstalling] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      try {
        await install();
      } catch {
        setShowGuideModal(true);
      } finally {
        setInstalling(false);
      }
      return;
    }
    setShowGuideModal(true);
  };

  const buttonClass =
    variant === 'drawer'
      ? 'w-full p-3.5 rounded-2xl border border-emerald-500/45 bg-gradient-to-r from-[#0284C7]/15 via-emerald-500/15 to-[#0EA5E9]/15 text-[var(--oe-ink)] font-display font-extrabold text-sm flex items-center justify-between gap-2 cursor-pointer hover:border-emerald-400 transition-colors'
      : 'w-full min-[420px]:w-auto min-h-[44px] px-4 sm:px-5 py-2.5 sm:py-3 rounded-[14px] border border-emerald-500/45 bg-gradient-to-r from-[#059669] via-[#0284C7] to-[#2563EB] text-white font-display font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_-6px_rgba(5,150,105,0.42)] hover:brightness-110 active:scale-[0.97] transition-all cursor-pointer';

  const standaloneUrl =
    typeof window !== 'undefined' ? window.location.href : '/';

  const modalContent =
    showGuideModal && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={label}
            className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4"
            onClick={() => setShowGuideModal(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-[var(--oe-bg-elevated)] text-[var(--oe-ink)] border border-[var(--oe-line)] shadow-2xl p-5 sm:p-6 space-y-4 relative"
            >
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Close install instructions"
                className="absolute top-3.5 right-3.5 p-1.5 rounded-full border border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-muted)] hover:text-[var(--oe-ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3 pr-8">
                <img
                  src="/assets/openexam-logo.png"
                  alt="OpenExam AI"
                  className="w-12 h-12 rounded-2xl object-cover bg-white border border-[var(--oe-line)] shadow-md shrink-0"
                />
                <div>
                  <h3 className="font-display font-extrabold text-base sm:text-lg leading-tight">
                    {label}
                  </h3>
                  <p className="text-xs text-[var(--oe-muted)]">
                    Full-screen app experience with instant sync across devices
                  </p>
                </div>
              </div>

              {isInstallable ? (
                <div className="oe-subcard p-4 space-y-3 text-xs leading-relaxed">
                  <p className="font-display font-bold text-sm flex items-center gap-1.5 text-emerald-500">
                    <Sparkles className="w-4 h-4" />
                    <span>Ready to Install</span>
                  </p>
                  <p className="text-[var(--oe-muted)]">
                    Tap below to add OpenExam AI directly to your home screen.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowGuideModal(false);
                      void handleClick();
                    }}
                    className="oe-btn-sun w-full py-2.5 px-4 text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Install OpenExam AI Now</span>
                  </button>
                </div>
              ) : isIOS ? (
                <div className="oe-subcard p-4 space-y-2.5 text-xs leading-relaxed">
                  <p className="font-display font-bold text-sm flex items-center gap-1.5 text-[var(--oe-cyan)]">
                    <Share className="w-4 h-4" />
                    <span>Add to iPhone / iPad</span>
                  </p>
                  <ol className="list-decimal list-inside space-y-1.5 text-[var(--oe-ink)]">
                    <li>
                      Open OpenExam AI in <strong>Safari</strong>.
                    </li>
                    <li>
                      Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
                    </li>
                    <li>
                      Tap <strong>Add to Home Screen</strong>, then confirm <strong>Add</strong>.
                    </li>
                  </ol>
                </div>
              ) : isInIframe ? (
                <div className="oe-subcard p-4 space-y-3 text-xs leading-relaxed">
                  <p className="font-display font-bold text-sm flex items-center gap-1.5 text-emerald-500">
                    <Sparkles className="w-4 h-4" />
                    <span>Install on Your Device</span>
                  </p>
                  <p className="text-[var(--oe-muted)]">
                    Open OpenExam AI in your main browser window to add the app directly to your home screen.
                  </p>
                  <a
                    href={standaloneUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="oe-btn-sun w-full py-2.5 px-4 text-xs inline-flex items-center justify-center gap-2"
                  >
                    <span>Open in Browser to Install</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ) : (
                <div className="oe-subcard p-4 space-y-2.5 text-xs leading-relaxed">
                  <p className="font-display font-bold text-sm flex items-center gap-1.5 text-emerald-500">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Install on Your Device</span>
                  </p>
                  <ol className="list-decimal list-inside space-y-1.5 text-[var(--oe-ink)]">
                    <li>
                      Tap your browser menu (<strong>⋮</strong>) or the install icon in the address bar.
                    </li>
                    <li>
                      Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                    </li>
                    <li>
                      Launch <strong>OpenExam AI</strong> anytime straight from your home screen.
                    </li>
                  </ol>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="oe-btn-ink w-full py-2.5 text-xs font-display font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        disabled={installing}
        className={buttonClass}
      >
        <span className="inline-flex items-center gap-2">
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>{installing ? 'Preparing Install...' : label}</span>
        </span>
        {variant === 'drawer' && (
          <span className="text-[11px] font-display font-bold text-emerald-500 shrink-0">
            Get App
          </span>
        )}
      </button>

      {modalContent}
    </>
  );
};
