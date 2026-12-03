// Tiny, hand-written renderer for admin-written page texts. It turns text into a plain data structure
// (never HTML); React escapes every string, so nothing typed by an admin can inject markup or script.
//
// Supported, and nothing else:
//   - paragraphs separated by blank lines
//   - '## ' and '### ' headings (own line)
//   - '- ' bullet lists
//   - **bold**
//   - [text](https://...) links, http/https only
// Everything else (raw HTML, other markdown, javascript: links ...) stays plain text.

export type Inline =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "link"; text: string; href: string };

export type Block =
  | { type: "paragraph"; children: Inline[] }
  | { type: "heading"; level: 2 | 3; children: Inline[] }
  | { type: "list"; items: Inline[][] };

const MAX_BOLD = 1000;
const MAX_LINK_TEXT = 200;
const MAX_URL = 2048;

// Only absolute http/https URLs without credentials. Returns the normalised URL or null.
export function safeHttpUrl(raw: string): string | null {
  if (raw.length === 0 || raw.length > MAX_URL) return null;
  if (/[\s<>"'`\\\u0000-\u001f\u007f]/.test(raw)) return null;
  if (!/^https?:\/\//i.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.hostname === "" || url.username !== "" || url.password !== "") return null;
  return url.href;
}

// Scans are bounded (bold/link text/url limits) so hostile input such as thousands of '[' stays linear.
export function parseInline(input: string): Inline[] {
  const out: Inline[] = [];
  let buffer = "";
  const flush = () => {
    if (buffer !== "") out.push({ type: "text", text: buffer });
    buffer = "";
  };

  let i = 0;
  while (i < input.length) {
    if (input.startsWith("**", i)) {
      const close = input.indexOf("**", i + 2);
      if (close !== -1 && close - (i + 2) <= MAX_BOLD) {
        const inner = input.slice(i + 2, close);
        if (inner.trim() !== "") {
          flush();
          out.push({ type: "bold", text: inner });
          i = close + 2;
          continue;
        }
      }
      buffer += "**";
      i += 2;
      continue;
    }
    if (input[i] === "[") {
      const link = tryLink(input, i);
      if (link) {
        flush();
        out.push({ type: "link", text: link.text, href: link.href });
        i = link.end;
        continue;
      }
    }
    buffer += input[i];
    i += 1;
  }
  flush();
  return out;
}

function tryLink(input: string, start: number): { text: string; href: string; end: number } | null {
  let j = start + 1;
  const textLimit = Math.min(input.length, start + 1 + MAX_LINK_TEXT);
  while (j < textLimit && input[j] !== "]" && input[j] !== "[") j += 1;
  if (j >= input.length || input[j] !== "]" || input[j + 1] !== "(") return null;
  const text = input.slice(start + 1, j);
  if (text.trim() === "" || text.includes("**")) return null;
  const urlStart = j + 2;
  const urlLimit = Math.min(input.length, urlStart + MAX_URL + 1);
  let k = urlStart;
  while (k < urlLimit && input[k] !== ")") k += 1;
  if (k >= input.length || input[k] !== ")") return null;
  const href = safeHttpUrl(input.slice(urlStart, k));
  if (!href) return null;
  return { text, href, end: k + 1 };
}

export function parseContent(body: string): Block[] {
  const lines = body.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: Inline[][] = [];

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: "paragraph", children: parseInline(paragraph.join(" ")) });
    }
    paragraph = [];
  };
  const flushList = () => {
    if (list.length > 0) blocks.push({ type: "list", items: list });
    list = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (line.trim() === "") {
      flushParagraph();
      flushList();
      continue;
    }
    const heading = /^(###|##) (.*)$/.exec(line);
    if (heading && heading[2].trim() !== "") {
      flushParagraph();
      flushList();
      blocks.push({
        type: "heading",
        level: heading[1] === "##" ? 2 : 3,
        children: parseInline(heading[2].trim()),
      });
      continue;
    }
    if (line.startsWith("- ") && line.slice(2).trim() !== "") {
      flushParagraph();
      list.push(parseInline(line.slice(2).trim()));
      continue;
    }
    flushList();
    paragraph.push(line.trim());
  }
  flushParagraph();
  flushList();
  return blocks;
}
