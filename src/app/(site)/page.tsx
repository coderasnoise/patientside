import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, use, type ReactNode } from "react";
import { ArrowRight, Check, ChatCircleText, Minus, Plus, X } from "@phosphor-icons/react/ssr";
import { FormMessage } from "@/components/auth/ui";
import { BrandSymbol } from "@/components/site/brand";
import { PackageTeaser, PackageTeaserSkeleton } from "@/components/site/package-teaser";
import { Reveal } from "@/components/site/reveal";
import { HomeReviews } from "@/components/site/reviews";
import { TaglineReveal } from "@/components/site/tagline-reveal";
import { container, eyebrow, focusRing, primaryCta, secondaryCta } from "@/components/site/ui";
import { FAQ_ITEMS } from "@/lib/site/faq";
import { organizationJsonLd, serializeJsonLd, websiteJsonLd } from "@/lib/seo/jsonld";
import { pageOpenGraph } from "@/lib/seo/metadata";
import { siteOrigin } from "@/lib/seo/url";
import { pageTitle, SITE_NAME } from "@/lib/site/config";

const HOME_DESCRIPTION =
  "Paid, independent consultancy for people abroad who are considering a clinic. Not tied to any clinic, no commissions. We tell you what to ask and what to check. No medical advice.";

export const metadata: Metadata = {
  title: { absolute: `${SITE_NAME} | Independent consultancy before you choose a clinic` },
  description: HOME_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: pageOpenGraph({
    title: pageTitle("Independent consultancy before you choose a clinic"),
    description: HOME_DESCRIPTION,
    path: "/",
  }),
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

const PROOF = ["Not tied to any clinic", "No commission from clinics", "WhatsApp within 24 hours of payment"] as const;

const HOME_FAQ = FAQ_ITEMS.slice(0, 5);

function SectionHeading({
  id,
  kicker,
  title,
  intro,
  center,
}: {
  id: string;
  kicker: string;
  title: ReactNode;
  intro?: string;
  center?: boolean;
}) {
  return (
    <div className={`flex max-w-2xl flex-col gap-4 ${center ? "mx-auto items-center text-center" : ""}`}>
      <p className={eyebrow}>{kicker}</p>
      <h2 id={id} className="heading-5 text-balance text-blue-900 sm:heading-3">
        {title}
      </h2>
      {intro ? <p className="body-3 text-pretty text-blue-900/70 sm:text-lg">{intro}</p> : null}
    </div>
  );
}

// Hero illustration built from the brand symbol and the real service steps (no invented content).
function HeroVisual() {
  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-md lg:max-w-none">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] border border-gold-200 bg-gold-100 sm:aspect-square lg:aspect-[4/5]">
        <BrandSymbol
          className="absolute -right-[18%] -top-[12%] w-[95%] text-blue-900/[0.07]"
          core="var(--color-gold-400)"
        />
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 p-4 sm:p-6">
          <div className="flex items-center gap-3 self-start rounded-full bg-white/80 py-2 pl-2 pr-4 text-sm font-medium text-blue-900 shadow-[0_8px_24px_-12px_rgb(16_44_56/0.25)] backdrop-blur-md">
            <span className="inline-flex size-8 items-center justify-center rounded-full bg-gold-400 text-blue-900">
              <ChatCircleText size={18} weight="fill" />
            </span>
            WhatsApp, within 24 hours of payment
          </div>
          <div className="rounded-3xl bg-white p-5 shadow-[0_24px_48px_-24px_rgb(16_44_56/0.3)]">
            <p className="caption-3 text-gold-700">What you get</p>
            <ul className="mt-3 flex flex-col gap-3">
              {GET.slice(0, 3).map((t) => (
                <li key={t} className="flex gap-3 text-sm text-blue-900">
                  <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-gold-100 text-gold-700">
                    <Check size={12} weight="bold" />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home({ searchParams }: { searchParams?: SearchParams }) {
  return (
    <main className="flex flex-1 flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd([organizationJsonLd(siteOrigin()), websiteJsonLd(siteOrigin())]) }}
      />
      <div className={`${container} empty:hidden`}>
        <Suspense fallback={null}>
          <DeletedNotice searchParams={searchParams} />
        </Suspense>
      </div>

      {/* Hero */}
      <section aria-labelledby="hero-title" className={`${container} grid items-center gap-12 pb-16 pt-12 sm:pt-20 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:pb-24`}>
        <div className="flex flex-col items-start gap-6">
          <p className={eyebrow}>Independent patient advisory</p>
          <h1
            id="hero-title"
            className="heading-3 max-w-[680px] text-balance bg-linear-to-r from-blue-900 to-blue-600 bg-clip-text text-transparent sm:heading-2 lg:heading-1"
          >
            Independent guidance before you choose a clinic
          </h1>
          <p className="max-w-[680px] text-pretty text-lg text-blue-900/75">
            {SITE_NAME} is a paid consultancy for people abroad who are considering a clinic. We tell you which
            questions to ask and what to check, so that you can decide for yourself.
          </p>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link href="/packages" className={`group ${primaryCta}`}>
              View packages
              <ArrowRight size={18} weight="bold" className="transition-transform duration-300 ease-brand group-hover:translate-x-0.5" />
            </Link>
            <a href="#how-it-works" className={secondaryCta}>
              How it works
            </a>
          </div>
          <ul className="flex flex-col gap-2 pt-2 sm:flex-row sm:flex-wrap sm:gap-x-6">
            {PROOF.map((p) => (
              <li key={p} className="flex items-center gap-2 text-sm font-medium text-blue-900/80">
                <Check size={16} weight="bold" className="text-gold-600" aria-hidden="true" />
                {p}
              </li>
            ))}
          </ul>
        </div>
        <HeroVisual />
      </section>

      {/* Tagline reveal */}
      <section aria-label="Why we are independent" className="border-y border-blue-900/10 bg-white">
        <div className={`${container} py-24 sm:py-32`}>
          <TaglineReveal
            className="heading-5 mx-auto max-w-[880px] text-balance sm:heading-3 lg:heading-2"
            lines={[
              "We are not tied to any clinic and take no commission.",
              "Our only interest is that you ask the right questions.",
            ]}
          />
        </div>
      </section>

      {/* How it works */}
      <section aria-labelledby="how-it-works-title" id="how-it-works" className={`${container} scroll-mt-28 py-24`}>
        <Reveal>
          <SectionHeading id="how-it-works-title" kicker="How it works" title="Four steps, from sign up to your checklist" />
        </Reveal>
        <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <Reveal
              as="li"
              key={s.title}
              delay={i * 80}
              className="group relative flex flex-col gap-3 rounded-3xl border border-blue-900/10 bg-white p-6 transition-transform duration-500 ease-brand hover:-translate-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="caption-3 text-gold-700">Step {i + 1}</span>
                <span aria-hidden="true" className="text-4xl font-semibold text-blue-900/10">
                  0{i + 1}
                </span>
              </div>
              <h3 className="text-lg font-semibold text-blue-900">{s.title}</h3>
              <p className="text-base text-pretty text-blue-900/70">{s.text}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* What you get / what we never do */}
      <section aria-labelledby="promise-title" className={`${container} py-12 sm:py-24`}>
        <Reveal>
          <SectionHeading
            id="promise-title"
            kicker="Our position"
            title="What you get, and what we never do"
            intro="Our income comes only from the consulting fee you pay us."
          />
        </Reveal>
        <div className="mt-12 grid gap-4 lg:grid-cols-2">
          <Reveal className="flex flex-col gap-6 rounded-3xl border border-blue-900/10 bg-white p-6 sm:p-10">
            <h3 className="heading-6 text-blue-900">What you get</h3>
            <ul className="flex flex-col gap-4">
              {GET.map((t) => (
                <li key={t} className="flex gap-3 text-base text-blue-900/85">
                  <span aria-hidden="true" className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-gold-100 text-gold-700">
                    <Check size={14} weight="bold" />
                  </span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={100} className="relative flex flex-col gap-6 overflow-hidden rounded-3xl border border-blue-100 bg-blue-50 p-6 text-blue-900 sm:p-10">
            <BrandSymbol className="pointer-events-none absolute -bottom-16 -right-16 size-64 text-blue-900/[0.04]" core="rgb(201 177 131 / 0.35)" />
            <h3 className="heading-6 relative">What we never do</h3>
            <ul className="relative flex flex-col gap-4">
              {NEVER.map((t) => (
                <li key={t} className="flex gap-3 text-base text-blue-900/85">
                  <span aria-hidden="true" className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                    <X size={14} weight="bold" />
                  </span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* Reviews (approved in the panel; the section is hidden while there are none) */}
      <Suspense fallback={null}>
        <HomeReviews />
      </Suspense>

      {/* Packages */}
      <section aria-labelledby="packages-title" id="packages" className={`${container} scroll-mt-28 py-12 sm:py-24`}>
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <Reveal>
            <SectionHeading
              id="packages-title"
              kicker="Packages"
              title="Packages and prices"
              intro="Prices are shown in your suggested currency. The service starts immediately after payment and payments are non-refundable."
            />
          </Reveal>
          <Link href="/packages" className={`group shrink-0 self-start md:self-auto ${secondaryCta}`}>
            See all packages and choose a currency
          </Link>
        </div>
        <div className="mt-12">
          <Suspense fallback={<PackageTeaserSkeleton />}>
            <PackageTeaser />
          </Suspense>
        </div>
      </section>

      {/* FAQ */}
      <section aria-labelledby="faq-title" className={`${container} grid gap-12 py-12 sm:py-24 lg:grid-cols-[1fr_1.5fr]`}>
        <Reveal className="flex flex-col items-start gap-6">
          <SectionHeading
            id="faq-title"
            kicker="Questions"
            title="Before you decide"
            intro="What exactly we do, whether we are paid by clinics, how payment works and what happens to your data."
          />
          <Link href="/faq" className={secondaryCta}>
            Read the FAQ
          </Link>
        </Reveal>
        <div className="flex flex-col gap-3">
          {HOME_FAQ.map((item) => (
            <details
              key={item.id}
              className="group rounded-3xl border border-blue-900/10 bg-white transition-colors duration-300 ease-brand open:border-blue-900/20"
            >
              <summary className={`flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-3xl px-6 py-4 text-base font-semibold text-blue-900 [&::-webkit-details-marker]:hidden ${focusRing}`}>
                <span className="text-balance">{item.question}</span>
                <span aria-hidden="true" className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-blue-900/5 text-blue-900">
                  <Plus size={16} weight="bold" className="group-open:hidden" />
                  <Minus size={16} weight="bold" className="hidden group-open:block" />
                </span>
              </summary>
              <p className="text-pretty px-6 pb-6 text-base text-blue-900/75">{item.answer}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Final call to action */}
      <section aria-labelledby="final-title" className={`${container} pt-12`}>
        <Reveal className="relative overflow-hidden rounded-[2rem] border border-gold-200 bg-gold-100 px-6 py-16 text-center sm:px-12 sm:py-24">
          <BrandSymbol className="pointer-events-none absolute -left-20 -top-20 size-80 text-blue-900/[0.05]" core="rgb(201 177 131 / 0.5)" />
          <BrandSymbol className="pointer-events-none absolute -bottom-24 -right-12 size-72 text-blue-900/[0.05]" core="rgb(201 177 131 / 0.5)" />
          <div className="relative mx-auto flex max-w-2xl flex-col items-center gap-6">
            <h2 id="final-title" className="heading-4 text-balance text-blue-900 sm:heading-2">
              Ready to prepare before you choose a clinic?
            </h2>
            <p className="text-pretty text-lg text-blue-900/75">
              We message you on WhatsApp within 24 hours of payment, on any day.
            </p>
            <Link href="/packages" className={`group ${primaryCta}`}>
              View packages
              <ArrowRight size={18} weight="bold" className="transition-transform duration-300 ease-brand group-hover:translate-x-0.5" />
            </Link>
          </div>
        </Reveal>
      </section>
    </main>
  );
}
