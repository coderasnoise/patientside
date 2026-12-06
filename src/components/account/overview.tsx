import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, CalendarBlank, Clock, Receipt, ShieldCheck, Star } from "@phosphor-icons/react/ssr";
import { ReviewForm } from "@/components/account/review-form";
import { buttonClass, linkClass, secondaryButtonClass } from "@/components/auth/ui";
import { CurrencySwitcher, checkoutHref } from "@/components/packages/package-list";
import { Logo } from "@/components/site/brand";
import { focusRing } from "@/components/site/ui";
import {
  daysLeftText,
  formatAccountDate,
  patientPaymentStatus,
  sortPeriodsNewestFirst,
  type AccessSummary,
  type AccountPayment,
  type AccountPeriod,
  type PaymentTone,
} from "@/lib/account/overview";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import {
  ownReviewStatusText,
  sortReviewsNewestFirst,
  type OwnReview,
  type ReviewablePeriod,
} from "@/lib/reviews/eligibility";
import type { PackageInfo } from "@/lib/packages/mapping";

const card = "rounded-3xl border border-blue-900/10 bg-white p-6 sm:p-8";
const sectionTitle = "heading-6 text-balance text-blue-900";
const muted = "text-sm text-blue-900/70";

// Page chrome for the signed-in patient: logo, a link back to the public packages and log out.
export function AccountShell({ children, logOut }: { children: ReactNode; logOut: () => Promise<void> }) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-blue-900/10 bg-paper/80">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className={`inline-flex min-h-11 items-center rounded-md ${focusRing}`}>
            <Logo className="h-7 w-auto" />
          </Link>
          <form action={logOut}>
            <button
              type="submit"
              className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold text-blue-900/80 transition-colors duration-300 ease-brand hover:bg-blue-900/5 hover:text-blue-900 ${focusRing}`}
            >
              Log out
            </button>
          </form>
        </div>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 pb-16 pt-10 sm:gap-10 sm:px-6 sm:pt-14">
        {children}
      </main>
    </div>
  );
}

export function AccountIntro({ email }: { email: string }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="caption-3 text-gold-700">Your account</p>
      <h1 className="heading-4 text-balance text-blue-900 sm:heading-3">Your package and payments</h1>
      <p className="text-base text-blue-900/75">
        Signed in as <strong className="break-all font-semibold text-blue-900">{email}</strong>
      </p>
    </div>
  );
}

// Navy status card: the one thing the patient comes here for is how long their access lasts.
export function AccessCard({ summary }: { summary: AccessSummary }) {
  if (summary.state !== "active") {
    return (
      <section aria-labelledby="access-heading" className={`${card} flex flex-col gap-4`}>
        <h2 id="access-heading" className={sectionTitle}>
          {summary.state === "ended" ? "Your package has ended" : "You do not have a package yet"}
        </h2>
        <p className="text-base text-blue-900/75">
          {summary.state === "ended"
            ? `Your last package ended on ${formatAccountDate(summary.lastEndedAt)}. You can buy a new one below.`
            : "Choose a package below to get started."}
        </p>
      </section>
    );
  }
  const current = summary.current;
  return (
    <section
      aria-labelledby="access-heading"
      className="relative flex flex-col gap-6 overflow-hidden rounded-3xl bg-blue-900 p-6 text-white sm:p-8"
    >
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-64 rounded-full border border-gold-400/25" />
      <div className="flex flex-col gap-2">
        <p className="caption-3 text-gold-300">{current ? "Active package" : "Starting soon"}</p>
        <h2 id="access-heading" className="heading-5 text-balance text-white sm:heading-4">
          {(current ?? summary.upcoming[0])?.packageName ?? "Your package"}
        </h2>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="flex flex-col gap-1 rounded-2xl bg-white/5 p-4">
          <dt className="flex items-center gap-2 text-sm text-white/70">
            <CalendarBlank aria-hidden className="size-4 text-gold-300" />
            Access until
          </dt>
          <dd className="text-lg font-semibold tabular-nums">{formatAccountDate(summary.accessUntil)}</dd>
        </div>
        <div className="flex flex-col gap-1 rounded-2xl bg-white/5 p-4">
          <dt className="flex items-center gap-2 text-sm text-white/70">
            <Clock aria-hidden className="size-4 text-gold-300" />
            Time left
          </dt>
          <dd className="text-lg font-semibold tabular-nums">{daysLeftText(summary.daysLeft)}</dd>
        </div>
        <div className="col-span-2 flex flex-col gap-1 rounded-2xl bg-white/5 p-4 sm:col-span-1">
          <dt className="flex items-center gap-2 text-sm text-white/70">
            <ShieldCheck aria-hidden className="size-4 text-gold-300" />
            {current ? "Started" : "Starts"}
          </dt>
          <dd className="text-lg font-semibold tabular-nums">
            {formatAccountDate((current ?? summary.upcoming[0])?.startsAt)}
          </dd>
        </div>
      </dl>
      {current && summary.upcoming.length > 0 ? (
        <ul className="flex flex-col gap-2 border-t border-white/10 pt-4 text-sm text-white/80">
          {summary.upcoming.map((p) => (
            <li key={p.id}>
              <span className="font-semibold text-white">{p.packageName ?? "Extra package"}</span> starts on{" "}
              {formatAccountDate(p.startsAt)}, right after your current package.
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function PhoneNotice() {
  return (
    <div role="status" className="flex flex-col gap-3 rounded-3xl border border-gold-400 bg-gold-50 p-6 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-base text-blue-900">Verify your phone number before you buy a package.</p>
      <Link href="/account/phone" className={`${secondaryButtonClass} shrink-0`}>
        Verify phone
      </Link>
    </div>
  );
}

// Extra package cards. Checkout and settle_payment_success already handle an existing patient: a package
// bought while one is still active starts when the active one ends.
export function ExtraPackages({
  packages,
  currency,
  hasActive,
}: {
  packages: PackageInfo[] | null;
  currency: CurrencyCode;
  hasActive: boolean;
}) {
  return (
    <section id="extend" aria-labelledby="extend-heading" className="flex scroll-mt-6 flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 id="extend-heading" className={sectionTitle}>
          {hasActive ? "Add more time" : "Buy a package"}
        </h2>
        {hasActive ? (
          <p className="max-w-[680px] text-pretty text-base text-blue-900/75">
            A package you buy now starts when your current access ends, so you do not lose any days.
          </p>
        ) : null}
      </div>
      <CurrencySwitcher current={currency} basePath="/account" hash="#extend" />
      {packages === null ? (
        <p role="alert" className="rounded-3xl border border-red-700/30 bg-red-50 p-6 text-sm text-red-900">
          We could not load the packages right now. Please try again in a moment.
        </p>
      ) : packages.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-blue-900/20 bg-white/60 p-6 text-base text-blue-900/80">
          No packages are available at the moment. Please check back soon.
        </p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {packages.map((p) => {
            const price = p.prices[currency];
            return (
              <li key={p.id} className="flex">
                <article aria-labelledby={`extra-${p.id}`} className={`${card} flex w-full flex-col gap-5`}>
                  <div className="flex flex-col gap-2">
                    <h3 id={`extra-${p.id}`} className="text-lg font-semibold text-balance text-blue-900">
                      {p.name}
                    </h3>
                    <p className="caption-3 text-gold-700">{p.durationDays} days</p>
                  </div>
                  <div className="mt-auto flex flex-col gap-4 border-t border-blue-900/10 pt-5">
                    {price !== undefined ? (
                      <>
                        <p className="heading-5 tabular-nums text-blue-900">{formatMoney(price, currency)}</p>
                        <Link
                          href={checkoutHref(p.id, currency)}
                          className={buttonClass}
                          aria-label={`${hasActive ? "Add" : "Choose"} ${p.name} in ${currency}`}
                        >
                          {hasActive ? "Add this package" : "Choose"}
                          <ArrowRight aria-hidden className="size-4" />
                        </Link>
                      </>
                    ) : (
                      <p className={muted}>Not available in {currency}. Try another currency above.</p>
                    )}
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function PeriodHistory({ periods, now }: { periods: AccountPeriod[]; now: number }) {
  if (periods.length === 0) return null;
  return (
    <section aria-labelledby="periods-heading" className="flex flex-col gap-4">
      <h2 id="periods-heading" className={sectionTitle}>
        Package history
      </h2>
      <ul className="flex flex-col divide-y divide-blue-900/10 rounded-3xl border border-blue-900/10 bg-white px-6 py-2 sm:px-8">
        {sortPeriodsNewestFirst(periods).map((p) => {
          const ends = new Date(p.endsAt).getTime();
          const starts = new Date(p.startsAt).getTime();
          const state =
            p.status === "active" && ends > now ? (starts > now ? "Upcoming" : "Active") : "Ended";
          return (
            <li key={p.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-col gap-1">
                <p className="break-words text-base font-semibold text-blue-900">{p.packageName ?? "Package"}</p>
                <p className={`${muted} tabular-nums`}>
                  {formatAccountDate(p.startsAt)} to {formatAccountDate(p.endsAt)}
                </p>
              </div>
              <StatusPill tone={state === "Ended" ? "neutral" : state === "Active" ? "paid" : "pending"}>{state}</StatusPill>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const TONES: Record<PaymentTone, string> = {
  paid: "border-emerald-700/20 bg-emerald-50 text-emerald-900",
  pending: "border-gold-400 bg-gold-50 text-gold-800",
  problem: "border-red-700/20 bg-red-50 text-red-900",
  neutral: "border-blue-900/15 bg-blue-50 text-blue-900/80",
};

function StatusPill({ tone, children }: { tone: PaymentTone; children: ReactNode }) {
  return (
    <span className={`inline-flex shrink-0 items-center self-start rounded-full border px-3 py-1 text-xs font-semibold sm:self-auto ${TONES[tone]}`}>
      {children}
    </span>
  );
}

function amount(p: AccountPayment): string {
  return p.currency ? formatMoney(p.amountMinor, p.currency) : (p.amountMinor / 100).toFixed(2);
}

export function PaymentHistory({ payments }: { payments: AccountPayment[] }) {
  return (
    <section aria-labelledby="payments-heading" className="flex flex-col gap-4">
      <h2 id="payments-heading" className={sectionTitle}>
        Payment history
      </h2>
      {payments.length === 0 ? (
        <p className={`${card} flex items-center gap-3 text-base text-blue-900/75`}>
          <Receipt aria-hidden className="size-5 shrink-0 text-gold-600" />
          You have not made any payments yet.
        </p>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-blue-900/10 bg-white">
          {/* Phones: stacked rows. Wider screens: a table with column headers. */}
          <ul className="flex flex-col divide-y divide-blue-900/10 sm:hidden">
            {payments.map((p) => {
              const s = patientPaymentStatus(p.status, p.disputed);
              return (
                <li key={p.id} className="flex flex-col gap-2 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 break-words text-base font-semibold text-blue-900">{p.packageName ?? "Package"}</p>
                    <p className="shrink-0 text-base font-semibold tabular-nums text-blue-900">{amount(p)}</p>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <p className={`${muted} tabular-nums`}>{formatAccountDate(p.paidAt ?? p.createdAt)}</p>
                    <StatusPill tone={s.tone}>{s.label}</StatusPill>
                  </div>
                </li>
              );
            })}
          </ul>
          <table className="hidden w-full text-left sm:table">
            <caption className="sr-only">Your payments, newest first</caption>
            <thead>
              <tr className="border-b border-blue-900/10 text-sm text-blue-900/70">
                <th scope="col" className="px-8 py-4 font-semibold">Date</th>
                <th scope="col" className="px-4 py-4 font-semibold">Package</th>
                <th scope="col" className="px-4 py-4 text-right font-semibold">Amount</th>
                <th scope="col" className="px-8 py-4 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-900/10">
              {payments.map((p) => {
                const s = patientPaymentStatus(p.status, p.disputed);
                return (
                  <tr key={p.id} className="text-base text-blue-900">
                    <td className="whitespace-nowrap px-8 py-4 tabular-nums">{formatAccountDate(p.paidAt ?? p.createdAt)}</td>
                    <td className="break-words px-4 py-4 font-semibold">{p.packageName ?? "Package"}</td>
                    <td className="whitespace-nowrap px-4 py-4 text-right font-semibold tabular-nums">{amount(p)}</td>
                    <td className="px-8 py-4 text-right">
                      <StatusPill tone={s.tone}>{s.label}</StatusPill>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Stars({ rating }: { rating: number }) {
  return (
    <span className="flex gap-0.5 text-gold-500" role="img" aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} aria-hidden weight={i < rating ? "fill" : "regular"} className={`size-5 ${i < rating ? "" : "text-blue-900/25"}`} />
      ))}
    </span>
  );
}

// After a package has ended the patient may leave one review for it (rating + short text). It is shown on the
// public site only after an admin approved it. Hidden while there is nothing to review and no review yet.
export function ReviewSection({ toReview, reviews }: { toReview: ReviewablePeriod | null; reviews: OwnReview[] }) {
  if (!toReview && reviews.length === 0) return null;
  return (
    <section aria-labelledby="review-heading" className="flex flex-col gap-4">
      <h2 id="review-heading" className={sectionTitle}>
        {toReview ? "How was our service?" : "Your reviews"}
      </h2>
      {toReview ? (
        <div className={`${card} flex flex-col gap-6`}>
          <p className="text-lg text-blue-900/80">
            Your package <strong className="font-semibold text-blue-900">{toReview.packageName ?? ""}</strong> ended on{" "}
            {formatAccountDate(toReview.endsAt)}. Your review helps other people decide. It takes one minute.
          </p>
          <ReviewForm key={toReview.id} periodId={toReview.id} />
        </div>
      ) : null}
      {reviews.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {sortReviewsNewestFirst(reviews).map((r) => (
            <li key={r.id} className={`${card} flex flex-col gap-3`}>
              <Stars rating={r.rating} />
              <p className="whitespace-pre-line break-words text-lg text-blue-900">{r.body}</p>
              <p className="text-base text-blue-900/75">{ownReviewStatusText(r.status)}</p>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function AccountSettings() {
  return (
    <section aria-labelledby="settings-heading" className="flex flex-col gap-4 border-t border-blue-900/10 pt-8">
      <h2 id="settings-heading" className={sectionTitle}>
        Account settings
      </h2>
      <p className="text-base text-blue-900/80">
        <Link href="/account/delete" className={linkClass}>
          Delete my account
        </Link>
      </p>
    </section>
  );
}
