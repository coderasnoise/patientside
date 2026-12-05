# WhatsApp inbox (first slice)

Patients write to our WhatsApp numbers; advisors answer from their phone **or** from the panel (`/panel/whatsapp`).
Both stay in sync: the panel is a linked device of each number, like WhatsApp Web.

> **Risk, accepted by the business:** the link uses an unofficial library (Baileys, QR login). It is against
> WhatsApp's terms and a number can be banned. Never send bulk messages or write first to people who did not write
> to us. Moving to the official Cloud API later only needs a new `Transport` in the gateway
> (`services/wa-gateway/src/transport.ts`); the tables and the panel stay as they are.

## Parts

| Part | Where | What it does |
| --- | --- | --- |
| `services/wa-gateway` | VPS (Docker), **not Vercel** | Keeps each number linked, stores every message in Supabase, sends the panel's replies |
| `supabase/migrations/20260101002100_whatsapp.sql` | Supabase | `wa_numbers`, `wa_sessions`, `wa_chats`, `wa_messages`, `wa_audit`, RLS, functions, Realtime, `wa-media` bucket |
| `/panel/whatsapp` | Vercel | Inbox: chat list, conversation, reply. Live through Supabase Realtime |
| `/panel/whatsapp/numaralar` | Vercel, admins | Add a number, link it with a QR code, stop it, log it out |
| `/api/panel/wa-media/<id>` | Vercel | Attachment download: RLS check, then a 5-minute signed URL |

The panel and the gateway never call each other: both talk to Supabase. A reply is a `wa_messages` row with
`status = queued`; the gateway picks it up (Realtime, plus a 10-second poll), sends it and marks it `sent`.

## Who sees what

- Admins: every number and chat; only they add numbers and see QR codes.
- Employees: chats on their own number, on the general number (`is_default`), and of the patients they advise.
- Patients and anonymous visitors: nothing. Session keys (`wa_sessions`) are readable by `service_role` only.

## Matching a chat to a patient

Only an **exact, verified** phone number (`contacts.phone_verified_at`) of a contact that is not anonymized. Anything
else stays "Eşleşmemiş". WhatsApp sometimes hides the number (a `@lid` id); such chats stay unmatched until the
site button's one-time code arrives (next phase). Matched chats update `contacts.last_message_at` (retention rule
1), and the first successful reply closes the 24-hour first-message queue (`service_periods.first_message_sent_at`).

## Setting up the gateway on a VPS

1. Rent a small VPS in Germany (same region as Supabase, eu-central-1): 2 vCPU / 4 GB is enough for 10-20 numbers.
   SSH keys only; close every incoming port except SSH; turn on automatic security updates. Install Docker.
2. Copy `services/wa-gateway` to the server, then `cp .env.example .env` and fill it in:
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `WA_SESSION_KEY` (`openssl rand -hex 32`, keep a copy in the
   password manager: losing it means scanning every QR again), `GATEWAY_ID`.
3. `docker compose up -d --build`, then `docker compose logs -f` should show `wa-gateway starting` and
   `realtime SUBSCRIBED`.
4. In the panel: **WhatsApp > Numaraları yönet > Numara ekle**, then **Bağla**. Scan the QR within a minute on the
   phone: WhatsApp > Settings > Linked devices > Link a device.
5. Send a test message from another phone; it appears in `/panel/whatsapp`. Answer from the panel; it appears on
   both phones.

Updating: `git pull`, `docker compose up -d --build`. Sessions live in Supabase, so no QR is needed after a rebuild.
A second server (office backup) must use another `GATEWAY_ID`; the per-number lease stops two servers from opening
the same number. Only start it when the VPS is down.

## Things to know

- Each number's phone must stay on and online. If it is offline for about 14 days WhatsApp drops linked devices.
- The panel shows a red line when a number is not connected or has not reported for 2 minutes.
- Logs never contain message text; Baileys runs at `warn` level for that reason.
- Not in this slice: the site button with one-time codes, manual matching, sending files from the panel, deletion of
  chats in `anonymize_contact` / `run_retention` (phase 5; until then chats of anonymized contacts keep their rows,
  and the link to the contact remains), e-mail alerts.
