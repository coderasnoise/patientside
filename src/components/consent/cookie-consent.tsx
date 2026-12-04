"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  closeCookieSettings,
  getCookieSnapshot,
  getSettingsOpenSnapshot,
  isGrantedIn,
  openCookieSettings,
  saveConsent,
  subscribe,
} from "@/lib/consent/browser";
import { ACCEPT_ALL, parseConsent, REJECT_NON_ESSENTIAL, type ConsentCategory } from "@/lib/consent/cookies";

// null on the server and during hydration, so the server HTML never depends on the cookie.
function useCookieValue(): string | null {
  return useSyncExternalStore(subscribe, getCookieSnapshot, () => null);
}

function useSettingsOpen(): boolean {
  return useSyncExternalStore(subscribe, getSettingsOpenSnapshot, () => false);
}

// Renders its children only after the visitor granted the category. Nothing is rendered (and so nothing
// loads) on the server, while undecided, or after rejecting.
export function ConsentGate({ category, children }: { category: ConsentCategory; children: ReactNode }) {
  const value = useCookieValue();
  if (value === null || !isGrantedIn(value, category)) return null;
  return <>{children}</>;
}

// Footer button that reopens the settings.
export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={openCookieSettings} className={className}>
      Cookie settings
    </button>
  );
}

const choiceButton =
  "inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-blue-700 bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-[background-color,transform] duration-300 ease-brand hover:bg-blue-800 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-900";
const quietButton =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-blue-900/20 bg-transparent px-4 py-2 text-sm font-semibold text-blue-900 transition-[background-color,transform] duration-300 ease-brand hover:bg-blue-50 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:border-zinc-500 dark:text-zinc-50 dark:hover:bg-zinc-800 dark:focus-visible:ring-offset-zinc-900";

// Non-modal, fixed to the bottom: the page underneath keeps its layout (no shift) and stays usable.
export function CookieBanner() {
  const value = useCookieValue();
  const settingsOpen = useSettingsOpen();
  const hasChoice = value !== null && parseConsent(value || null) !== null;
  const visible = value !== null && (!hasChoice || settingsOpen);
  const stored = value !== null ? parseConsent(value || null) : null;

  const [choosing, setChoosing] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocusTo = useRef<HTMLElement | null>(null);
  const wasVisible = useRef(false);
  const titleId = useId();

  // When the footer button reopens the settings, start from the saved choice, move focus into the panel
  // and give it back on close. The first automatic appearance never steals focus.
  useEffect(() => {
    if (settingsOpen && visible && !wasVisible.current) {
      returnFocusTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setAnalytics(stored?.analytics ?? false);
      setMarketing(stored?.marketing ?? false);
      setChoosing(true);
      panelRef.current?.focus();
    }
    if (!visible && wasVisible.current) {
      setChoosing(false);
      returnFocusTo.current?.focus();
      returnFocusTo.current = null;
    }
    wasVisible.current = visible;
  }, [settingsOpen, visible, stored?.analytics, stored?.marketing]);

  if (!visible) return null;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape" && hasChoice) closeCookieSettings();
      }}
      className="fixed inset-x-0 bottom-0 z-50 border-t border-blue-900/10 bg-white p-4 text-blue-900 shadow-[0_24px_48px_-24px_rgb(16_44_56/0.35)] outline-none sm:inset-x-auto sm:bottom-4 sm:left-4 sm:max-w-md sm:rounded-3xl sm:border sm:p-6 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
    >
      <h2 id={titleId} className="text-base font-semibold">
        Cookies
      </h2>
      <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">
        We use cookies that are strictly necessary for the site to work (for example, to keep you logged in).
        Analytics and marketing cookies stay off unless you allow them.
      </p>

      {choosing ? (
        <form
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            saveConsent({ analytics, marketing });
          }}
        >
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            Strictly necessary cookies are always on.
          </p>
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={analytics}
              onChange={(e) => setAnalytics(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-blue-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2"
            />
            <span>
              <span className="font-medium">Analytics</span>
              <span className="block text-zinc-700 dark:text-zinc-300">Help us understand how the site is used.</span>
            </span>
          </label>
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={marketing}
              onChange={(e) => setMarketing(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-blue-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2"
            />
            <span>
              <span className="font-medium">Marketing</span>
              <span className="block text-zinc-700 dark:text-zinc-300">Measure and improve our advertising.</span>
            </span>
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="submit" className={choiceButton}>
              Save choices
            </button>
            {hasChoice ? (
              <button type="button" onClick={closeCookieSettings} className={quietButton}>
                Cancel
              </button>
            ) : (
              <button type="button" onClick={() => setChoosing(false)} className={quietButton}>
                Back
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={() => saveConsent(ACCEPT_ALL)} className={choiceButton}>
              Accept all
            </button>
            <button type="button" onClick={() => saveConsent(REJECT_NON_ESSENTIAL)} className={choiceButton}>
              Reject non-essential
            </button>
          </div>
          <button type="button" onClick={() => setChoosing(true)} className={quietButton}>
            Choose
          </button>
        </div>
      )}
    </div>
  );
}

export type { ConsentCategory };
