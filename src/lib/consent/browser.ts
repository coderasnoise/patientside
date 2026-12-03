// Browser glue for cookie consent: reads and writes the consent cookie and lets components subscribe.
// Safe to import on the server (every function checks for `document`); it then reports "no consent".
import {
  buildConsentCookie,
  isCategoryGranted,
  parseConsent,
  readConsentValue,
  type ConsentCategory,
  type ConsentChoice,
} from "./cookies";

const listeners = new Set<() => void>();
let settingsOpen = false;

function emit() {
  for (const l of listeners) l();
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// The raw cookie value (a string, so useSyncExternalStore snapshots compare equal when nothing changed).
export function getCookieSnapshot(): string {
  if (typeof document === "undefined") return "";
  return readConsentValue(document.cookie) ?? "";
}

export function getSettingsOpenSnapshot(): boolean {
  return settingsOpen;
}

export function openCookieSettings(): void {
  settingsOpen = true;
  emit();
}

export function closeCookieSettings(): void {
  settingsOpen = false;
  emit();
}

export function saveConsent(choice: ConsentChoice): void {
  if (typeof document === "undefined") return;
  document.cookie = buildConsentCookie(choice, { secure: process.env.NODE_ENV === "production" });
  settingsOpen = false;
  emit();
}

// True only when the visitor has granted the category (necessary: always). Use it before loading any
// non-essential script, e.g. `if (hasConsent("marketing")) loadPixel()`. Reads the cookie each call.
export function hasConsent(category: ConsentCategory): boolean {
  if (category === "necessary") return true;
  if (typeof document === "undefined") return false;
  return isCategoryGranted(parseConsent(readConsentValue(document.cookie)), category);
}

export function isGrantedIn(rawCookieValue: string, category: ConsentCategory): boolean {
  return isCategoryGranted(parseConsent(rawCookieValue || null), category);
}
