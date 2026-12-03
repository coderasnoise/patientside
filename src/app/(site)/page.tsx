import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, use, type ReactNode } from "react";
import { FormMessage, linkClass } from "@/components/auth/ui";
import { PackageTeaser } from "@/components/site/package-teaser";
import { pageTitle, SITE_NAME } from "@/lib/site/config";

export const metadata: Metadata = {
  title: { absolute: `${SITE_NAME} | Independent consultancy before you choose a clinic` },
  description:
    "Paid, independent consultancy for people abroad who are considering a clinic. Not tied to any clinic, no commissions. We tell you what to ask and what to check. No medical advice.",
  alternates: { canonical: "/" },
  openGraph: { title: pageTitle("Independent consultancy before you choose a clinic"), type: "website" },
};

type SearchParams = Promise<{ account?: string | string[] }>;

// Shown after /account/delete redirects here. Without searchParams (static render) nothing is shown.
function DeletedNotice({ searchParams }: { searchParams?: SearchParams }) {
  const params = searchParams ? use(searchParams) : undefined;
  if (params?.account !== "deleted") return null;
  return (
    <FormMessage kind="info">
      Your account and personal details have been deleted. Payment records are kept for accounting.
    </FormMessage>
  );
}

const primaryCta =
  "inline-flex min-h-12 items-center justify-center rounded-md bg-blue-700 px-6 py-3 text-lg font-semibold text-white hover:bg-blue-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-950";
const secondaryCta =
  "inline-flex min-h-12 items-center justify-center rounded-md border border-zinc-400 px-6 py-3 text-lg font-medium text-zinc-900 hover:bg-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:border-zinc-500 dark:text-zinc-50 dark:hover:bg-zinc-800 dark:focus-visible:ring-offset-zinc-950";

const STEPS = [
  { title: "Create your account", text: "Sign up and verify your phone number." },
  { title: "Choose a package and pay", text: "Pick a package and pay by card in GBP, EUR or TRY." },
  { title: "We message you on WhatsApp", text: "Within 24 hours of payment, any day of the week." },
  { title: "Get your questions and checklist", text: "What to ask the clinic and what to check before you decide." },
] as const;

const GET = [
  "Someone who listens to your concerns before you commit to a clinic.",
  "The questions to ask the clinic.",
  "A checklist of what to check.",
  "In packages that include a lawyer, an introduction to a lawyer.",
] as const;

const NEVER = [
  "We are not tied to any clinic.",
  "We take no commission or referral fee from any clinic.",
  "We do not recommend a clinic.",
  "We do not give medical or treatment advice.",
  "We do not promise outcomes.",
] as const;

function Section({
  id,
  title,
  children,
  intro,
}: {
  id?: string;
  title: string;
  intro?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={id ? `${id}-title` : undefined}
      className="mx-auto flex w-full max-w-5xl scroll-mt-4 flex-col gap-6 px-4 py-12"
    >
      <div className="flex max-w-2xl flex-col gap-2">
        <h2
          id={id ? `${id}-title` : undefined}
          className="text-balance text-2xl font-semibold text-zinc-900 sm:text-3xl dark:text-zinc-50"
        >
          {title}
        </h2>
        {intro ? <p className="text-pretty text-base text-zinc-700 dark:text-zinc-300">{intro}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Tick({ no }: { no?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
        no
          ? "bg-zinc-200 text-zinc-900 dark:bg-zinc-700 dark:text-zinc-50"
          : "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200"
      }`}
    >
      {no ? "✕" : "✓"}
    </span>
  );
}

export default function Home({ searchParams }: { searchParams?: SearchParams }) {
  return (
    <main className="flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-5xl px-4 pt-6">
        <Suspense fallback={null}>
          <DeletedNotice searchParams={searchParams} />
        </Suspense>
      </div>

      <section aria-labelledby="hero-title" className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-12 sm:py-20">
        <h1
          id="hero-title"
          className="max-w-[680px] text-balance text-4xl font-semibold text-zinc-900 sm:text-5xl dark:text-zinc-50"
        >
          Independent guidance before you choose a clinic
        </h1>
        <p className="max-w-[680px] text-pretty text-lg text-zinc-700 dark:text-zinc-300">
          {SITE_NAME} is a paid consultancy for people abroad who are considering a clinic. We are not tied to any
          clinic and take no commission, so our only interest is that you ask the right questions.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href="/packages" className={primaryCta}>
            View packages
          </Link>
          <a href="#how-it-works" className={secondaryCta}>
            How it works
          </a>
        </div>
      </section>

      <Section id="how-it-works" title="How it works">
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li
              key={s.title}
              className="flex flex-col gap-2 rounded-lg border border-zinc-300 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-900"
            >
              <span className="text-sm font-semibold text-blue-800 dark:text-blue-300">Step {i + 1}</span>
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">{s.title}</h3>
              <p className="text-base text-zinc-700 dark:text-zinc-300">{s.text}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="What you get">
        <ul className="flex max-w-2xl flex-col gap-3">
          {GET.map((t) => (
            <li key={t} className="flex gap-3 text-base text-zinc-800 dark:text-zinc-200">
              <Tick />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="What we never do" intro="Our income comes only from the consulting fee you pay us.">
        <ul className="flex max-w-2xl flex-col gap-3">
          {NEVER.map((t) => (
            <li key={t} className="flex gap-3 text-base text-zinc-800 dark:text-zinc-200">
              <Tick no />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        id="packages"
        title="Packages"
        intro="Prices are shown in your suggested currency. The service starts immediately after payment and payments are non-refundable."
      >
        <Suspense fallback={<p className="text-base text-zinc-700 dark:text-zinc-300">Loading packages...</p>}>
          <PackageTeaser />
        </Suspense>
        <p>
          <Link href="/packages" className={linkClass}>
            See all packages and choose a currency
          </Link>
        </p>
      </Section>

      <Section title="Questions">
        <p className="max-w-2xl text-base text-zinc-700 dark:text-zinc-300">
          What exactly we do, whether we are paid by clinics, how payment works and what happens to your data.
        </p>
        <p>
          <Link href="/faq" className={linkClass}>
            Read the FAQ
          </Link>
        </p>
      </Section>

      <section
        aria-labelledby="final-title"
        className="mx-auto flex w-full max-w-5xl flex-col items-start gap-4 px-4 py-12"
      >
        <h2 id="final-title" className="max-w-2xl text-balance text-2xl font-semibold text-zinc-900 sm:text-3xl dark:text-zinc-50">
          Ready to prepare before you choose a clinic?
        </h2>
        <Link href="/packages" className={primaryCta}>
          View packages
        </Link>
      </section>
    </main>
  );
}
