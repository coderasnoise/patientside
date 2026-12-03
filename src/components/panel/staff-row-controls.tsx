"use client";

import { useActionState } from "react";
import { changeRoleAction, setActiveAction } from "@/app/panel/(shell)/ekip/actions";
import type { StaffRole } from "@/lib/staff/access";
import { PanelMessage, panelInputClass, panelSecondaryButtonClass } from "./ui";

export function StaffRowControls({
  userId,
  role,
  active,
  isSelf,
}: {
  userId: string;
  role: StaffRole;
  active: boolean;
  isSelf: boolean;
}) {
  const [roleState, roleAction, rolePending] = useActionState(changeRoleAction, undefined);
  const [activeState, activeAction, activePending] = useActionState(setActiveAction, undefined);
  const selectId = `role-${userId}`;
  const message = roleState?.error ?? activeState?.error;

  if (isSelf) {
    return (
      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        Kendi hesabınızın rolünü değiştiremez veya kendinizi pasif yapamazsınız.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <form action={roleAction} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <input type="hidden" name="userId" value={userId} />
          <div className="flex flex-col gap-1">
            <label htmlFor={selectId} className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Rol
            </label>
            <select id={selectId} name="role" defaultValue={role} className={`${panelInputClass} sm:w-40`}>
              <option value="employee">Çalışan</option>
              <option value="admin">Yönetici</option>
            </select>
          </div>
          <button type="submit" disabled={rolePending} className={panelSecondaryButtonClass}>
            {rolePending ? "Kaydediliyor..." : "Rolü kaydet"}
          </button>
        </form>
        <form action={activeAction}>
          <input type="hidden" name="userId" value={userId} />
          <input type="hidden" name="active" value={active ? "false" : "true"} />
          <button type="submit" disabled={activePending} className={panelSecondaryButtonClass}>
            {activePending ? "Kaydediliyor..." : active ? "Pasif yap" : "Tekrar aktif yap"}
          </button>
        </form>
      </div>
      {message ? <PanelMessage kind="error">{message}</PanelMessage> : null}
    </div>
  );
}
