import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/site/config";

export const OG_SIZE = { width: 1200, height: 630 };

// The shared 1200x630 social card: paper background, navy title, gold brand symbol. Uses the default
// next/og font (no font file is fetched at build time).
// The real wordmark (outlined paths), read once per process.
let logo: Promise<string> | undefined;
function logoDataUrl(): Promise<string> {
  logo ??= readFile(join(process.cwd(), "public/brand/logo.svg")).then(
    (svg) => `data:image/svg+xml;base64,${svg.toString("base64")}`,
  );
  return logo;
}

export async function renderOgImage({ kicker, title }: { kicker: string; title: string }): Promise<ImageResponse> {
  const long = title.length > 60;
  const logoSrc = await logoDataUrl();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#faf7f1",
          color: "#102c38",
          position: "relative",
        }}
      >
        {/* Brand symbol, large and faint in the bottom corner (same paths as components/site/brand.tsx). */}
        <svg
          width="360"
          height="360"
          viewBox="0 0 100 100"
          style={{ position: "absolute", right: -40, bottom: -120, opacity: 0.06 }}
        >
          <path d="M0 0H100V100H39V70H80V18H22V100H0Z" fill="#102c38" />
          <path d="M39 34H63V54H39Z" fill="#c9b183" />
        </svg>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoSrc} width={308} height={50} alt={SITE_NAME} />
        <div style={{ display: "flex", flexDirection: "column", gap: 24, maxWidth: 1000 }}>
          <div
            style={{
              fontSize: 24,
              fontWeight: 700,
              letterSpacing: 3,
              textTransform: "uppercase",
              color: "#765f39",
            }}
          >
            {kicker}
          </div>
          <div style={{ fontSize: long ? 56 : 68, fontWeight: 700, lineHeight: 1.1, letterSpacing: -1.5 }}>
            {title}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 26, color: "rgba(16,44,56,0.7)" }}>
          <div style={{ width: 48, height: 6, borderRadius: 3, background: "#c9b183" }} />
          {SITE_TAGLINE}
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
