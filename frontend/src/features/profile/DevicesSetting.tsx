import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../../lib/api/client";
import { ago } from "../couple/time";
import { DEVICES_CHANGED, fetchDevices, removeDevice, type DevicesView } from "../devices/api";

/**
 * « Mes appareils » : the devices where my password alone opens (server: auth/Devices). Removing
 * one logs it out at once and stops its notifications; it will have to be approved again.
 */
export function DevicesSetting() {
  const [view, setView] = useState<DevicesView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);

  const reload = useCallback(() => {
    fetchDevices()
      .then((v) => {
        setView(v);
        setError(null);
      })
      .catch(() => setError("Liste indisponible pour l'instant."));
  }, []);

  useEffect(() => {
    reload();
    window.addEventListener(DEVICES_CHANGED, reload);
    return () => window.removeEventListener(DEVICES_CHANGED, reload);
  }, [reload]);

  async function remove(id: number, label: string) {
    if (!window.confirm(`Retirer « ${label} » ? Il sera déconnecté tout de suite et devra être validé à nouveau.`)) return;
    setRemoving(id);
    try {
      await removeDevice(id);
      reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible pour l'instant. Réessaie.");
    } finally {
      setRemoving(null);
    }
  }

  return (
    <section className="card flex flex-col gap-3 p-4" aria-label="Mes appareils">
      <div>
        <h2 className="font-semibold">🔐 Mes appareils de confiance</h2>
        <p className="text-xs text-text-muted">
          Sur ces appareils, ton mot de passe suffit. Ailleurs, il faut aussi toucher le bon nombre sur l'un d'eux.
        </p>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {!view && !error && <p className="text-sm text-text-muted">Chargement…</p>}
      {view && (
        <ul className="flex flex-col">
          {view.devices.map((d) => (
            <li key={d.id} className="flex items-center gap-3 border-t border-border py-2.5 first:border-t-0">
              <span className="w-7 text-center text-xl" aria-hidden="true">
                {/memochat|memocat|android|ios/i.test(d.label) ? "📱" : "💻"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">
                  {d.label}
                  {d.current && (
                    <span className="ml-2 rounded-md border border-primary/50 px-1.5 text-[10.5px] font-bold text-primary">cet appareil</span>
                  )}
                </span>
                <span className="text-xs text-text-muted">Dernière connexion {ago(d.lastSeenAt)}</span>
              </span>
              {!d.current && (
                <button
                  type="button"
                  disabled={removing === d.id}
                  onClick={() => remove(d.id, d.label)}
                  className="rounded-token-sm border border-border px-2.5 py-1.5 text-xs font-semibold press hover:border-danger/60 disabled:opacity-60"
                >
                  Retirer
                </button>
              )}
            </li>
          ))}
          {view.devices.length === 0 && <li className="text-sm text-text-muted">Aucun pour l'instant.</li>}
        </ul>
      )}
      {view && view.requests.length > 0 && (
        <p className="rounded-token-sm border border-border bg-surface-2 p-2.5 text-xs">
          ⏳ {view.requests.length === 1 ? "Une demande attend" : `${view.requests.length} demandes attendent`} : elle s'affiche par-dessus l'app.
        </p>
      )}
    </section>
  );
}
