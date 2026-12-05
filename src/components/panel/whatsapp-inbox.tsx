"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { markChatReadAction, sendReplyAction } from "@/app/panel/(shell)/whatsapp/actions";
import { Badge } from "@/components/panel/badge";
import { PanelMessage, panelButtonClass, panelCardClass, panelFocusRing, panelInputClass } from "@/components/panel/ui";
import { createClient } from "@/lib/supabase/client";
import {
  MAX_REPLY_LENGTH,
  chatTitle,
  formatMessageTime,
  isNumberOffline,
  mediaKind,
  messageStatusLabel,
  numberStatusLabel,
} from "@/lib/whatsapp/inbox";

type NumberRow = { id: string; label: string; phone_e164: string | null; status: string; last_seen_at: string | null; is_default: boolean };
type ChatRow = {
  id: string;
  number_id: string;
  remote_phone_e164: string | null;
  push_name: string | null;
  contact_id: string | null;
  last_message_at: string | null;
  last_message_preview: string | null;
  unread_count: number;
  contacts: { full_name: string | null } | null;
};
type MessageRow = {
  id: string;
  direction: "in" | "out";
  source: "patient" | "phone" | "panel";
  sender_staff_id: string | null;
  body: string | null;
  media_path: string | null;
  media_mime: string | null;
  media_name: string | null;
  status: string;
  error: string | null;
  wa_timestamp: string | null;
  created_at: string;
};

type Filter = "all" | "unread" | "unmatched";
const muted = "text-zinc-700 dark:text-zinc-300";
const MESSAGE_LIMIT = 300;

function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function Media({ m }: { m: MessageRow }) {
  if (!m.media_path) return null;
  const src = `/api/panel/wa-media/${m.id}`;
  const kind = mediaKind(m.media_mime);
  if (kind === "image") {
    // eslint-disable-next-line @next/next/no-img-element -- private, short-lived signed URL; next/image would cache it
    return <img src={src} alt={m.body ? "" : "Gelen görsel"} className="max-h-72 rounded-lg" loading="lazy" />;
  }
  if (kind === "audio") return <audio controls preload="none" src={src} className="max-w-full" />;
  if (kind === "video") return <video controls preload="none" src={src} className="max-h-72 max-w-full rounded-lg" />;
  return (
    <a href={src} target="_blank" rel="noopener noreferrer" className={`underline ${panelFocusRing}`}>
      {m.media_name || "Dosyayı aç"}
    </a>
  );
}

function sourceLabel(m: MessageRow, staffNames: Map<string, string>): string | null {
  if (m.source === "phone") return "Telefondan";
  if (m.source === "panel") {
    const name = m.sender_staff_id ? staffNames.get(m.sender_staff_id) : null;
    return name ? `Panelden, ${name}` : "Panelden";
  }
  return null;
}

export function WhatsAppInbox({ initialChatId, isAdmin }: { initialChatId: string | null; isAdmin: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  const now = useNow(30_000);
  const [numbers, setNumbers] = useState<NumberRow[]>([]);
  const [chats, setChats] = useState<ChatRow[] | null>(null);
  const [staffNames, setStaffNames] = useState<Map<string, string>>(new Map());
  const [selectedId, setSelectedId] = useState<string | null>(initialChatId);
  const [loaded, setLoaded] = useState<{ chatId: string; rows: MessageRow[] } | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, startSending] = useTransition();
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const selectedRef = useRef(selectedId);
  useEffect(() => {
    selectedRef.current = selectedId;
  }, [selectedId]);
  const messages = loaded && loaded.chatId === selectedId ? loaded.rows : [];

  const loadChats = useCallback(async () => {
    const [n, c] = await Promise.all([
      supabase.from("wa_numbers").select("id, label, phone_e164, status, last_seen_at, is_default").order("created_at"),
      supabase
        .from("wa_chats")
        .select("id, number_id, remote_phone_e164, push_name, contact_id, last_message_at, last_message_preview, unread_count, contacts(full_name)")
        .order("last_message_at", { ascending: false, nullsFirst: false })
        .limit(300),
    ]);
    if (n.error || c.error) {
      setLoadError("Sohbetler yüklenemedi. Sayfayı yenileyin.");
      return;
    }
    setLoadError(null);
    setNumbers((n.data ?? []) as NumberRow[]);
    setChats((c.data ?? []) as unknown as ChatRow[]);
  }, [supabase]);

  const loadMessages = useCallback(
    async (chatId: string) => {
      const { data, error } = await supabase
        .from("wa_messages")
        .select("id, direction, source, sender_staff_id, body, media_path, media_mime, media_name, status, error, wa_timestamp, created_at")
        .eq("chat_id", chatId)
        .order("created_at", { ascending: false })
        .limit(MESSAGE_LIMIT);
      if (error) {
        setLoadError("Mesajlar yüklenemedi. Sayfayı yenileyin.");
        return;
      }
      setLoaded({ chatId, rows: ((data ?? []) as MessageRow[]).reverse() });
    },
    [supabase],
  );

  useEffect(() => {
    void supabase.rpc("staff_directory").then(({ data }) => {
      const rows = (data ?? []) as { user_id: string; full_name: string | null }[];
      setStaffNames(new Map(rows.filter((r) => r.full_name).map((r) => [r.user_id, r.full_name as string])));
    });
  }, [supabase]);

  // Realtime: RLS filters every event, so each person only hears about chats they may see.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const reloadChats = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void loadChats(), 300);
    };
    const channel = supabase
      .channel("panel-whatsapp")
      .on("postgres_changes", { event: "*", schema: "public", table: "wa_chats" }, reloadChats)
      .on("postgres_changes", { event: "*", schema: "public", table: "wa_messages" }, (payload) => {
        const chatId = (payload.new as { chat_id?: string } | null)?.chat_id;
        if (chatId && chatId === selectedRef.current) void loadMessages(chatId);
      })
      // (Re)load everything once the channel is live, so nothing that arrived before it is missed.
      .subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        void loadChats();
        if (selectedRef.current) void loadMessages(selectedRef.current);
      });
    // Safety net when the socket drops (sleeping laptop, network change).
    const poll = setInterval(() => {
      void loadChats();
      if (selectedRef.current) void loadMessages(selectedRef.current);
    }, 30_000);
    return () => {
      if (timer) clearTimeout(timer);
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [supabase, loadChats, loadMessages]);

  const selectChat = (chatId: string | null) => {
    setSelectedId(chatId);
    selectedRef.current = chatId;
    const url = new URL(window.location.href);
    if (chatId) url.searchParams.set("sohbet", chatId);
    else url.searchParams.delete("sohbet");
    window.history.replaceState(null, "", url);
    if (chatId) void loadMessages(chatId);
  };

  const selected = chats?.find((c) => c.id === selectedId) ?? null;

  useEffect(() => {
    if (selected && selected.unread_count > 0) void markChatReadAction(selected.id);
  }, [selected]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, selectedId]);

  const numberById = useMemo(() => new Map(numbers.map((n) => [n.id, n])), [numbers]);
  const offline = numbers.filter((n) => isNumberOffline({ status: n.status, lastSeenAt: n.last_seen_at }, now));
  const visibleChats = (chats ?? []).filter((c) =>
    filter === "unread" ? c.unread_count > 0 : filter === "unmatched" ? !c.contact_id : true,
  );

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const body = draft;
    setSendError(null);
    startSending(async () => {
      const res = await sendReplyAction(selected.id, body);
      if (!res.ok) {
        setSendError(res.error);
        return;
      }
      setDraft("");
      await loadMessages(selected.id);
    });
  };

  const titleOf = (c: ChatRow) =>
    chatTitle({ contactName: c.contacts?.full_name ?? null, pushName: c.push_name, phone: c.remote_phone_e164 });

  return (
    <div className="flex flex-col gap-4">
      {offline.length > 0 ? (
        <PanelMessage kind="error">
          {offline.map((n) => `${n.label}: ${numberStatusLabel(n.status === "connected" ? "disconnected" : n.status)}`).join(" · ")}
          . Bu numaraya gelen mesajlar şu an panele düşmeyebilir; telefondan kontrol edin.
          {isAdmin ? (
            <>
              {" "}
              <Link href="/panel/whatsapp/numaralar" className="underline">
                Numaralar
              </Link>
            </>
          ) : null}
        </PanelMessage>
      ) : null}
      {loadError ? <PanelMessage kind="error">{loadError}</PanelMessage> : null}

      <div className="grid gap-4 md:grid-cols-[minmax(16rem,22rem)_1fr]">
        {/* Chat list: hidden on small screens while a chat is open. */}
        <section aria-label="Sohbetler" className={`${panelCardClass} flex flex-col gap-3 ${selected ? "hidden md:flex" : "flex"}`}>
          <div role="group" aria-label="Filtre" className="flex flex-wrap gap-2">
            {(
              [
                ["all", "Tümü"],
                ["unread", "Okunmamış"],
                ["unmatched", "Eşleşmemiş"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                aria-pressed={filter === value}
                className={`min-h-9 rounded-full border px-3 text-sm font-semibold ${panelFocusRing} ${
                  filter === value
                    ? "border-blue-700 bg-blue-700 text-white dark:border-gold-400 dark:bg-gold-400 dark:text-blue-950"
                    : "border-zinc-400 text-zinc-800 dark:border-zinc-700 dark:text-zinc-300"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {chats === null ? (
            <p className={`text-sm ${muted}`}>Yükleniyor...</p>
          ) : visibleChats.length === 0 ? (
            <p className={`text-sm ${muted}`}>Sohbet yok.</p>
          ) : (
            <ul className="-mx-2 flex flex-col">
              {visibleChats.map((c) => {
                const current = c.id === selectedId;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => selectChat(c.id)}
                      aria-current={current ? "true" : undefined}
                      className={`flex w-full flex-col gap-0.5 rounded-xl px-2 py-2 text-left ${panelFocusRing} ${
                        current ? "bg-zinc-100 dark:bg-zinc-800" : "hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate font-semibold text-zinc-900 dark:text-white">{titleOf(c)}</span>
                        <span className={`shrink-0 text-xs ${muted}`}>{formatMessageTime(c.last_message_at, now)}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className={`min-w-0 flex-1 truncate text-sm ${muted}`}>{c.last_message_preview || " "}</span>
                        {c.unread_count > 0 ? (
                          <span className="shrink-0 rounded-full bg-green-700 px-2 text-xs font-semibold text-white" aria-label={`${c.unread_count} okunmamış`}>
                            {c.unread_count}
                          </span>
                        ) : null}
                      </span>
                      <span className="flex flex-wrap gap-1">
                        {numbers.length > 1 ? <Badge tone="zinc">{numberById.get(c.number_id)?.label ?? "Numara"}</Badge> : null}
                        {!c.contact_id ? <Badge tone="amber">Eşleşmemiş</Badge> : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Conversation */}
        <section aria-label="Sohbet" className={`${panelCardClass} flex min-h-[28rem] flex-col gap-3 ${selected ? "flex" : "hidden md:flex"}`}>
          {!selected ? (
            <p className={`m-auto text-sm ${muted}`}>Soldan bir sohbet seçin.</p>
          ) : (
            <>
              <header className="flex flex-wrap items-center gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => selectChat(null)}
                  className={`min-h-9 rounded-full border border-zinc-400 px-3 text-sm md:hidden ${panelFocusRing}`}
                >
                  Geri
                </button>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-lg font-semibold text-zinc-900 dark:text-white">{titleOf(selected)}</h2>
                  <p className={`text-sm ${muted}`}>
                    {selected.remote_phone_e164 ?? "Numara gizli"} · {numberById.get(selected.number_id)?.label ?? ""}
                  </p>
                </div>
                {selected.contact_id ? (
                  <Link href={`/panel/hastalar/${selected.contact_id}`} className={`text-sm font-semibold underline ${panelFocusRing}`}>
                    Hasta kartı
                  </Link>
                ) : (
                  <Badge tone="amber">Eşleşmemiş</Badge>
                )}
              </header>

              <ol className="flex max-h-[60vh] flex-1 flex-col gap-2 overflow-y-auto pr-1" aria-live="polite">
                {messages.map((m) => {
                  const out = m.direction === "out";
                  const label = sourceLabel(m, staffNames);
                  const status = out ? messageStatusLabel(m.status) : "";
                  return (
                    <li key={m.id} className={`flex ${out ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`flex max-w-[85%] flex-col gap-1 rounded-2xl px-3 py-2 text-base ${
                          out ? "bg-green-50 text-zinc-900 dark:bg-green-400/10 dark:text-zinc-100" : "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
                        }`}
                      >
                        <Media m={m} />
                        {m.body ? <p className="whitespace-pre-wrap break-words">{m.body}</p> : null}
                        <p className={`text-xs ${m.status === "failed" ? "text-red-800 dark:text-red-300" : muted}`}>
                          {[formatMessageTime(m.wa_timestamp ?? m.created_at, now), label, status].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                    </li>
                  );
                })}
                <div ref={bottomRef} />
              </ol>

              <form onSubmit={send} className="flex flex-col gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <label htmlFor="wa-reply" className="sr-only">
                  Mesaj
                </label>
                <textarea
                  id="wa-reply"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                  rows={2}
                  maxLength={MAX_REPLY_LENGTH}
                  placeholder="Mesaj yazın (Enter gönderir, Shift+Enter yeni satır)"
                  className={panelInputClass}
                  aria-invalid={sendError ? true : undefined}
                  aria-describedby={sendError ? "wa-reply-error" : undefined}
                />
                {sendError ? (
                  <p id="wa-reply-error" className="text-sm text-red-800 dark:text-red-300" role="alert">
                    {sendError}
                  </p>
                ) : null}
                <div className="flex justify-end">
                  <button type="submit" className={panelButtonClass} disabled={sending || draft.trim() === ""}>
                    {sending ? "Gönderiliyor..." : "Gönder"}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
