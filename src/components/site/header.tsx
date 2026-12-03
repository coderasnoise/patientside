import Link from "next/link";
import { SITE_NAME } from "@/lib/site/config";

const navLink =
  "inline-flex min-h-11 items-center rounded-md px-2 text-base font-medium text-zinc-800 hover:text-zinc-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 dark:text-zinc-200 dark:hover:text-white";

export function SiteHeader() {
  return (
    <header className="border-b border-zinc-200 dark:border-zinc-800">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-4 px-4 py-2">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-md text-lg font-semibold text-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 dark:text-zinc-50"
        >
          {SITE_NAME}
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1">
          <Link href="/packages" className={navLink}>
            Packages
          </Link>
          <Link href="/faq" className={navLink}>
            FAQ
          </Link>
          <Link href="/login" className={navLink}>
            Log in
          </Link>
        </nav>
      </div>
    </header>
  );
}
