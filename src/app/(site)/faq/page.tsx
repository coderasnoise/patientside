import type { Metadata } from "next";
import Link from "next/link";
import { linkClass } from "@/components/auth/ui";
import { buildFaqJsonLd, FAQ_ITEMS, serializeJsonLd } from "@/lib/site/faq";
import { pageTitle } from "@/lib/site/config";

export const metadata: Metadata = {
  title: pageTitle("FAQ"),
  description:
    "Answers about what we do, why we are independent of any clinic, how payment works and what happens to your data.",
  alternates: { canonical: "/faq" },
};

export default function FaqPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildFaqJsonLd(FAQ_ITEMS)) }}
      />
      <h1 className="text-balance text-3xl font-semibold text-zinc-900 dark:text-zinc-50">
        Frequently asked questions
      </h1>
      <div className="flex flex-col gap-3">
        {FAQ_ITEMS.map((item) => (
          <details
            key={item.id}
            id={item.id}
            className="group scroll-mt-4 rounded-lg border border-zinc-300 bg-white open:border-zinc-500 target:border-blue-700 dark:border-zinc-700 dark:bg-zinc-900"
          >
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-lg px-4 py-3 text-lg font-semibold text-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 dark:text-zinc-50 [&::-webkit-details-marker]:hidden">
              <span className="text-balance">{item.question}</span>
              <span aria-hidden="true" className="shrink-0 text-xl transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="text-pretty px-4 pb-4 text-base text-zinc-800 dark:text-zinc-200">{item.answer}</p>
          </details>
        ))}
      </div>
      <p className="text-base text-zinc-800 dark:text-zinc-200">
        Ready?{" "}
        <Link href="/packages" className={linkClass}>
          View packages
        </Link>
      </p>
    </main>
  );
}
