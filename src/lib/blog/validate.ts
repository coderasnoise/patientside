import { isValidSlug } from "@/lib/content/validation";
import type { BlogPost } from "./types";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// Every problem with the post list, as readable sentences. Empty means the list is valid. A test runs this
// over the real posts, so a broken post fails CI instead of reaching the site.
export function validatePosts(posts: readonly BlogPost[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const p of posts) {
    const name = p.slug || "(no slug)";
    if (!isValidSlug(p.slug)) errors.push(`${name}: slug must be lowercase words joined by single hyphens`);
    if (seen.has(p.slug)) errors.push(`${name}: slug is used twice`);
    seen.add(p.slug);
    if (p.title.trim().length < 10 || p.title.length > 90) errors.push(`${name}: title must be 10 to 90 characters`);
    if (p.description.trim().length < 50 || p.description.length > 160) {
      errors.push(`${name}: description must be 50 to 160 characters`);
    }
    if (!isIsoDate(p.publishedAt)) errors.push(`${name}: publishedAt must be a date like 2027-01-31`);
    if (p.updatedAt !== undefined) {
      if (!isIsoDate(p.updatedAt)) errors.push(`${name}: updatedAt must be a date like 2027-01-31`);
      else if (isIsoDate(p.publishedAt) && p.updatedAt < p.publishedAt) {
        errors.push(`${name}: updatedAt is before publishedAt`);
      }
    }
    if (p.body.trim() === "") errors.push(`${name}: body is empty`);
  }
  return errors;
}
