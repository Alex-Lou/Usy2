import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { LiveToast } from "../../components/layout/LiveToast";
import { useNewVersion } from "../../components/layout/UpdateBanner";
import { installApk, restartOnNewScreens, useApkUpdate, useLiveUpdate } from "../../lib/appUpdate";
import { ImageViewer } from "../../components/photo/ImageViewer";
import { DeviceRequests } from "../devices/DeviceRequests";
import { NotificationsListener } from "../notifications/NotificationsListener";
import { Avatar } from "../../components/ui/Avatar";
import { Icon } from "../../components/ui/Icon";
import { NeonScreen } from "../../components/ui/NeonCat";
import type { Asset } from "../../lib/api/assets";
import { flashElement } from "../../lib/flash";
import { useAuth } from "../auth/useAuth";
import { MOJILAB_READY, useMojilabHint } from "../mojilab/hint";

/** (⚗) Mojilab, loaded only when opened (its engine and its screens). */
const MojilabScreen = lazy(() => import("../mojilab/MojilabScreen"));
import type { Message } from "../chat/types";
import { getAllProfiles } from "../profile/api";
import type { Profile } from "../profile/types";
import { CallScreen } from "../calls/CallScreen";
import { StonePawButton } from "../calls/CallButtons";
import { nativeCallOver, setConversationShown, stopNativeRinging } from "../calls/callBridge";
import { useCall } from "../calls/useCall";
import { Composer } from "./Composer";
import { MsgIcon } from "./icons";
import { InfoView } from "./InfoView";
import { useMessageColors } from "./messageColors";
import { useMessagesLook } from "./useMessagesLook";
import { ChatBackdrop } from "./ChatBackdrop";
import { useMessageBackground } from "./messageBackground";
import { BubbleFxLayer, TypingPaws } from "./scene/BubbleFx";
import { BubbleSparksLayer } from "./scene/BubbleSparks";
import { useMessageFx, useMessageScene, useMessageSky, useMessageSparks } from "./scene/messageScene";
import { SKY_LEVELS, figureOf, useMyFigures } from "./scene/sky";
import { SceneLayer } from "./scene/SceneLayer";
import { setSharePartner } from "./shareInbox";
import { MessagesLogin } from "./MessagesLogin";
import { NotifPrompt } from "./NotifPrompt";
import { CallSetupPrompt } from "../calls/CallSetupPrompt";
import { OptionsView } from "./OptionsView";
import { calmQuiet, useCalm } from "./calm";
import { CalmPanel } from "./CalmPanel";
import { feel } from "../../lib/feel";
import { SandboxMark } from "./OwnerTools";
import { asMessage, readEcho, useSandbox } from "./sandbox";
import { useQuiet } from "./quiet";
import { SearchView } from "./SearchView";
import { Thread } from "./Thread";
import { useTilt } from "./tilt";
import { useConversation } from "./useConversation";
import { KaomojiBurst } from "./KaomojiBurst";
import { askWorkshop } from "./kaomoji";
import { useOurs } from "./kaomojiOurs";
import { loadAll, useCatalogueWhole } from "./kaomojiCatalogue";
import { warmKaomoji } from "./KaomojiDrawer";
import { CybwujiCompanion } from "./cybwuji/Companion";
import { useCybwuji } from "./cybwuji/settings";
import { sendSticker } from "../mojilab/sent";
import { keepCreation } from "../mojilab/store";
import { shouldReopen } from "../mojilab/draft";
import type { Recipe } from "../mojilab/render/recipe";
import { rememberReaction } from "./reactionEmojis";

const SEEK_PAGES = 10; // how far back a search result or a link may send us (10 × 30 messages)


/**
 * 💬 Messages, the app apart: the one conversation, sober, without MemoCat's
 * tabs and toys. Same account, same messages, live. Where we are lives in the
 * URL (?v=search, ?v=info, ?m=42 for a message), so « back » works, in the
 * browser as in the Android app.
 */
export function MessagesApp() {
  useMessagesLook();
  useTilt(); // the glass follows the phone's tilt
  const { user, loading } = useAuth();
  if (loading) return <NeonScreen app="MemoChat" />;
  if (!user) return <MessagesLogin />;
  return <Conversation />;
}

function Conversation() {
  return (
    <>
      {/* Like MemoCat: the server knows this screen is looked at (no push meanwhile), new bell entries come live. */}
      <NotificationsListener />
      <DeviceRequests />
      <LiveToast />
      <ConversationScreen />
    </>
  );
}

/**
 * The MemoChat app's own incoming calls (see calls/callBridge.ts): the phone does not ring as well
 * while the conversation is on screen (it rings here), stops ringing once the call is shown,
 * leaves the lock screen once there is no call, and a call answered from its notification
 * (?call=…&answer=1) is picked up here at once.
 */
function useNativeCalls(call: ReturnType<typeof useCall>, loaded: boolean, answerId: number | null, forgetAnswer: () => void) {
  useEffect(() => {
    void setConversationShown(true);
    return () => void setConversationShown(false);
  }, []);
  useEffect(() => {
    const quiet = () => {
      if (call.phase === "incoming" && document.visibilityState === "visible") void stopNativeRinging();
    };
    quiet();
    document.addEventListener("visibilitychange", quiet);
    return () => document.removeEventListener("visibilitychange", quiet);
  }, [call.phase]);
  // No call ringing or going on in the conversation any more (not merely « not on this screen »:
  // picking up passes through that for an instant).
  const noCall = loaded && !call.call;
  useEffect(() => {
    if (noCall) void nativeCallOver();
  }, [noCall]);
  const answered = useRef<number | null>(null);
  useEffect(() => {
    if (!answerId || call.phase !== "incoming" || call.call?.id !== answerId || answered.current === answerId) return;
    answered.current = answerId;
    forgetAnswer();
    void call.accept();
  }, [answerId, call, forgetAnswer]);
}

/** (⚗) Mojilab already opened again by itself since the app started. */
let reopenedMojilab = false;

function ConversationScreen() {
  const { user } = useAuth();
  // Mojilab, the first time: ⋮ pulses, then its entry in Options shines (hint.ts).
  const hint = useMojilabHint(user?.id);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const view = params.get("v");
  // (⚗) The app reloaded under Mojilab (new screens, or Android closed it): back in it, its work as it
  // was (mojilab/draft.ts), Options behind it as when it was opened. Once per launch.
  useEffect(() => {
    if (!MOJILAB_READY || reopenedMojilab || !user) return;
    reopenedMojilab = true;
    if (view === null && shouldReopen(user.id)) {
      setParams({ v: "options" });
      setParams({ v: "mojilab" });
    }
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  const target = Number(params.get("m")) || null;
  // Search and info were opened over the conversation: closing them goes back to it
  // (same as the phone's back button), not one more step in the history.
  const closeView = () => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : setParams({}, { replace: true }));
  // A search result: back to the conversation first (search leaves the history), then to it.
  const pendingTarget = useRef<number | null>(null);
  const openFound = (id: number) => {
    if ((window.history.state?.idx ?? 0) > 0) {
      pendingTarget.current = id;
      navigate(-1);
    } else setParams({ m: String(id) }, { replace: true });
  };
  useEffect(() => {
    if (view || pendingTarget.current === null) return;
    setParams({ m: String(pendingTarget.current) }, { replace: true });
    pendingTarget.current = null;
  }, [view, setParams]);
  // Once a message from a link is on screen, the address is the conversation again:
  // « back » then leaves Messages instead of seeking that message again.
  const forgetTarget = useCallback(() => setParams((p) => {
    p.delete("m");
    return p;
  }, { replace: true }), [setParams]);
  const muted = useQuiet(user?.id); // 🔕 the guardian's alone (null: not for this account)
  const guardian = muted !== null; // his own tools (sourdine, sandbox) show on his account only
  const wantsSandbox = params.get("c") === "sable";
  const inSandbox = guardian && wantsSandbox; // ✎ his sandbox instead of the conversation
  // Nothing of theirs counts as seen from the sandbox's address, even before his account is known.
  const chat = useConversation(user?.id, !wantsSandbox);
  useOurs(user?.id); // (◕ᴗ◕) « ★ Les nôtres »: known to the bubbles, in their colours
  useCybwuji(user?.id); // (✦) my way with the Cybwuji, read again from my account
  // (◕ᴗ◕) The big catalogue: once the conversation is drawn and the phone idle, every kaomoji of it
  // known to the bubbles too (its colour, its life); they are read again when it comes (once: not
  // for each list the drawer asks for).
  useCatalogueWhole();
  useEffect(() => {
    const idle = (window as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    // The drawer's fonts first (a moment), so its first opening is quick; then the whole catalogue.
    const both = () => void warmKaomoji().catch(() => {}).then(loadAll); // a failed warming never keeps the catalogue away
    const t = window.setTimeout(() => (idle ? idle(both, { timeout: 4000 }) : both()), 1500);
    return () => window.clearTimeout(t);
  }, []);
  const sandbox = useSandbox(inSandbox);
  const accepted = useRef<() => void>(() => {});
  const calm = useCalm(user?.id, () => accepted.current()); // 🕊️ « Calmer le jeu »: the conversation paused both ways
  const [calmBusy, setCalmBusy] = useState(false); // her answer on its way: the card stays for its paws
  const lastCalm = useRef(calm.view);
  if (calm.on) lastCalm.current = calm.view;
  const calmShown = (calm.on || calmBusy) && !inSandbox;
  const [partner, setPartner] = useState<Profile | null>(null);
  const call = useCall({ messages: chat.messages, myId: user?.id, partnerName: partner?.displayName ?? "", onCallSignal: chat.onCallSignal, callSignal: chat.callSignal });
  const newVersion = useNewVersion();
  const colors = useMessageColors(user?.id); // my own colours, chosen in Options
  const background = useMessageBackground(user?.id); // and my own background
  const scene = useMessageScene(user?.id); // and my living scene, on this phone (off unless chosen)
  const fx = useMessageFx(user?.id); // and the effects on the bubbles, on this phone (off unless chosen)
  const sparks = useMessageSparks(user?.id); // and the sparks round the bubbles, for each scene (off unless chosen)
  const sky = useMessageSky(user?.id); // and, for the constellations, the figure and how bright (the Bélier unless chosen)
  const myFigures = useMyFigures(user?.id); // the constellations drawn on this phone
  const skyFigure = figureOf(sky.shown.fig, myFigures.mine);
  const skyK = SKY_LEVELS[sky.shown.level]?.k ?? 1;
  const skyChoice = useMemo(() => ({ fig: scene.shown === "belier" ? skyFigure : null, k: skyK }), [scene.shown, skyFigure, skyK]);
  useNativeCalls(call, chat.loaded, params.get("answer") === "1" ? Number(params.get("call")) || null : null,
    () => setParams((p) => {
      p.delete("call");
      p.delete("answer");
      return p;
    }, { replace: true }));
  const newApk = useApkUpdate(); // MemoChat only: a new app to install
  const live = useLiveUpdate(); // MemoChat only: new screens downloaded
  const [viewing, setViewing] = useState<{ photos: Asset[]; index: number } | null>(null);
  useEffect(() => setViewing(null), [view]); // a photo opened from Infos closes with it (back)
  // The viewer is one more step over the conversation or Infos: the phone's back button closes
  // it and stays where it was opened (see useCloseOnBack in ImageViewer).
  const openPhotos = (photos: Asset[], index: number) => setViewing({ photos, index });
  const closePhoto = () => setViewing(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  // ↑ Older messages: the arrow shows near the top; what is on screen stays where it is when they come.
  const [nearTop, setNearTop] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const keepPlace = useRef<number | null>(null); // the distance from the bottom to keep, while they load

  useEffect(() => {
    getAllProfiles().then((all) => setPartner(all.find((p) => p.userId !== user?.id) ?? null)).catch(() => {});
  }, [user?.id]);
  // In MemoChat: the other one first in Android's share sheet, with their photo.
  useEffect(() => {
    if (partner) void setSharePartner(partner.displayName, partner.avatarAssetId);
  }, [partner]);

  // Pinned to the newest message while photos load and the keyboard opens, unless scrolled up.
  useEffect(() => {
    const scroller = scrollerRef.current;
    const content = contentRef.current;
    if (!scroller || !content || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (stickToBottom.current) scroller.scrollTop = scroller.scrollHeight;
    });
    observer.observe(content);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [view]);

  const loadOlder = useCallback(async () => {
    stickToBottom.current = false;
    const el = scrollerRef.current;
    keepPlace.current = el ? el.scrollHeight - el.scrollTop : null;
    // The browser's own anchoring would move it a second time: this once, only ours.
    if (el) el.style.overflowAnchor = "none";
    try {
      await chat.loadOlder();
    } catch (e) {
      keepPlace.current = null;
      if (el) el.style.overflowAnchor = "";
      throw e;
    }
  }, [chat.loadOlder]);
  // Once they are drawn above, the scroll moves by as much: the same message stays under the finger.
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el || keepPlace.current === null) return;
    el.scrollTop = el.scrollHeight - keepPlace.current;
    keepPlace.current = null;
    requestAnimationFrame(() => (el.style.overflowAnchor = "")); // photos loading later: the browser keeps them in place again
  }, [chat.messages]);
  // A short conversation (nothing to scroll) is near the top from the start.
  useEffect(() => {
    const el = scrollerRef.current;
    if (el) setNearTop(el.scrollTop < 320);
  }, [chat.messages, chat.hasOlder]);
  const showOlder = () => {
    if (loadingOlder) return;
    setLoadingOlder(true);
    loadOlder()
      .catch(() => setNotice("Les messages plus anciens ne se chargent pas. Réessaie."))
      .finally(() => setLoadingOlder(false));
  };

  // ?m=42 (a search result, a notification): bring that message into view,
  // loading older pages as needed, a bounded number of times.
  const seek = useRef<{ id: number; pages: number; busy: boolean; done: boolean } | null>(null);
  const [seekTick, setSeekTick] = useState(0);
  useEffect(() => {
    if (!target || view || !chat.loaded) return;
    if (seek.current?.id !== target) seek.current = { id: target, pages: 0, busy: false, done: false };
    const s = seek.current;
    if (s.done || s.busy) return;
    if (chat.messages.some((m) => m.id === target)) {
      s.done = true;
      stickToBottom.current = false;
      requestAnimationFrame(() => flashElement(`msg-${target}`));
      forgetTarget();
    } else if (chat.hasOlder && s.pages < SEEK_PAGES) {
      s.pages++;
      s.busy = true;
      loadOlder()
        .catch(() => (s.done = true))
        .finally(() => {
          s.busy = false;
          setSeekTick((t) => t + 1);
        });
    } else {
      s.done = true;
      setNotice("Ce message est trop ancien pour être affiché ici.");
      forgetTarget();
    }
  }, [target, view, chat.loaded, chat.messages, chat.hasOlder, loadOlder, seekTick, forgetTarget]);

  useEffect(() => {
    if (call.error) setNotice(call.error);
  }, [call.error]);
  useEffect(() => {
    if (sandbox.error) setNotice(sandbox.error);
  }, [sandbox.error]);

  // ✎ To the sandbox and back (one step in the history: « back » returns to the conversation).
  const pickConversation = (toSandbox: boolean) => {
    if (toSandbox === inSandbox) return;
    setReplyTo(null);
    setEditing(null);
    stickToBottom.current = true;
    if (toSandbox) setParams({ c: "sable" });
    else if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else setParams({}, { replace: true });
  };
  const theirLast = [...chat.messages].reverse().find((m) => m.sender.id !== user?.id);
  const unreadAway = inSandbox && !!theirLast && !theirLast.readAt; // they wrote while I was in the sandbox

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(t);
  }, [notice]);

  const partnerName = partner?.displayName ?? "…";
  accepted.current = () => {
    setNotice(`💚 ${partnerName} veut bien parler calmement : la conversation est rouverte.`);
    feel.notify();
  };
  // 🕊️ Paused: no call either way, said instead.
  const calmCall = () => setNotice(calm.view.mine ? "La conversation est en pause : rouvre-la dans ⋮ › Options."
    : calm.view.phase === "QUIET" ? calmQuiet(partnerName) : `Pour appeler ${partnerName}, choisis d'abord de parler calmement 💚`);
  const startCall = (video: boolean) => (calm.on ? calmCall() : void call.start(video));
  const callLayer = <CallScreen call={call} partner={partner} />; // over every view
  // Behind every view: my background, then my living scene over it (nothing when it is off).
  const backdrop = (
    <>
      <ChatBackdrop background={background.shown} />
      <SceneLayer scene={call.call ? null : scene.shown} sky={skyChoice} /> {/* never during a call: all the phone for it */}
      <BubbleFxLayer on={fx.shown} />
      <BubbleSparksLayer on={!call.call && scene.shown !== null && sparks.shown.includes(scene.shown)} />
      {/* (◕ᴗ◕) A kaomoji alone, as it arrives, or a capsule touched: out of the screen, then back. */}
      <KaomojiBurst contentOf={(id) => chat.messages.find((m) => m.id === id)?.content ?? null} />
    </>
  );
  const viewer = viewing && (
    <ImageViewer
      asset={viewing.photos[viewing.index]}
      onClose={closePhoto}
      gallery={viewing.photos.length > 1 ? { index: viewing.index, count: viewing.photos.length, onGo: (index) => setViewing({ ...viewing, index }) } : undefined}
    />
  );

  /**
   * (⚗) Sent from Mojilab: a sticker frozen on the server, its code as the message (and ready to react
   * with); a kaomoji as its text. Then back in the conversation, past Options (and a sheet left open).
   */
  const sendFromMojilab = async (r: Recipe) => {
    const text = r.kind === "sticker" ? await sendSticker(r) : r.text;
    if (r.kind === "sticker") rememberReaction(text);
    stickToBottom.current = true;
    chat.send(text, [], null);
    const idx = window.history.state?.idx ?? 0;
    const sheet = window.history.state?.sheet ? 1 : 0;
    if (idx >= 2) window.history.go(-(2 + sheet));
    else setParams({}, { replace: true });
  };

  if (view === "search") {
    return (
      <div className="msg-app">
        {backdrop}
        <SearchView myName={user?.displayName ?? ""} onBack={closeView} onOpen={openFound} />
        {callLayer}
      </div>
    );
  }
  if (view === "mojilab" && MOJILAB_READY) {
    return (
      <div className="msg-app">
        <Suspense fallback={null}>
          <MojilabScreen userId={user?.id} onBack={closeView} send={{ to: partnerName, onSend: sendFromMojilab }} />
        </Suspense>
        {callLayer}
      </div>
    );
  }
  if (view === "options") {
    return (
      <div className="msg-app">
        {backdrop}
        <OptionsView
          saved={colors.colors} onSave={colors.save} savedBackground={background.background} onSaveBackground={background.save}
          savedScene={scene.scene} onSaveScene={scene.save} savedFx={fx.fx} onSaveFx={fx.save} savedSparks={sparks.sparks} onSaveSparks={sparks.save} savedSky={sky.sky} onSaveSky={sky.save} myFigures={myFigures} onBack={closeView} partnerName={partnerName}
          myName={user?.displayName ?? ""}
          calm={{ view: calm.view, start: calm.start, reopen: calm.reopen }} // 🕊️ either of the two calms things down
          onOpenWorkshop={() => {
            askWorkshop(); // (◕ᴗ◕) the drawer opens on « ✎ Créer », back in the conversation
            closeView();
          }}
          // ✎ His own tools, on his account alone; the sandbox opens in place of Options (or back to it).
          mojilab={MOJILAB_READY ? {
            fresh: hint.entry,
            onOpen: () => {
              hint.opened();
              setParams({ v: "mojilab" }); // over Options: the back button comes back to them
            },
          } : null}
          owner={muted === null ? null : {
            muted,
            onOpenSandbox: () => (wantsSandbox ? closeView() : setParams({ c: "sable" }, { replace: true })),
          }}
        />
        {callLayer}
      </div>
    );
  }
  if (view === "info") {
    return (
      <div className="msg-app">
        {backdrop}
        <InfoView
          partner={partner}
          onBack={closeView}
          onSearch={() => setParams({ v: "search" }, { replace: true })}
          onOpenPhotos={openPhotos}
          onOpenMessage={openFound}
        />
        {viewer}
        {callLayer}
      </div>
    );
  }

  const status = inSandbox ? (unreadAway ? `nouveau message de ${partnerName}` : "juste moi, pour essayer") : chat.typing ? "écrit…" : chat.slow ? "Connexion…" : null;
  const photo = partner ? (
    <Avatar name={partner.displayName} size={40} assetId={partner.avatarAssetId} framing={partner.avatarFraming} />
  ) : (
    <span className="h-10 w-10 rounded-full bg-surface" aria-hidden="true" />
  );
  const statusLine = status && <span className={"block text-[12.5px] " + (chat.typing && !inSandbox ? "text-primary" : "text-text-muted")} aria-live="polite">{status}</span>;
  return (
    <div className="msg-app">
      {backdrop}
      <header className="msg-bar msg-bar--top shrink-0">
        <div className="mx-auto flex max-w-3xl items-center gap-2 py-2.5 pl-3 pr-1.5">
        {inSandbox ? (
          // ✎ His sandbox (opened from Options): ‹ back to the conversation, with a dot when the other one wrote.
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={() => pickConversation(false)}
              aria-label={unreadAway ? `Revenir à la conversation · nouveau message de ${partnerName}` : "Revenir à la conversation"}
              className="relative -ml-1.5 grid h-10 w-9 shrink-0 place-items-center rounded-full press"
            >
              <Icon name="chevronLeft" size={22} />
              {unreadAway && <span className="msg-unread-dot absolute right-0.5 top-1.5" aria-hidden="true" />}
            </button>
            <SandboxMark size={40} />
            <span className="min-w-0 leading-tight">
              <b className="block truncate text-base font-bold tracking-tight">Bac à sable</b>
              {statusLine}
            </span>
          </div>
        ) : (
          <button type="button" onClick={() => setParams({ v: "info" })} className="flex min-w-0 flex-1 items-center gap-3 text-left press" aria-label={`Infos sur ${partnerName}`}>
            <span data-cyb-photo className="shrink-0">{photo}</span>
            <span className="min-w-0 leading-tight">
              <b data-cyb-name className="block truncate text-base font-bold tracking-tight">{partnerName}</b>
              {statusLine}
            </span>
          </button>
        )}
        {!inSandbox && <span className="msg-calls">
          <StonePawButton label="Appel vocal" onClick={() => startCall(false)}><MsgIcon name="phone" size={14} /></StonePawButton>
          <StonePawButton label="Appel vidéo" onClick={() => startCall(true)}><MsgIcon name="video" size={14} /></StonePawButton>
        </span>}
        {!inSandbox && (
          <button type="button" onClick={() => setParams({ v: "search" })} aria-label="Rechercher" className="grid h-10 w-10 place-items-center rounded-full press">
            <Icon name="search" size={21} />
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            hint.seenOptions();
            setParams(inSandbox ? { v: "options", c: "sable" } : { v: "options" });
          }}
          aria-label="Options"
          className={"-ml-1.5 grid h-10 w-8 place-items-center rounded-full press " + (hint.dots ? "mojilab-hint" : "")}
        >
          <MsgIcon name="dots" size={21} strokeWidth={3.2} />
        </button>
        </div>
      </header>

      <NotifPrompt />
      <CallSetupPrompt />

      <div className="relative flex min-h-0 flex-1 flex-col">
      <CybwujiCompanion hidden={inSandbox || calm.on || !!call.call} me={user?.id} partner={partner?.userId} partnerName={partnerName} /> {/* (✦) my companion: behind the conversation (over my scene), the bubbles are its perches */}
      {!inSandbox && chat.hasOlder && nearTop && (
        // ↑ Light, over the conversation: the page before loads above, nothing moves.
        <button
          type="button"
          onClick={showOlder}
          disabled={loadingOlder}
          aria-label="Charger les messages plus anciens"
          className="msg-field absolute left-1/2 top-3 z-[5] grid h-9 w-9 -translate-x-1/2 place-items-center rounded-full opacity-75 backdrop-blur-sm animate-pop press hover:opacity-100 disabled:opacity-60"
        >
          <Icon name="arrowUp" size={18} className={loadingOlder ? "animate-pulse" : ""} />
        </button>
      )}
      <div
        ref={scrollerRef}
        className="msg-scroll-fade min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3" // never sideways (no bottom scrollbar)
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          setNearTop(el.scrollTop < 320);
        }}
      >
        {/* With older messages to load, a little room on top: the ↑ sits there, over nothing. */}
        <div ref={contentRef} className={"mx-auto flex min-h-full max-w-3xl flex-col justify-end pb-2 " + (!inSandbox && chat.hasOlder ? "pt-16" : "pt-4")}>
          {inSandbox ? (
            <>
              {sandbox.loaded && sandbox.messages.length === 0 && (
                <p className="m-auto p-6 text-center text-sm text-text-muted">Le bac à sable est vide. Écris, essaie : rien ne part, personne ne le voit.</p>
              )}
              <Thread
                messages={user ? sandbox.messages.map((m) => asMessage(m, user)) : []}
                myId={user?.id}
                partnerName="Écho"
                onOpenImage={openPhotos}
                onReact={() => {}}
                onReply={() => {}}
                onEdit={() => {}}
                onMeToo={() => {}}
                onCall={() => {}}
                actions={false}
              />
            </>
          ) : (
          <>
          {chat.failed && !chat.loaded && (
            <p className="m-auto p-6 text-center text-sm text-text-muted">
              Les messages ne se chargent pas. <button type="button" onClick={chat.loadLatest} className="underline">Réessayer</button>
            </p>
          )}
          {chat.loaded && chat.messages.length === 0 && <p className="m-auto p-6 text-center text-sm text-text-muted">Pas encore de message. Dis bonjour 👋</p>}
          <Thread
            messages={chat.messages}
            myId={user?.id}
            partnerName={partnerName}
            onOpenImage={openPhotos}
            onReact={chat.react}
            onCall={startCall}
            onMeToo={chat.meToo}
            actions={!calm.on} // 🕊️ paused: no reaction, reply or « moi aussi »
            onDelete={(m) => {
              if (editing?.id === m.id) setEditing(null);
              if (replyTo?.id === m.id) setReplyTo(null);
              chat.remove(m);
            }}
            onRestore={chat.restore}
            onKeepSticker={MOJILAB_READY && user ? (r) => {
              keepCreation(user.id, r).then(
                () => setNotice("Enregistré dans tes stickers"),
                () => setNotice("Pas enregistré : réessaie"),
              );
            } : undefined}
            onReply={(m) => {
              setEditing(null);
              setReplyTo(m);
            }}
            onEdit={(m) => {
              setReplyTo(null);
              setEditing(m);
            }}
          />
          {chat.outbox.map((o) => (
            <div key={o.key} className="msg-out msg-tail mt-0.5 flex flex-col items-end">
              <div className="msg-bubble max-w-[82%] opacity-70">
                {o.text ||
                  (o.attachments.length > 0 && (
                    <>
                      <Icon name="paperclip" size={14} className="mr-1 inline-block align-[-2px]" />
                      {o.attachments.length > 1 ? `${o.attachments.length} fichiers` : "Pièce jointe"}
                    </>
                  ))}
                <span className="msg-meta float-right ml-4 mt-1 leading-none">En attente…</span>
              </div>
            </div>
          ))}
          {fx.shown && <TypingPaws name={partnerName} on={chat.typing} />}
          </>
          )}
        </div>
      </div>
      </div>

      {/* « Nouvelle version » : en bas, juste au-dessus de la zone d'écriture, comme dans MemoCat. */}
      {newVersion && (
        <div className="flex shrink-0 justify-center px-3 pb-2" role="status">
          <button type="button" onClick={() => window.location.reload()} className="msg-cta flex items-center gap-2 rounded-full px-4 py-2 text-[13.5px] font-semibold shadow-lg animate-pop press">
            <Icon name="refresh" size={16} />
            Nouvelle version · Actualiser
          </button>
        </div>
      )}
      {live.status === "ready" && (
        <div className="flex shrink-0 justify-center px-3 pb-2" role="status">
          <button type="button" onClick={() => void restartOnNewScreens()} className="msg-cta flex items-center gap-2 rounded-full px-4 py-2 text-[13.5px] font-semibold shadow-lg animate-pop press">
            <Icon name="refresh" size={16} />
            Nouvelle version · Redémarrer
          </button>
        </div>
      )}
      {newApk && (
        <div className="flex shrink-0 justify-center px-3 pb-2" role="status">
          <button type="button" onClick={() => void installApk(newApk)} className="msg-cta flex items-center gap-2 rounded-full px-4 py-2 text-[13.5px] font-semibold shadow-lg animate-pop press">
            <Icon name="download" size={16} />
            Nouvelle version de MemoChat · {newApk.downloaded ? "Mettre à jour" : "Installer"}
          </button>
        </div>
      )}

      {notice && <p role="status" className="msg-sheet relative z-20 mx-auto mb-1 rounded-full px-4 py-1.5 text-xs">{notice}</p>}

      {/* 🕊️ Her screen darkened (not dead: she can still scroll and read), the question over it. */}
      {calmShown && !lastCalm.current.mine && <div className="msg-calm-veil pointer-events-none fixed inset-0 z-10" aria-hidden="true" />}
      <div className="mx-auto w-full max-w-3xl shrink-0" style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
        {calmShown ? (
          <CalmPanel view={lastCalm.current} mine={lastCalm.current.mine} me={guardian ? "il" : "elle"} partnerName={partnerName} onAnswer={calm.answer} onBusy={setCalmBusy} />
        ) : (
        <Composer
          key={inSandbox ? "sandbox" : "conversation"}
          sandbox={inSandbox}
          partnerName={partnerName}
          myId={user?.id}
          replyTo={replyTo}
          editing={editing}
          onSend={(text, attachments) => {
            stickToBottom.current = true;
            if (inSandbox) {
              void sandbox.send(text, attachments[0] ?? null, readEcho()); // ✎ never to the conversation (Écho: set in Options)
              return;
            }
            chat.send(text, attachments, replyTo?.id ?? null);
            setReplyTo(null);
          }}
          onSaveEdit={(text) => {
            if (editing) chat.edit(editing, text);
            setEditing(null);
          }}
          onCancel={() => {
            setReplyTo(null);
            setEditing(null);
          }}
          onTyping={inSandbox ? () => {} : chat.notifyTyping}
        />
        )}
      </div>

      {viewer}
      {callLayer}
    </div>
  );
}
