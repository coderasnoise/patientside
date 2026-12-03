import { slaBadgeLabel, slaBadgeTone, slaStatus, slaTimeText } from "@/lib/sla/firstMessage";
import { Badge } from "./badge";

// Server-rendered: the time is correct as of the page load. Colour is never the only signal: every state
// has its own text, and the time left / lateness is written out.
export function SlaBadge({
  paidAt,
  now,
  showTime = true,
}: {
  paidAt: string;
  now: number;
  showTime?: boolean;
}) {
  const s = slaStatus({ paidAt, firstMessageAt: null, now });
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Badge tone={slaBadgeTone(s.state)}>{slaBadgeLabel(s.state)}</Badge>
      {showTime ? <span className="text-sm text-zinc-800 dark:text-zinc-200">{slaTimeText(s)}</span> : null}
    </span>
  );
}
