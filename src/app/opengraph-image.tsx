import { OG_SIZE, renderOgImage } from "@/lib/seo/og-image";
import { SITE_NAME } from "@/lib/site/config";

export const alt = `${SITE_NAME}: independent consultancy before you choose a clinic`;
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image() {
  return renderOgImage({ kicker: "Independent patient advisory", title: "Independent guidance before you choose a clinic" });
}
