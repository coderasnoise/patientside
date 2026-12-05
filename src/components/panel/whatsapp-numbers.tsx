"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import {
  createNumberAction,
  getNumberQrAction,
  setNumberStateAction,
  type NumberFormState,
  type QrState,
} from "@/app/panel/(shell)/whatsapp/actions";
import { PanelMessage, panelButtonClass, panelInputClass, panelSecondaryButtonClass } from "@/components/panel/ui";

const muted = "text-zinc-700 dark:text-zinc-300";

export function AddNumberForm({ staff }: { staff: { userId: string; name: string }[] }) {
  const [state, action, pending] = useActionState<NumberFormState, FormData>(createNumberAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor="wa-label" className="text-sm font-medium">
          Ad
        </label>
        <input id="wa-label" name="label" required maxLength={80} placeholder="Örn. Elif hattı" className={panelInputClass} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="wa-owner" className="text-sm font-medium">
          Danışman
        </label>
        <select id="wa-owner" name="owner" defaultValue="" className={panelInputClass}>
          <option value="">Yok (ortak numara)</option>
          {staff.map((s) => (
            <option key={s.userId} value={s.userId}>
              {s.name}
            </option>
          ))}
        </select>
        <p className={`text-sm ${muted}`}>Danışmanın hastaları bu numaraya yönlendirilir.</p>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="isDefault" className="size-4" />
        Genel numara (satış öncesi sorular, tüm ekip görür)
      </label>
      {state?.error ? <PanelMessage kind="error">{state.error}</PanelMessage> : null}
      {state?.ok ? <PanelMessage kind="success">{state.message}</PanelMessage> : null}
      <div>
        <button type="submit" className={panelButtonClass} disabled={pending}>
          {pending ? "Ekleniyor..." : "Numara ekle"}
        </button>
      </div>
    </form>
  );
}

export function NumberControls({ numberId, desiredState, status }: { numberId: string; desiredState: string; status: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [polled, setQr] = useState<QrState>(null);
  const waiting = desiredState === "connected" && status !== "connected";

  // While the gateway is connecting, ask for the QR code every 3 seconds (it changes about every 20 seconds).
  useEffect(() => {
    if (!waiting) return;
    let alive = true;
    const load = async () => {
      const next = await getNumberQrAction(numberId);
      if (alive) setQr(next);
    };
    void load();
    const t = setInterval(load, 3_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [numberId, waiting]);

  const qr = waiting ? polled : null;

  const run = (state: "connected" | "disconnected" | "logout") => {
    setError(null);
    start(async () => {
      const res = await setNumberStateAction(numberId, state);
      if (!res.ok) setError(res.error);
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {desiredState !== "connected" ? (
          <button type="button" className={panelButtonClass} disabled={pending} onClick={() => run("connected")}>
            Bağla
          </button>
        ) : (
          <button type="button" className={panelSecondaryButtonClass} disabled={pending} onClick={() => run("disconnected")}>
            Durdur
          </button>
        )}
        <button
          type="button"
          className={panelSecondaryButtonClass}
          disabled={pending}
          onClick={() => {
            if (window.confirm("Bu numaranın oturumu silinecek ve telefonu yeniden QR ile bağlamanız gerekecek. Devam edilsin mi?")) run("logout");
          }}
        >
          Oturumu kapat
        </button>
      </div>
      {error ? <PanelMessage kind="error">{error}</PanelMessage> : null}
      {waiting ? (
        qr?.svg ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm">
              Telefonda WhatsApp &gt; Ayarlar &gt; Bağlı cihazlar &gt; Cihaz bağla ile bu kodu okutun.
            </p>
            <div
              className="w-64 max-w-full rounded-xl bg-white p-2"
              role="img"
              aria-label="WhatsApp bağlantı QR kodu"
              // SVG produced on the server by the qrcode library from WhatsApp's pairing string.
              dangerouslySetInnerHTML={{ __html: qr.svg }}
            />
          </div>
        ) : (
          <p className={`text-sm ${muted}`} role="status">
            {qr?.error ?? "Sunucu bağlanıyor, QR kodu birkaç saniye içinde görünür. Görünmezse WhatsApp sunucusunun çalıştığını kontrol edin."}
          </p>
        )
      ) : null}
    </div>
  );
}
