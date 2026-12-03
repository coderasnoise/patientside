import Link from "next/link";
import { CookieSettingsButton } from "@/components/consent/cookie-consent";
import { companyLines, NON_MEDICAL_DISCLAIMER, readCompanyInfo, SITE_NAME } from "@/lib/site/config";

const footLink =
  "inline-flex min-h-11 items-center rounded-md text-sm text-zinc-800 underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 dark:text-zinc-200";

const LINKS = [
  { href: "/faq", label: "FAQ" },
  { href: "/p/terms", label: "Terms" },
  { href: "/p/privacy", label: "Privacy" },
  { href: "/p/cookies", label: "Cookies" },
  { href: "/p/distance-sales", label: "Distance sales" },
] as const;

export function SiteFooter() {
  const lines = companyLines(readCompanyInfo());
  return (
    <footer className="mt-12 border-t border-zinc-200 dark:border-zinc-800">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-8">
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-4">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={footLink}>
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              <CookieSettingsButton className={footLink} />
            </li>
          </ul>
        </nav>
        {lines.length > 0 ? (
          <dl className="flex flex-col gap-1 text-sm text-zinc-700 dark:text-zinc-300">
            {lines.map((l) => (
              <div key={l.label} className="flex flex-wrap gap-x-2">
                <dt className="font-medium">{l.label}:</dt>
                <dd>
                  {l.href ? (
                    <a href={l.href} className="underline underline-offset-2">
                      {l.value}
                    </a>
                  ) : (
                    l.value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        <p className="text-sm text-zinc-700 dark:text-zinc-300">{NON_MEDICAL_DISCLAIMER}</p>
        <p className="text-sm text-zinc-700 dark:text-zinc-300">&copy; {SITE_NAME}</p>
      </div>
    </footer>
  );
}
