"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Logo } from "./brand";
import { focusRing } from "./ui";

const LINKS = [
  { href: "/#how-it-works", label: "How it works", match: null },
  { href: "/packages", label: "Packages", match: "/packages" },
  { href: "/faq", label: "FAQ", match: "/faq" },
] as const;

const navLink = `inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-blue-900/80 transition-colors duration-300 ease-brand hover:text-blue-900 aria-[current=page]:text-blue-900 aria-[current=page]:underline aria-[current=page]:decoration-gold-400 aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8 ${focusRing}`;

// The current path is request data, so the header streams in behind a Suspense boundary; the fallback is
// the same header without a current page marked.
export function SiteHeader() {
  return (
    <Suspense fallback={<HeaderBar pathname="" />}>
      <LiveHeader />
    </Suspense>
  );
}

function LiveHeader() {
  return <HeaderBar pathname={usePathname()} />;
}

function HeaderBar({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  // Close the menu after navigating.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    if (open) setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    const onResize = () => {
      if (window.matchMedia("(min-width: 768px)").matches) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6 sm:pt-4">
      <div className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-4 rounded-full border border-blue-900/10 bg-paper/80 py-2 pl-5 pr-2 shadow-[0_1px_2px_rgb(16_44_56/0.04),0_8px_24px_-12px_rgb(16_44_56/0.12)] backdrop-blur-xl">
        <Link href="/" className={`inline-flex min-h-11 items-center rounded-full ${focusRing}`}>
          <Logo className="h-6 w-auto sm:h-7" />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={l.match && pathname.startsWith(l.match) ? "page" : undefined}
              className={navLink}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-1 md:flex">
          <Link href="/login" aria-current={pathname === "/login" ? "page" : undefined} className={navLink}>
            Log in
          </Link>
          <Link
            href="/packages"
            className={`inline-flex min-h-11 items-center rounded-full bg-blue-700 px-5 text-sm font-semibold text-white transition-[background-color,transform] duration-300 ease-brand hover:bg-blue-800 active:scale-[0.98] ${focusRing}`}
          >
            View packages
          </Link>
        </div>

        <button
          ref={toggleRef}
          type="button"
          aria-expanded={open}
          aria-controls="site-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
          className={`relative inline-flex size-11 items-center justify-center rounded-full text-blue-900 hover:bg-blue-900/5 md:hidden ${focusRing}`}
        >
          <span
            aria-hidden="true"
            className={`absolute h-0.5 w-5 rounded-full bg-current transition-transform duration-500 ease-brand ${open ? "rotate-45" : "-translate-y-1"}`}
          />
          <span
            aria-hidden="true"
            className={`absolute h-0.5 w-5 rounded-full bg-current transition-transform duration-500 ease-brand ${open ? "-rotate-45" : "translate-y-1"}`}
          />
        </button>
      </div>

      {/* Mobile: full height panel. */}
      <div
        id="site-menu"
        hidden={!open}
        className="fixed inset-0 z-0 bg-paper/95 px-4 pt-24 backdrop-blur-2xl md:hidden"
      >
        <nav aria-label="Main" className="mx-auto flex max-w-md flex-col">
          {[...LINKS, { href: "/login", label: "Log in", match: "/login" }].map((l, i) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              aria-current={l.match && pathname.startsWith(l.match) ? "page" : undefined}
              style={{ animationDelay: `${Math.min(i * 60, 340)}ms` }}
              className={`flex min-h-14 items-center border-b border-blue-900/10 text-2xl font-semibold text-blue-900 motion-safe:animate-[menu-in_500ms_var(--ease-out-brand)_both] aria-[current=page]:text-gold-700 ${focusRing}`}
            >
              {l.label}
            </Link>
          ))}
          <Link
            href="/packages"
            onClick={() => setOpen(false)}
            style={{ animationDelay: "300ms" }}
            className={`mt-8 inline-flex min-h-12 items-center justify-center rounded-full bg-blue-700 px-6 text-base font-semibold text-white motion-safe:animate-[menu-in_500ms_var(--ease-out-brand)_both] ${focusRing}`}
          >
            View packages
          </Link>
        </nav>
      </div>
    </header>
  );
}
