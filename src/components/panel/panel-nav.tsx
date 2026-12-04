"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { logOut } from "@/app/auth/actions";
import { isMenuItemActive, type MenuItem } from "@/lib/staff/menu";
import { BrandSymbol } from "@/components/site/brand";

// The sidebar is ink navy in both light and dark mode, so it has its own focus ring.
const navFocus =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-400 focus-visible:ring-offset-2 focus-visible:ring-offset-blue-950";

function Brand() {
  return (
    <p className="flex items-center gap-3 px-3 text-base font-semibold text-white">
      <BrandSymbol className="size-7 text-white" />
      <span>
        Patientside <span className="font-medium text-gold-400">Panel</span>
      </span>
    </p>
  );
}

type Props = {
  items: MenuItem[];
  userName: string;
  roleLabel: string;
};

const DESKTOP_QUERY = "(min-width: 768px)";

function NavLinks({ items, pathname, onNavigate }: { items: MenuItem[]; pathname: string; onNavigate?: () => void }) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        const active = isMenuItemActive(item.href, pathname);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors duration-300 ease-brand ${navFocus} ${
                active ? "bg-white/10 text-white" : "text-blue-100/75 hover:bg-white/5 hover:text-white"
              }`}
            >
              <span
                aria-hidden="true"
                className={`size-1.5 shrink-0 rounded-full ${active ? "bg-gold-400" : "bg-white/20"}`}
              />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function UserFooter({ userName, roleLabel }: { userName: string; roleLabel: string }) {
  return (
    <div className="flex flex-col gap-3 border-t border-white/10 pt-4">
      <div className="min-w-0 px-3">
        <p className="break-words text-sm font-semibold text-white">{userName}</p>
        <p className="text-xs font-medium text-gold-400">{roleLabel}</p>
      </div>
      <form action={logOut}>
        <button
          type="submit"
          className={`flex min-h-11 w-full items-center rounded-lg px-3 text-sm font-semibold text-blue-100/75 transition-colors duration-300 ease-brand hover:bg-white/5 hover:text-white ${navFocus}`}
        >
          Çıkış yap
        </button>
      </form>
    </div>
  );
}

export function PanelNav({ items, userName, roleLabel }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) menuButtonRef.current?.focus();
  }, []);

  // Close after navigating (state derived from the path, adjusted during render).
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    if (open) setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close(true);
        return;
      }
      if (event.key !== "Tab" || !drawerRef.current) return;
      const focusable = drawerRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    function onResize() {
      if (window.matchMedia(DESKTOP_QUERY).matches) setOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, [open, close]);

  return (
    <>
      {/* Desktop: fixed-width left sidebar. */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between gap-6 bg-blue-950 p-4 md:sticky md:top-0 md:flex md:h-dvh">
        <nav aria-label="Panel menüsü" className="flex flex-col gap-6 pt-2">
          <Brand />
          <NavLinks items={items} pathname={pathname} />
        </nav>
        <UserFooter userName={userName} roleLabel={roleLabel} />
      </aside>

      {/* Mobile: top bar with a menu button that opens a drawer. */}
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between bg-blue-950 px-2 md:hidden">
        <Brand />
        <button
          ref={menuButtonRef}
          type="button"
          aria-expanded={open}
          aria-controls="panel-drawer"
          onClick={() => setOpen((v) => !v)}
          className={`inline-flex min-h-11 items-center rounded-lg border border-white/20 px-4 text-sm font-semibold text-white hover:bg-white/10 ${navFocus}`}
        >
          Menü
        </button>
      </header>

      <div className={`fixed inset-0 z-40 transition-[visibility] duration-200 motion-reduce:transition-none md:hidden ${open ? "" : "invisible"}`}>
        <div
          aria-hidden="true"
          onClick={() => close(true)}
          className={`absolute inset-0 bg-black/50 transition-opacity duration-200 motion-reduce:transition-none ${open ? "opacity-100" : "opacity-0"}`}
        />
        <div
          id="panel-drawer"
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Menü"
          className={`absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col justify-between gap-6 overflow-y-auto bg-blue-950 p-4 transition-transform duration-500 ease-brand motion-reduce:transition-none ${open ? "translate-x-0" : "-translate-x-full"}`}
        >
          <nav aria-label="Panel menüsü" className="flex flex-col gap-6">
            <div className="flex items-center justify-between">
              <Brand />
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => close(true)}
                className={`inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-white hover:bg-white/10 ${navFocus}`}
              >
                Kapat
              </button>
            </div>
            <NavLinks items={items} pathname={pathname} />
          </nav>
          <UserFooter userName={userName} roleLabel={roleLabel} />
        </div>
      </div>
    </>
  );
}
