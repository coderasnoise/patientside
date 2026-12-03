import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The panel layout does NOT check the second factor (so /panel/guvenlik can render at aal1). Safety therefore
// rests on every panel page calling requireStaff()/requireAdmin(). This test fails when a page forgets.
function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return pages(full);
    return name === "page.tsx" ? [full] : [];
  });
}

describe("panel pages enforce staff access (and so the second factor)", () => {
  const root = join(process.cwd(), "src/app/panel");
  for (const file of pages(root)) {
    it(file.slice(root.length), () => {
      expect(readFileSync(file, "utf8")).toMatch(/require(Staff|Admin)\(/);
    });
  }
});
