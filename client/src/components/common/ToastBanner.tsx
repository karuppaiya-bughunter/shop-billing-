import React, { useEffect } from 'react';
import { CheckCircle2, X } from 'lucide-react';

interface ToastBannerProps {
  message: string;
  onClose: () => void;
  durationMs?: number;
}

/**
 * Floating success toast banner that automatically dismisses after `durationMs`
 * so feedback appears cleanly after save/update/delete without requiring a refresh.
 */
export function ToastBanner({ message, onClose, durationMs = 3500 }: ToastBannerProps) {
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => {
      onClose();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [message, onClose, durationMs]);

  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-20 right-4 z-50 flex max-w-sm items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-700 px-4 py-3 text-sm font-semibold text-white shadow-xl"
    >
      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-200" />
      <span className="flex-1">{message}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close notification"
        className="rounded-lg p-1 text-emerald-100 hover:bg-emerald-600 hover:text-white"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
