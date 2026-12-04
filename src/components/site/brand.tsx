import Image from "next/image";
import { SITE_NAME } from "@/lib/site/config";

// Logo concept 5, "The Space Within". The files live in /public/brand; the wordmark is outlined paths.
export function Logo({ reverse = false, className = "h-7 w-auto" }: { reverse?: boolean; className?: string }) {
  return (
    <Image
      src={reverse ? "/brand/logo-reverse.svg" : "/brand/logo.svg"}
      alt={SITE_NAME}
      width={616}
      height={100}
      priority
      unoptimized
      className={className}
    />
  );
}

// The symbol on its own, drawn inline so it can be used as a large decorative motif in any colour.
export function BrandSymbol({
  className,
  frame = "currentColor",
  core = "var(--color-gold-400)",
}: {
  className?: string;
  frame?: string;
  core?: string;
}) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false" className={className}>
      <path d="M0 0H100V100H39V70H80V18H22V100H0Z" fill={frame} />
      <path d="M39 34H63V54H39Z" fill={core} />
    </svg>
  );
}
