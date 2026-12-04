import Link from "next/link";
import { CookieSettingsButton } from "@/components/consent/cookie-consent";
import { listPosts } from "@/lib/blog";
import { companyLines, NON_MEDICAL_DISCLAIMER, readCompanyInfo, SITE_NAME, SITE_TAGLINE } from "@/lib/site/config";

const footLink =
  "inline-flex min-h-11 items-center rounded-md text-sm text-blue-900/70 transition-colors duration-300 ease-brand hover:text-blue-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2";

// The blog link appears once there is a post to read (in production: a published one).
function siteLinks(hasPosts: boolean) {
  return [
    { href: "/#how-it-works", label: "How it works" },
    { href: "/packages", label: "Packages" },
    { href: "/faq", label: "FAQ" },
    ...(hasPosts ? [{ href: "/blog", label: "Blog" }] : []),
    { href: "/login", label: "Log in" },
  ];
}

const LEGAL_LINKS = [
  { href: "/p/terms", label: "Terms" },
  { href: "/p/privacy", label: "Privacy" },
  { href: "/p/cookies", label: "Cookies" },
  { href: "/p/distance-sales", label: "Distance sales" },
] as const;

export function SiteFooter() {
  const lines = companyLines(readCompanyInfo());
  const links = siteLinks(listPosts().length > 0);
  return (
    <footer className="relative mt-24 overflow-hidden border-t border-blue-900/10 bg-white text-blue-900">
      <div className="relative mx-auto grid w-full max-w-6xl gap-12 px-4 py-16 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="flex flex-col gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-descriptor.svg" alt={SITE_NAME} width={616} height={100} className="h-10 w-auto self-start" />
          <p className="max-w-xs text-pretty text-sm text-blue-900/70">{SITE_TAGLINE}.</p>
        </div>
        <nav aria-label="Footer" className="contents">
          <div className="flex flex-col gap-2">
            <p className="caption-3 text-gold-700">Site</p>
            <ul>
              {links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className={footLink}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col gap-2">
            <p className="caption-3 text-gold-700">Legal</p>
            <ul>
              {LEGAL_LINKS.map((l) => (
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
          </div>
        </nav>
      </div>
      <div className="relative border-t border-blue-900/10">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 sm:px-6">
          {lines.length > 0 ? (
            <dl className="flex flex-col gap-1 text-sm text-blue-900/70">
              {lines.map((l) => (
                <div key={l.label} className="flex flex-wrap gap-x-2">
                  <dt className="font-medium text-blue-900">{l.label}:</dt>
                  <dd>
                    {l.href ? (
                      <a href={l.href} className="underline underline-offset-2 hover:text-blue-900">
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
          <div className="flex flex-col gap-1 text-sm text-blue-900/70 sm:flex-row sm:justify-between">
            <p>{NON_MEDICAL_DISCLAIMER}</p>
            <p>&copy; {SITE_NAME}</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
