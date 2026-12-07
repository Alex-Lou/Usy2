import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../../lib/api/client";
import { ago } from "../couple/time";
import { DEVICES_CHANGED, fetchDevices, removeDevice, type DevicesView, type TrustedDevice } from "../devices/api";
import { Icon } from "../../components/ui/Icon";
import { Neon } from "../../components/ui/Neon";

/**
 * « Appareils de confiance », for the guardian alone (account n°1; nothing shows for the other
 * account): the devices of both accounts where the password alone opens (server: auth/Devices).
 * Removing one logs it out at once and stops its notifications; it will have to be approved again.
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

  async function remove(d: TrustedDevice) {
    const whose = d.mine ? "" : ` (${d.account})`;
    if (!window.confirm(`Retirer « ${d.label} »${whose} ? Il sera déconnecté tout de suite et devra être validé à nouveau.`)) return;
    setRemoving(d.id);
    try {
      await removeDevice(d.id);
      reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible pour l'instant. Réessaie.");
    } finally {
      setRemoving(null);
    }
  }

  if (view && !view.manager) return null; // the other account: devices are the guardian's business

  const accounts = view ? [...new Set(view.devices.map((d) => d.account))] : [];
  return (
    <section className="card flex flex-col gap-3 p-4" aria-label="Appareils de confiance">
      <div>
        <h2 className="flex items-center gap-2 font-semibold"><Icon name="lock" glass size={18} className="text-primary" /> Appareils de confiance</h2>
        <p className="text-xs text-text-muted">
          Sur ces appareils, le mot de passe suffit. Ailleurs, c'est toi qui valides en touchant le bon nombre, pour nos
          deux comptes.
        </p>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {!view && !error && <p className="text-sm text-text-muted">Chargement…</p>}
      {view && view.devices.length === 0 && <p className="text-sm text-text-muted">Aucun pour l'instant.</p>}
      {accounts.map((account) => (
        <div key={account}>
          <h3 className="text-xs font-bold uppercase tracking-wide text-text-muted">{account}</h3>
          <ul className="flex flex-col">
            {view!.devices
              .filter((d) => d.account === account)
              .map((d) => (
                <li key={d.id} className="flex items-center gap-3 border-t border-border py-2.5 first:border-t-0">
                  <span className="grid w-7 place-items-center text-primary" aria-hidden="true">
                    <Icon name={/memochat|memocat|wuos|android|ios/i.test(d.label) ? "phone" : "laptop"} glass size={20} />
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
                      onClick={() => remove(d)}
                      className="rounded-token-sm border border-border px-2.5 py-1.5 text-xs font-semibold press hover:border-danger/60 disabled:opacity-60"
                    >
                      Retirer
                    </button>
                  )}
                </li>
              ))}
          </ul>
        </div>
      ))}
      {view && view.requests.length > 0 && (
        <p className="rounded-token-sm border border-border bg-surface-2 p-2.5 text-xs">
          <Neon name="demande" size={16} className="mr-1" />{view.requests.length === 1 ? "Une demande attend" : `${view.requests.length} demandes attendent`} : elle s'affiche par-dessus l'app.
        </p>
      )}
    </section>
  );
}
