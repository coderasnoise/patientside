// Handbook search. Runs over the articles the signed-in staff member may read (RLS already filtered them), so
// the rules live here and are unit tested:
//   * case and Turkish letters are folded: "odeme" finds "Ödeme", "IADE" finds "iade", "sikayet" finds "şikâyet"
//   * every word of the query must appear somewhere in the article (title, section, summary or text)
//   * title hits rank above section and summary hits, which rank above text hits
//   * the result carries a short excerpt of the text around the first hit, split into marked / unmarked parts

export const MAX_QUERY_LENGTH = 100;
const MAX_TERMS = 8;
const SNIPPET_RADIUS = 80;

export type SearchableArticle = {
  slug: string;
  title: string;
  category: string;
  summary: string;
  body: string;
};

export type SnippetPart = { text: string; hit: boolean };
export type SearchHit<T extends SearchableArticle> = { article: T; score: number; snippet: SnippetPart[] };

const TR_ASCII: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };

function foldChar(c: string): string {
  const lower = c.toLocaleLowerCase("tr");
  const mapped = TR_ASCII[lower] ?? lower;
  const stripped = mapped.normalize("NFD").replace(/\p{M}/gu, "");
  // Keep exactly one UTF-16 unit per input unit so positions in the folded text match the original.
  return stripped.length === 1 ? stripped : c;
}

// Length-preserving fold (lower case, Turkish letters to ASCII, accents removed).
export function fold(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) out += foldChar(text[i]);
  return out;
}

export function normalizeQuery(raw: unknown): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_QUERY_LENGTH)
    .trim();
}

export function queryTerms(query: string): string[] {
  const seen = new Set<string>();
  for (const t of fold(normalizeQuery(query)).split(" ")) {
    if (t !== "") seen.add(t);
  }
  return [...seen].slice(0, MAX_TERMS);
}

// The article text without the formatting marks, so excerpts read as plain sentences.
export function plainText(body: string): string {
  return body
    .replace(/\r\n?/g, "\n")
    .replace(/^#{2,3} /gm, "")
    .replace(/^- /gm, "")
    .replace(/\*\*/g, "")
    .replace(/\[([^\]\n]*)\]\([^)\s]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function count(haystack: string, needle: string): number {
  let n = 0;
  let i = haystack.indexOf(needle);
  while (i !== -1 && n < 20) {
    n++;
    i = haystack.indexOf(needle, i + needle.length);
  }
  return n;
}

function snippetFor(text: string, terms: string[], fallback: string): SnippetPart[] {
  const folded = fold(text);
  let first = -1;
  for (const t of terms) {
    const i = folded.indexOf(t);
    if (i !== -1 && (first === -1 || i < first)) first = i;
  }
  if (first === -1) {
    const short = fallback || text;
    return short ? [{ text: short.length > SNIPPET_RADIUS * 2 ? `${short.slice(0, SNIPPET_RADIUS * 2).trimEnd()}…` : short, hit: false }] : [];
  }
  let start = Math.max(0, first - SNIPPET_RADIUS);
  let end = Math.min(text.length, first + SNIPPET_RADIUS * 2);
  // Do not cut words in half.
  if (start > 0) {
    const space = text.indexOf(" ", start);
    if (space !== -1 && space < first) start = space + 1;
  }
  if (end < text.length) {
    const space = text.lastIndexOf(" ", end);
    if (space > first) end = space;
  }
  const window = text.slice(start, end);
  const foldedWindow = folded.slice(start, end);

  // Mark every term occurrence inside the window (overlaps merged).
  const marks: boolean[] = new Array(window.length).fill(false);
  for (const t of terms) {
    let i = foldedWindow.indexOf(t);
    while (i !== -1) {
      for (let k = i; k < i + t.length; k++) marks[k] = true;
      i = foldedWindow.indexOf(t, i + t.length);
    }
  }
  const parts: SnippetPart[] = [];
  for (let i = 0; i < window.length; i++) {
    const last = parts[parts.length - 1];
    if (last && last.hit === marks[i]) last.text += window[i];
    else parts.push({ text: window[i], hit: marks[i] });
  }
  if (start > 0) parts.unshift({ text: "…", hit: false });
  if (end < text.length) parts.push({ text: "…", hit: false });
  return parts;
}

export function searchArticles<T extends SearchableArticle>(articles: T[], query: string): SearchHit<T>[] {
  const terms = queryTerms(query);
  if (terms.length === 0) return [];
  const hits: SearchHit<T>[] = [];
  for (const article of articles) {
    const title = fold(article.title);
    const category = fold(article.category);
    const summary = fold(article.summary);
    const text = plainText(article.body);
    const body = fold(text);
    let score = 0;
    let all = true;
    for (const t of terms) {
      const s =
        (title.includes(t) ? 10 : 0) +
        (category.includes(t) ? 4 : 0) +
        (summary.includes(t) ? 3 : 0) +
        Math.min(count(body, t), 5);
      if (s === 0) {
        all = false;
        break;
      }
      score += s;
    }
    if (!all) continue;
    if (title === terms.join(" ")) score += 20;
    hits.push({ article, score, snippet: snippetFor(text, terms, article.summary) });
  }
  return hits.sort((a, b) => b.score - a.score || a.article.title.localeCompare(b.article.title, "tr"));
}

// Articles grouped by section for the list without a query. Sections and titles in Turkish alphabetical order.
export function groupByCategory<T extends { category: string; title: string }>(articles: T[]): { category: string; articles: T[] }[] {
  const map = new Map<string, T[]>();
  for (const a of articles) {
    const list = map.get(a.category);
    if (list) list.push(a);
    else map.set(a.category, [a]);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "tr"))
    .map(([category, list]) => ({
      category,
      articles: [...list].sort((x, y) => x.title.localeCompare(y.title, "tr")),
    }));
}
