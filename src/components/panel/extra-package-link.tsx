"use client";

import { useMemo, useRef, useState } from "react";
import { formatMoney, CURRENCIES, type CurrencyCode } from "@/lib/money";
import { buildExtraPackageLink, extraPackageMessage, type ExtraPackageOption } from "@/lib/packages/extraLink";
import { panelButtonClass, panelInputClass, panelSecondaryButtonClass } from "./ui";

const muted = "text-sm text-zinc-700 dark:text-zinc-300";
const label = "text-base font-medium text-zinc-900 dark:text-zinc-100";

function CopyButton({ getField, children }: { getField: () => HTMLInputElement | HTMLTextAreaElement | null; children: string }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  async function copy() {
    const el = getField();
    if (!el) return;
    try {
      await navigator.clipboard.writeText(el.value);
      setState("copied");
    } catch {
      // Clipboard not available (insecure context, permission): select the text so Ctrl+C works.
      el.focus();
      el.select();
      setState("manual");
    }
  }
  return (
    <span className="flex flex-col gap-1">
      <button type="button" onClick={copy} className={`${panelSecondaryButtonClass} self-start`}>
        {children}
      </button>
      <span role="status" className={muted}>
        {state === "copied" ? "Kopyalandı." : state === "manual" ? "Otomatik kopyalanamadı. Metin seçildi, Ctrl+C ile kopyalayın." : ""}
      </span>
    </span>
  );
}

export function ExtraPackageLink({ packages, siteUrl }: { packages: ExtraPackageOption[]; siteUrl: string | null }) {
  const [packageId, setPackageId] = useState(packages[0]?.id ?? "");
  const pkg = packages.find((p) => p.id === packageId);
  const currencies = useMemo(() => CURRENCIES.filter((c) => pkg?.prices[c] !== undefined), [pkg]);
  const [currencyChoice, setCurrencyChoice] = useState<CurrencyCode | "">("");
  const currency: CurrencyCode | "" = currencyChoice && currencies.includes(currencyChoice) ? currencyChoice : (currencies[0] ?? "");
  const [link, setLink] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const linkRef = useRef<HTMLInputElement>(null);
  const msgRef = useRef<HTMLTextAreaElement>(null);
  const amount = pkg && currency ? pkg.prices[currency] : undefined;

  function generate() {
    const built = siteUrl && currency ? buildExtraPackageLink(packageId, currency, siteUrl) : null;
    setLink(built);
    setFailed(built === null);
  }

  return (
    <div className="flex flex-col gap-4">
      <p className={muted}>
        Hasta bu bağlantıyı açıp KENDİ hesabıyla giriş yapmalıdır; ödeme hastanın kendi kaydına işlenir ve erişim süresi uzar. Bağlantı yalnızca
        aktif paketler ve o para biriminde fiyatı olan seçimler için çalışır. Bağlantı oluşturmak veritabanına kayıt yazmaz.
      </p>
      {packages.length === 0 ? (
        <p className={muted}>Fiyatı tanımlı aktif paket yok.</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="extra-package" className={label}>Paket</label>
              <select
                id="extra-package"
                className={panelInputClass}
                value={packageId}
                onChange={(e) => {
                  setPackageId(e.target.value);
                  setLink(null);
                  setFailed(false);
                }}
              >
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="extra-currency" className={label}>Para birimi</label>
              <select
                id="extra-currency"
                className={panelInputClass}
                value={currency}
                onChange={(e) => {
                  setCurrencyChoice(e.target.value as CurrencyCode);
                  setLink(null);
                  setFailed(false);
                }}
              >
                {currencies.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-base text-zinc-900 dark:text-zinc-100">
            Fiyat: <span className="font-semibold">{amount !== undefined && currency ? formatMoney(amount, currency) : "-"}</span>
          </p>
          <button type="button" onClick={generate} disabled={!currency} className={`${panelButtonClass} self-start`}>
            Linki oluştur
          </button>
          {failed ? (
            <p role="alert" className="text-sm text-red-900 dark:text-red-200">
              Bağlantı oluşturulamadı. Site adresi ayarını ve seçimi kontrol edin.
            </p>
          ) : null}
          {link ? (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="extra-link" className={label}>Ödeme bağlantısı</label>
                <input id="extra-link" ref={linkRef} readOnly value={link} className={panelInputClass} onFocus={(e) => e.currentTarget.select()} />
                <CopyButton getField={() => linkRef.current}>Bağlantıyı kopyala</CopyButton>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="extra-message" className={label}>Hazır mesaj (hastaya yapıştırın)</label>
                <textarea
                  id="extra-message"
                  ref={msgRef}
                  readOnly
                  rows={3}
                  value={extraPackageMessage(link)}
                  className={panelInputClass}
                  onFocus={(e) => e.currentTarget.select()}
                />
                <CopyButton getField={() => msgRef.current}>Mesajı kopyala</CopyButton>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
