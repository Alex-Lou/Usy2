import { useEffect, useState } from "react";
import { getNewsPrefs, getNewsSources, giveMyNews, saveNewsPrefs, type NewsGift, type NewsPrefs, type NewsSource } from "../news/api";
import { NewsSettings } from "../news/NewsSettings";
import { Icon } from "../../components/ui/Icon";
import { useAuth } from "../auth/useAuth";
import { getAllProfiles } from "./api";
import { useIsFirstAccount } from "./DiagSetting";

/**
 * 📰 "Actus", for me only: off, the feed is just ours; on, a second tab
 * appears in MY feed with the sources I pick there. The other person's feed
 * never changes.
 */
export function NewsSetting() {
  const [prefs, setPrefs] = useState<NewsPrefs | null>(null);
  const [sources, setSources] = useState<NewsSource[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getNewsPrefs().then(setPrefs).catch(() => setError("Réglage indisponible pour le moment."));
    getNewsSources().then(setSources).catch(() => {});
  }, []);

  async function toggle() {
    if (!prefs) return;
    setBusy(true);
    setError(null);
    try {
      setPrefs(await saveNewsPrefs({ ...prefs, enabled: !prefs.enabled }));
    } catch {
      setError("Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }

  const on = !!prefs?.enabled;
  return (
    <section className="card flex flex-col gap-3 p-4" aria-label="Actus">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-semibold"><Icon name="news" glass size={18} className="text-primary" /> Pour toi : onglet Actus dans ton fil</h2>
          <p className="text-xs text-text-muted">
            Articles de sites geek et posts publics (Bluesky, Mastodon, Reddit, X), dans un second onglet de <strong>ton</strong> fil seulement. Notre fil à deux ne change pas.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Onglet Actus dans mon fil"
          onClick={toggle}
          disabled={!prefs || busy}
          className={"relative mt-1 h-7 w-12 shrink-0 rounded-full border transition press disabled:opacity-50 " + (on ? "border-primary btn-brand" : "border-border bg-surface-2")}
        >
          <span className={"absolute top-0.5 rounded-full bg-white shadow transition-all " + (on ? "left-[1.45rem]" : "left-0.5")} style={{ width: 22, height: 22 }} />
        </button>
      </div>
      {on && prefs && (
        <>
          <p className="text-xs text-primary">C'est activé : tes actus sont dans le fil, onglet « Actus ». Tes sources, ici ou dans l'onglet :</p>
          <NewsSettings sources={sources} prefs={prefs} onSaved={setPrefs} />
        </>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <GiveMine />
    </section>
  );
}

const count = (n: number, one: string) => `${n} ${one}${n > 1 ? "s" : ""}`;

/** What « Donner mes sites » did, in words. */
function giftWords(g: NewsGift): string {
  const added = g.sources + g.follows === 0
    ? `${g.to} avait déjà tous tes sites et tes comptes`
    : `${[g.sources ? count(g.sources, "site") : "", g.follows ? count(g.follows, "compte") : ""].filter(Boolean).join(" et ")} ajouté${g.sources + g.follows > 1 ? "s" : ""} chez ${g.to}`;
  const left = g.notFitting ? ` ${count(g.notFitting, "compte")} non ajouté${g.notFitting > 1 ? "s" : ""} : elle en suit déjà le maximum (20).` : "";
  return `C'est fait : ${added}, et son onglet Actus est allumé.${left}`;
}

/**
 * 🎁 Account n°1 alone: his sites and accounts added to the other one's (nothing of theirs removed),
 * their tab switched on. Theirs stays theirs afterwards: they add, take out or switch off as they like.
 * Pressed again later: only what he added since. Never his own Reddit feed.
 */
function GiveMine() {
  const first = useIsFirstAccount();
  const { user } = useAuth();
  const [partner, setPartner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!first) return;
    let alive = true;
    getAllProfiles()
      .then((all) => alive && setPartner(all.find((p) => p.userId !== user?.id)?.displayName ?? null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [first, user?.id]);

  async function give() {
    setBusy(true);
    setDone(null);
    setError(null);
    try {
      setDone(giftWords(await giveMyNews()));
    } catch {
      setError("Ça n'est pas passé. Réessaie.");
    } finally {
      setBusy(false);
    }
  }

  if (!first) return null;
  const who = partner ?? "l'autre";
  return (
    <div className="flex flex-col gap-2 rounded-token border border-border p-3">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Icon name="gift" size={16} className="text-primary" /> Donner mes sites à {who}
      </p>
      <p className="text-xs text-text-muted">
        Tes sites et tes comptes s'ajoutent aux siens, et son onglet Actus s'allume. Rien des siens n'est retiré : ensuite, elle ajoute, retire ou éteint ce qu'elle veut. Ton fil Reddit perso reste à toi. Réappuie plus tard pour lui donner tes nouveaux.
      </p>
      <button type="button" onClick={() => void give()} disabled={busy} className="btn-brand press self-start rounded-token px-4 py-1.5 text-sm font-semibold disabled:opacity-60">
        {busy ? "Envoi…" : `Donner mes sites à ${who}`}
      </button>
      {done && <p role="status" className="text-xs text-primary">{done}</p>}
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}
