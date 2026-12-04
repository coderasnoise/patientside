import type { Metadata } from "next";
import Link from "next/link";
import { Minus, Plus } from "@phosphor-icons/react/ssr";
import { PageIntro } from "@/components/site/page-intro";
import { primaryCta } from "@/components/site/ui";
import { buildFaqJsonLd, FAQ_ITEMS, serializeJsonLd } from "@/lib/site/faq";
import { pageOpenGraph } from "@/lib/seo/metadata";
import { pageTitle } from "@/lib/site/config";

const DESCRIPTION =
  "Answers about what we do, why we are independent of any clinic, how payment works and what happens to your data.";

export const metadata: Metadata = {
  title: pageTitle("FAQ"),
  description: DESCRIPTION,
  alternates: { canonical: "/faq" },
  openGraph: pageOpenGraph({ title: pageTitle("FAQ"), description: DESCRIPTION, path: "/faq" }),
};

export default function FaqPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-12 px-4 pb-12 pt-12 sm:px-6 sm:pt-20">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildFaqJsonLd(FAQ_ITEMS)) }}
      />
      <PageIntro kicker="FAQ" title="Frequently asked questions" />
      <div className="flex flex-col gap-3">
        {FAQ_ITEMS.map((item) => (
          <details
            key={item.id}
            id={item.id}
            className="group scroll-mt-28 rounded-3xl border border-blue-900/10 bg-white transition-colors duration-300 ease-brand open:border-blue-900/20 target:border-gold-400"
          >
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-3xl px-6 py-4 text-lg font-semibold text-blue-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 [&::-webkit-details-marker]:hidden">
              <span className="text-balance">{item.question}</span>
              <span aria-hidden="true" className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-blue-900/5">
                <Plus size={16} weight="bold" className="group-open:hidden" />
                <Minus size={16} weight="bold" className="hidden group-open:block" />
              </span>
            </summary>
            <p className="text-pretty px-6 pb-6 text-base text-blue-900/75">{item.answer}</p>
          </details>
        ))}
      </div>
      <div className="flex flex-col items-start gap-4 rounded-3xl border border-gold-200 bg-gold-100 p-6 text-blue-900 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <p className="heading-6">Ready to prepare?</p>
        <Link href="/packages" className={primaryCta}>
          View packages
        </Link>
      </div>
    </main>
  );
}
