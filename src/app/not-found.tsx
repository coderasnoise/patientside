import Link from "next/link";
import { BrandSymbol, Logo } from "@/components/site/brand";
import { primaryCta } from "@/components/site/ui";
import { pageTitle } from "@/lib/site/config";

export const metadata = { title: pageTitle("Page not found"), robots: { index: false, follow: false } };

export default function NotFound() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="px-4 pt-6 sm:px-6">
        <Link href="/" className="inline-flex min-h-11 items-center">
          <Logo className="h-7 w-auto" />
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-6 px-4 py-24 text-center">
        <BrandSymbol className="size-16 text-blue-900" />
        <p className="caption-3 text-gold-700">Error 404</p>
        <h1 className="heading-4 text-balance text-blue-900">We could not find that page</h1>
        <p className="text-pretty text-lg text-blue-900/70">The link may be old, or the page may have moved.</p>
        <Link href="/" className={primaryCta}>
          Back to home
        </Link>
      </main>
    </div>
  );
}
