import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AppCredit } from "../../components/layout/AppCredit";
import { ApiError } from "../../lib/api/client";
import { checkForNewScreens, restartOnNewScreens, useLiveUpdate } from "../../lib/appUpdate";
import { isCapacitorApp } from "../../lib/native";
import { sendTestPush } from "../notifications/push";
import { Avatar } from "../../components/ui/Avatar";
import { Icon } from "../../components/ui/Icon";
import type { Asset } from "../../lib/api/assets";
import type { Profile } from "../profile/types";
import { MediaGallery } from "./MediaGallery";
import type { MediaItem } from "./mediaApi";

/**
 * The other one's card, from their name in the conversation: their MemoCat
 * profile, the search, and MemoCat itself, one tap each; below, the media
 * of the conversation (see MediaGallery), which can be picked to download
 * or delete: the card then makes room for them.
 */
export function InfoView({ partner, onBack, onSearch, onOpenPhotos, onOpenMessage }: {
  partner: Profile | null;
  onBack: () => void;
  onSearch: () => void;
  onOpenPhotos: (photos: Asset[], index: number) => void;
  onOpenMessage: (messageId: number) => void;
}) {
  const name = partner?.displayName ?? "…";
  const [picked, setPicked] = useState<MediaItem[] | null>(null); // null: not selecting
  const selecting = picked !== null;
  const scroller = useRef<HTMLDivElement>(null);
  // The card makes room for the media (or comes back): start from the top.
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 }); // (recent browsers return a promise: not a cleanup)
  }, [selecting]);
  return (
    <>
      <header className="msg-bar flex shrink-0 items-center gap-2 px-2 py-2">
        {picked ? (
          <>
            <button type="button" onClick={() => setPicked(null)} aria-label="Annuler la sélection" className="grid h-10 w-10 place-items-center rounded-full press">
              <Icon name="x" size={22} />
            </button>
            <h1 className="text-[15px] font-bold" aria-live="polite">
              {picked.length === 0 ? "Sélectionne des médias" : `${picked.length} sélectionné${picked.length > 1 ? "s" : ""}`}
            </h1>
          </>
        ) : (
          <>
            <button type="button" onClick={onBack} aria-label="Retour" className="grid h-10 w-10 place-items-center rounded-full press">
              <Icon name="chevronLeft" size={22} />
            </button>
            <h1 className="text-[15px] font-bold">Infos</h1>
          </>
        )}
      </header>
      <div ref={scroller} className={"flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto px-4 pb-8 " + (picked ? "pt-1" : "pt-8")}>
        {!picked && (
          <>
            {partner && <Avatar name={partner.displayName} size={96} assetId={partner.avatarAssetId} framing={partner.avatarFraming} />}
            <h2 className="mt-3 text-[22px] font-bold tracking-tight">{name}</h2>
            <div className="mt-6 grid w-full max-w-sm grid-cols-3 gap-2.5">
              {partner && <Action to={`/profile/${partner.userId}`} icon="user" label="Son profil" />}
              <button type="button" onClick={onSearch} className="msg-field flex flex-col items-center gap-1 rounded-2xl px-1 py-3 text-xs font-semibold press">
                <Icon name="search" size={21} className="text-primary" />
                Rechercher
              </button>
              <Action to="/" icon="home" label="MemoCat" />
            </div>
          </>
        )}
        <MediaGallery partnerName={name} picked={picked} onPick={setPicked} onOpenPhotos={onOpenPhotos} onOpenMessage={onOpenMessage} />
        {!picked && <NotifTest />}
        {!picked && isCapacitorApp() && <AppVersion />}
        {!picked && <AppCredit app="MemoChat" withVersion={!isCapacitorApp()} />}
      </div>
    </>
  );
}

function Action({ to, icon, label }: { to: string; icon: "user" | "home"; label: string }) {
  return (
    <Link to={to} className="msg-field flex flex-col items-center gap-1 rounded-2xl px-1 py-3 text-xs font-semibold press">
      <Icon name={icon} size={21} className="text-primary" />
      {label}
    </Link>
  );
}

const UPDATE_STATUS = {
  idle: "…",
  upToDate: "à jour",
  downloading: "téléchargement de la nouvelle version…",
  ready: "nouvelle version prête",
  restarting: "mise à jour…",
  unreachable: "serveur injoignable",
  failed: "échec",
} as const;

/**
 * MemoChat only, discreet: the app's number, the version of its screens and the server's,
 * so an update is seen arriving (see appUpdate.ts). « Vérifier » asks the server now.
 */
function AppVersion() {
  const live = useLiveUpdate();
  const short = (version: string | null) => version?.slice(0, 7) ?? "?";
  return (
    <div className="mt-6 w-full max-w-sm text-center text-[11px] leading-relaxed text-text-muted">
      <p>
        MemoChat{live.apk ? ` v${live.apk}` : ""} · écrans {short(live.running)} · serveur {short(live.latest)}
      </p>
      <p role="status">
        {UPDATE_STATUS[live.status]}
        {live.error && ` : ${live.error}`}
      </p>
      {live.status === "ready" ? (
        <button type="button" onClick={() => void restartOnNewScreens()} className="mt-1 font-semibold text-primary press">
          Redémarrer
        </button>
      ) : (
        <button type="button" onClick={checkForNewScreens} disabled={live.status === "downloading"} className="mt-1 font-semibold text-primary press disabled:opacity-50">
          Vérifier
        </button>
      )}
    </div>
  );
}

/**
 * 🔔 Checks the whole way to this phone: the server sends a notification a few
 * seconds later, looked at or not, time to leave the app or lock the screen.
 */
function NotifTest() {
  const [state, setState] = useState<{ busy: boolean; text: string | null }>({ busy: false, text: null });

  async function run() {
    setState({ busy: true, text: null });
    try {
      const { devices, inSeconds } = await sendTestPush();
      setState({
        busy: false,
        text: devices === 0
          ? "Ce téléphone n'est inscrit nulle part : touche « Activer » dans la conversation."
          : `Envoyée dans ${inSeconds} s : quitte l'app ou verrouille ton téléphone, elle doit sonner.`,
      });
    } catch (e) {
      setState({ busy: false, text: e instanceof ApiError ? e.message : "Le test n'a pas pu partir, réessaie." });
    }
  }

  return (
    <div className="mt-6 w-full max-w-sm">
      <button type="button" onClick={() => void run()} disabled={state.busy} className="msg-field flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold press disabled:opacity-60">
        <Icon name="bell" size={18} className="text-primary" />
        {state.busy ? "Envoi…" : "Tester les notifications"}
      </button>
      {state.text && <p role="status" className="mt-2 px-1 text-center text-xs text-text-muted">{state.text}</p>}
    </div>
  );
}
