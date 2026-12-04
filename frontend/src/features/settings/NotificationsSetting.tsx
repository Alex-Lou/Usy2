import { useEffect, useState } from "react";
import { FeelToggle } from "../../components/layout/FeelToggle";
import { isCapacitorApp } from "../../lib/native";
import { needsHomeScreenInstall } from "../notifications/push";
import { currentPermission, enableSystemNotifications, systemPermission } from "../notifications/systemNotify";

type Permission = NotificationPermission | "unsupported";

/** What the category's summary says of this device's alerts. */
export const PERMISSION_SUMMARY: Record<Permission, string> = {
  granted: "Activées sur cet appareil",
  default: "À activer sur cet appareil",
  denied: "Bloquées sur cet appareil",
  unsupported: "Pas sur cet appareil",
};

/** This device's alerts (as in the bell's list) and « Sons et vibrations » (as in the menu, before). */
export function NotificationsSetting({ onPermission }: { onPermission?: (p: Permission) => void }) {
  const [permission, setPermission] = useState<Permission>(systemPermission);

  useEffect(() => {
    void currentPermission().then(setPermission).catch(() => {}); // in the apps: Android's answer
  }, []);
  useEffect(() => onPermission?.(permission), [permission, onPermission]);

  return (
    <>
      <div className="card flex flex-col gap-2 p-4">
        <div className="flex items-center gap-3">
          <span className="flex-1 text-sm font-semibold">Les alertes sur cet appareil</span>
          {permission === "default" ? (
            <button type="button" onClick={() => void enableSystemNotifications().then(setPermission)} className="rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary press">
              Activer
            </button>
          ) : (
            <span className="text-xs text-text-muted">{PERMISSION_SUMMARY[permission]}</span>
          )}
        </div>
        {permission === "denied" && (
          <p className="text-[11px] text-text-muted">
            {isCapacitorApp()
              ? "Réautorise-les dans Réglages › Applis › MemoCat › Notifications."
              : "Réautorise-les dans les réglages du navigateur, pour ce site."}
          </p>
        )}
        {permission === "unsupported" && needsHomeScreenInstall() && (
          <p className="text-[11px] text-text-muted">
            Sur iPhone : Partager → « Sur l'écran d'accueil », puis ouvre MemoCat depuis l'icône.
          </p>
        )}
      </div>
      <div className="card flex flex-col gap-2 p-4">
        <span className="text-sm font-semibold">Sons et vibrations</span>
        <FeelToggle />
        <p className="text-[11px] text-text-muted">Dans l'appli seulement : les notifications du téléphone gardent leur son.</p>
      </div>
    </>
  );
}
