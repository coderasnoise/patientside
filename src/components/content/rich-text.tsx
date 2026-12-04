import type { ReactNode } from "react";
import { parseContent, type Block, type Inline } from "@/lib/content/render";

// Renders admin-written text. No dangerouslySetInnerHTML: React escapes every string and the parser only
// ever yields the fixed node types below.
function InlineNodes({ nodes }: { nodes: Inline[] }): ReactNode {
  return nodes.map((n, i) => {
    if (n.type === "bold") return <strong key={i}>{n.text}</strong>;
    if (n.type === "link") {
      return (
        <a
          key={i}
          href={n.href}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-blue-900 underline decoration-gold-400 decoration-2 underline-offset-4 hover:text-blue-700 dark:text-blue-300 dark:hover:text-blue-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2"
        >
          {n.text}
        </a>
      );
    }
    return <span key={i}>{n.text}</span>;
  });
}

function BlockNode({ block }: { block: Block }) {
  switch (block.type) {
    case "heading":
      return block.level === 2 ? (
        <h2 className="mt-4 text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
          <InlineNodes nodes={block.children} />
        </h2>
      ) : (
        <h3 className="mt-1 text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          <InlineNodes nodes={block.children} />
        </h3>
      );
    case "list":
      return (
        <ul className="list-disc space-y-2 pl-6 marker:text-gold-500">
          {block.items.map((item, i) => (
            <li key={i}>
              <InlineNodes nodes={item} />
            </li>
          ))}
        </ul>
      );
    default:
      return (
        <p>
          <InlineNodes nodes={block.children} />
        </p>
      );
  }
}

export function RichText({ body }: { body: string }) {
  const blocks = parseContent(body);
  return (
    <div className="flex flex-col gap-4 break-words text-base leading-relaxed text-zinc-700 dark:text-zinc-200">
      {blocks.map((b, i) => (
        <BlockNode key={i} block={b} />
      ))}
    </div>
  );
}
