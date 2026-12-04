"use client";

import { useActionState } from "react";
import {
  disableMfaAction,
  startEnrollAction,
  verifyEnrollAction,
} from "@/app/panel/(shell)/guvenlik/actions";
import { PanelField, PanelMessage, panelButtonClass, panelCardClass, panelSecondaryButtonClass } from "./ui";

function Enrol() {
  const [start, startAction, starting] = useActionState(startEnrollAction, undefined);
  const [verify, verifyAction, verifying] = useActionState(verifyEnrollAction, undefined);
  const enroll = start?.enroll;

  return (
    <section aria-labelledby="enrol-heading" className={`${panelCardClass} flex flex-col gap-4`}>
      <h2 id="enrol-heading" className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
        İki adımlı doğrulamayı aç
      </h2>
      {start?.error ? <PanelMessage kind="error">{start.error}</PanelMessage> : null}
      {!enroll ? (
        <form action={startAction} className="flex flex-col gap-3">
          <p className="text-base text-zinc-800 dark:text-zinc-200">
            Telefonunuzda bir doğrulama uygulaması (Google Authenticator, Microsoft Authenticator, 1Password vb.) gerekir.
          </p>
          <div>
            <button type="submit" disabled={starting} className={panelButtonClass}>
              {starting ? "Hazırlanıyor..." : "Kurulumu başlat"}
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-4">
          <ol className="list-decimal pl-5 text-base text-zinc-800 dark:text-zinc-200">
            <li>Doğrulama uygulamanızda yeni bir hesap ekleyin ve QR kodunu taratın.</li>
            <li>Tarayamıyorsanız aşağıdaki anahtarı uygulamaya elle girin.</li>
            <li>Uygulamanın gösterdiği 6 haneli kodu aşağıya yazın.</li>
          </ol>
          {enroll.qrSrc ? (
            // eslint-disable-next-line @next/next/no-img-element -- Supabase returns an SVG data URI; next/image adds nothing here.
            <img
              src={enroll.qrSrc}
              alt="İki adımlı doğrulama için QR kodu. Doğrulama uygulamanızla taratın; taratamıyorsanız altındaki anahtarı elle girin."
              width={192}
              height={192}
              className="h-48 w-48 rounded-md border border-zinc-300 bg-white p-2"
            />
          ) : null}
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Elle giriş anahtarı</p>
            <p className="break-all rounded-md border border-zinc-300 bg-zinc-50 p-2 font-mono text-base text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100">
              {enroll.secret}
            </p>
            <p className="text-sm text-zinc-700 dark:text-zinc-300">Bu anahtarı kimseyle paylaşmayın ve not almayın.</p>
          </div>
          <form action={verifyAction} noValidate className="flex flex-col gap-3">
            <input type="hidden" name="factorId" value={enroll.factorId} />
            {verify?.error ? <PanelMessage kind="error">{verify.error}</PanelMessage> : null}
            <PanelField
              id="code"
              label="6 haneli kod"
              autoComplete="one-time-code"
              inputMode="numeric"
              maxLength={7}
              error={verify?.fieldError}
            />
            <div>
              <button type="submit" disabled={verifying} className={panelButtonClass}>
                {verifying ? "Doğrulanıyor..." : "Doğrula ve aç"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

function Disable({ required }: { required: boolean }) {
  const [state, action, pending] = useActionState(disableMfaAction, undefined);
  return (
    <section aria-labelledby="disable-heading" className={`${panelCardClass} flex flex-col gap-4`}>
      <h2 id="disable-heading" className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
        İki adımlı doğrulamayı kapat
      </h2>
      {required ? (
        <p className="text-base text-zinc-800 dark:text-zinc-200">
          İki adımlı doğrulama bu panelde zorunlu olduğu için kapatılamaz.
        </p>
      ) : (
        <form action={action} noValidate className="flex flex-col gap-3">
          <p className="text-base text-zinc-800 dark:text-zinc-200">
            Kapatmak için uygulamadaki güncel kodu yeniden girin.
          </p>
          {state?.error ? <PanelMessage kind="error">{state.error}</PanelMessage> : null}
          <PanelField
            id="code"
            label="6 haneli kod"
            autoComplete="one-time-code"
            inputMode="numeric"
            maxLength={7}
            error={state?.fieldError}
          />
          <div>
            <button type="submit" disabled={pending} className={panelSecondaryButtonClass}>
              {pending ? "Kapatılıyor..." : "Kapat"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export function MfaSettings({ enabled, required }: { enabled: boolean; required: boolean }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-base text-zinc-900 dark:text-zinc-100">
        İki adımlı doğrulama:{" "}
        <span
          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
            enabled
              ? "border-green-700/30 bg-green-50 text-green-900 dark:border-green-400/30 dark:bg-green-400/10 dark:text-green-200"
              : "border-zinc-500/30 bg-zinc-100 text-zinc-800 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
          }`}
        >
          {enabled ? "Açık" : "Kapalı"}
        </span>
      </p>
      {enabled ? <Disable required={required} /> : <Enrol />}
    </div>
  );
}
