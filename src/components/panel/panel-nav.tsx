"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { logOut } from "@/app/auth/actions";
import { isMenuItemActive, type MenuItem } from "@/lib/staff/menu";
import { panelFocusRing } from "./ui";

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
              className={`flex min-h-11 items-center rounded-md px-3 text-base font-medium ${panelFocusRing} ${
                active
                  ? "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-100"
                  : "text-zinc-800 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-zinc-800"
              }`}
            >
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
    <div className="flex flex-col gap-3 border-t border-zinc-300 pt-4 dark:border-zinc-700">
      <div className="min-w-0 px-3">
        <p className="break-words text-sm font-semibold text-zinc-900 dark:text-zinc-50">{userName}</p>
        <p className="text-sm text-zinc-700 dark:text-zinc-300">{roleLabel}</p>
      </div>
      <form action={logOut}>
        <button
          type="submit"
          className={`flex min-h-11 w-full items-center rounded-md px-3 text-base font-medium text-zinc-800 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-zinc-800 ${panelFocusRing}`}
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
      <aside className="hidden w-64 shrink-0 flex-col justify-between gap-6 border-r border-zinc-300 bg-zinc-50 p-4 md:sticky md:top-0 md:flex md:h-dvh dark:border-zinc-700 dark:bg-zinc-950">
        <nav aria-label="Panel menüsü" className="flex flex-col gap-4">
          <p className="px-3 text-lg font-semibold text-zinc-900 dark:text-zinc-50">Patientside</p>
          <NavLinks items={items} pathname={pathname} />
        </nav>
        <UserFooter userName={userName} roleLabel={roleLabel} />
      </aside>

      {/* Mobile: top bar with a menu button that opens a drawer. */}
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-zinc-300 bg-zinc-50 px-4 md:hidden dark:border-zinc-700 dark:bg-zinc-950">
        <p className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">Patientside</p>
        <button
          ref={menuButtonRef}
          type="button"
          aria-expanded={open}
          aria-controls="panel-drawer"
          onClick={() => setOpen((v) => !v)}
          className={`inline-flex min-h-11 items-center rounded-md border border-zinc-500 px-4 text-base font-medium text-zinc-900 hover:bg-zinc-200 dark:text-zinc-100 dark:hover:bg-zinc-800 ${panelFocusRing}`}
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
          className={`absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col justify-between gap-6 overflow-y-auto bg-zinc-50 p-4 transition-transform duration-200 ease-out motion-reduce:transition-none dark:bg-zinc-950 ${open ? "translate-x-0" : "-translate-x-full"}`}
        >
          <nav aria-label="Panel menüsü" className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <p className="px-3 text-lg font-semibold text-zinc-900 dark:text-zinc-50">Patientside</p>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => close(true)}
                className={`inline-flex min-h-11 items-center rounded-md px-3 text-base font-medium text-zinc-900 hover:bg-zinc-200 dark:text-zinc-100 dark:hover:bg-zinc-800 ${panelFocusRing}`}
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
