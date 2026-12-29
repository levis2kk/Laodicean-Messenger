import { Download, Share, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'card' | 'compact';
}

export function PWAInstallButton({ variant = 'card' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showManualGuide, setShowManualGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'compact') return null;
    return (
      <p className="text-sm text-[#52606D] dark:text-[#9CA3AF]">
        Installed on this device as a standalone app.
      </p>
    );
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    } else {
      setShowManualGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          variant === 'compact'
            ? 'inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#2557A7] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E478A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2557A7] whitespace-nowrap shrink-0'
            : 'inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2557A7] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1E478A] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2557A7]'
        }
      >
        <Download className="h-4 w-4 shrink-0" strokeWidth={1.9} />
        <span className="whitespace-nowrap">
          {isIOS ? 'Install on iPhone / iPad' : 'Install App'}
        </span>
      </button>

      {(showIOSGuide || showManualGuide) && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-xs sm:items-center animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          onClick={() => {
            setShowIOSGuide(false);
            setShowManualGuide(false);
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#E4E4DF] bg-white p-6 shadow-xl dark:border-[#2A323C] dark:bg-[#161B22] animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <h3
                id="pwa-guide-title"
                className="font-editorial text-xl font-semibold text-[#14171A] dark:text-[#F0F3F6]"
              >
                {showIOSGuide
                  ? 'Add to Home Screen'
                  : 'Install JW Newsroom'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowIOSGuide(false);
                  setShowManualGuide(false);
                }}
                aria-label="Close installation guide"
                className="flex min-h-[44px] min-w-[44px] -mr-2 -mt-2 items-center justify-center rounded-lg text-[#52606D] hover:bg-[#F3F4F2] dark:text-[#9CA3AF] dark:hover:bg-[#1F2730]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {showIOSGuide ? (
              <ol className="mt-4 space-y-3 text-sm leading-relaxed text-[#374151] dark:text-[#D1D5DB]">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-[#2557A7] dark:text-[#6DA3F5] pt-0.5 tabular-nums">
                    1.
                  </span>
                  <span>
                    Tap the{' '}
                    <span className="inline-flex items-center gap-1 font-medium text-[#14171A] dark:text-white">
                      Share <Share className="inline h-3.5 w-3.5" />
                    </span>{' '}
                    button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-[#2557A7] dark:text-[#6DA3F5] pt-0.5 tabular-nums">
                    2.
                  </span>
                  <span>
                    Scroll down and select{' '}
                    <strong className="font-semibold text-[#14171A] dark:text-white">
                      Add to Home Screen
                    </strong>
                    .
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-[#2557A7] dark:text-[#6DA3F5] pt-0.5 tabular-nums">
                    3.
                  </span>
                  <span>
                    Open JW News from your home screen to receive background
                    newsroom alerts on iOS 16.4+.
                  </span>
                </li>
              </ol>
            ) : (
              <p className="mt-4 text-sm leading-relaxed text-[#374151] dark:text-[#D1D5DB]">
                Open your browser menu and choose{' '}
                <strong className="font-semibold text-[#14171A] dark:text-white">
                  Install app
                </strong>{' '}
                or{' '}
                <strong className="font-semibold text-[#14171A] dark:text-white">
                  Add to Home screen
                </strong>{' '}
                to launch JW Newsroom Tracker directly like a native app.
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                setShowIOSGuide(false);
                setShowManualGuide(false);
              }}
              className="mt-6 min-h-[44px] w-full rounded-xl bg-[#F3F4F2] px-4 py-2 text-sm font-medium text-[#14171A] transition-colors hover:bg-[#E7E9E5] dark:bg-[#212832] dark:text-[#F0F3F6] dark:hover:bg-[#2A323E]"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
}
