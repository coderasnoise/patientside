import type { Metadata, Viewport } from "next";
import { Geist_Mono, Manrope } from "next/font/google";
import { CookieBanner } from "@/components/consent/cookie-consent";
import { siteOrigin } from "@/lib/seo/url";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site/config";
import "./globals.css";

// One typeface for the whole product. latin-ext carries the Turkish letters used in the staff panel.
const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "latin-ext"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Site-wide defaults. metadataBase turns the relative canonical and Open Graph URLs of every page into
// absolute ones. Pages override title, description, canonical and Open Graph as needed.
export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: SITE_NAME,
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: { siteName: SITE_NAME, type: "website", locale: "en_GB" },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  themeColor: "#faf7f1",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <CookieBanner />
      </body>
    </html>
  );
}
