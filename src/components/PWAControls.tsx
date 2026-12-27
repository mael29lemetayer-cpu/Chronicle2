import React, { useState } from 'react';
import { Download, Share, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { ModalSheet } from './UiPrimitives';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

/**
 * In-app PWA install prompt button supporting Chromium/Android/Desktop native
 * `beforeinstallprompt` as well as guided iOS Safari Add-to-Home-Screen steps.
 * Automatically suppresses itself when already running in standalone mode.
 */
export function PWAInstallButton({ compact = false, className = '' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Install Chronicle as an offline app"
        className={`inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap cursor-pointer ${className}`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        {!compact && <span>Install App</span>}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Install Chronicle on iPhone or iPad"
          className={`inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap cursor-pointer ${className}`}
        >
          <Share className="h-3.5 w-3.5 shrink-0" />
          {!compact && <span>Install on iOS</span>}
        </button>

        <ModalSheet
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="Install Chronicle on iPhone / iPad"
          maxWidthClass="max-w-sm"
          footer={
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="rounded-lg bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                Got it
              </button>
            </div>
          }
        >
          <div className="px-5 py-4 space-y-2.5 text-sm text-[var(--ink-muted)] leading-relaxed">
            <p>Install Chronicle on your home screen for full-screen offline reading:</p>
            <ol className="list-decimal pl-5 space-y-1.5 text-xs text-[var(--ink)]">
              <li>
                Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
              </li>
              <li>
                Scroll down and tap <strong>Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong>Add</strong> in the top-right corner.
              </li>
            </ol>
          </div>
        </ModalSheet>
      </>
    );
  }

  return null;
}

/**
 * Non-intrusive offline connectivity badge shown only while offline.
 */
export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 left-4 z-[85] inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline — changes saved locally</span>
    </div>
  );
}
