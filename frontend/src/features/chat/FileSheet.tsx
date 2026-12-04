import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../components/ui/Icon";
import { useCloseOnBack } from "../../hooks/useCloseOnBack";
import type { Asset } from "../../lib/api/assets";
import { formatSize, openDocument } from "./attachments";
import { errorCode, fileSaver, forgetFile, keepFile, type SavedFile, type Target, type Targets } from "./fileSaver";

type State =
  | { step: "saving" }
  | { step: "saved"; file: SavedFile; targets: Targets }
  | { step: "failed"; text: string };

/**
 * A file received in MemoChat (the Android app): kept at once in Téléchargements/MemoChat,
 * then opened where the person likes: Kit-nNote (text, JSON, Markdown…), Fold-Up (its folder),
 * or any other app. A button shows only when that app is there and takes this file.
 */
export function FileSheet({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const [state, setState] = useState<State>({ step: "saving" });
  const [notice, setNotice] = useState<string | null>(null);
  useCloseOnBack(true, onClose);
  // The latest ones, without starting again each time the conversation re-renders.
  const latest = useRef({ asset, onClose });
  latest.current = { asset, onClose };

  const keep = useCallback(async () => {
    const { asset: received, onClose: close } = latest.current;
    setState({ step: "saving" });
    try {
      const own = await fileSaver();
      if (!own) throw new Error("no FileSaver");
      const [file, targets] = await Promise.all([keepFile(own.plugin, received), own.plugin.targets({ type: received.contentType })]);
      setState({ step: "saved", file, targets });
    } catch (e) {
      if (errorCode(e) === "UNAVAILABLE") {
        // Android 9 or older: the phone's browser downloads it, as before.
        close();
        void openDocument(received).catch(() => undefined);
        return;
      }
      setState({ step: "failed", text: "Le fichier n'a pas pu être enregistré." });
    }
  }, []);

  useEffect(() => {
    void keep();
  }, [keep]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function open(target: Target) {
    if (state.step !== "saved") return;
    setNotice(null);
    const own = await fileSaver();
    if (!own) return;
    const send = (file: SavedFile) => own.plugin.open({ target, uri: file.uri, type: file.type, path: file.path });
    try {
      await send(state.file);
      onClose();
    } catch (e) {
      if (errorCode(e) === "GONE") {
        // Deleted since (in Fold-Up…): kept again, then opened.
        forgetFile(asset);
        try {
          const file = await keepFile(own.plugin, asset);
          setState({ step: "saved", file, targets: state.targets });
          await send(file);
          onClose();
          return;
        } catch {
          /* said below */
        }
      }
      setNotice(errorCode(e) === "NO_APP" ? "Aucune appli de ce téléphone ne sait l'ouvrir." : "Ça n'a pas pu s'ouvrir : réessaie.");
    }
  }

  const ready = state.step === "saved";
  const ext = asset.originalFilename.split(".").pop()?.toUpperCase().slice(0, 4) ?? "";

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-label={`Fichier ${asset.originalFilename}`}
        onClick={(e) => e.stopPropagation()}
        className="msg-sheet w-full max-w-lg rounded-t-3xl pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] shadow-lg animate-pop"
      >
        <div className="flex items-center gap-3 px-5 pb-2 pt-5">
          <Icon name="file" size={34} strokeWidth={1.5} className="shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold">{state.step === "saved" ? state.file.name : asset.originalFilename}</p>
            <p className="text-xs text-text-muted" role="status">
              {ext} · {formatSize(asset.sizeBytes)} ·{" "}
              {state.step === "saving" ? (
                "enregistrement…"
              ) : state.step === "saved" ? (
                <>
                  <Icon name="check" size={12} className="mr-0.5 inline-block align-[-1px] text-primary" />
                  dans Téléchargements › MemoChat
                </>
              ) : (
                state.text
              )}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="grid h-10 w-10 shrink-0 place-items-center rounded-full press">
            <Icon name="x" size={20} />
          </button>
        </div>

        {state.step === "failed" ? (
          <div className="px-4 pt-1">
            <button type="button" onClick={() => void keep()} className="msg-cta w-full rounded-[14px] py-3 text-sm font-bold press">
              Réessayer
            </button>
          </div>
        ) : (
          <div className={"flex flex-col px-2 pt-1 " + (ready ? "" : "pointer-events-none opacity-50")} aria-busy={!ready}>
            {ready && state.targets.kitnnote && (
              <Choice icon={<Icon name="note" glass size={22} />} label="Ouvrir dans Kit-nNote" hint="le lire, le garder en note" onClick={() => void open("kitnnote")} />
            )}
            {ready && state.targets.foldup && <Choice icon={<Icon name="folder" glass size={22} />} label="Voir dans Fold-Up" hint="dans son dossier" onClick={() => void open("foldup")} />}
            <Choice icon={<Icon name="paperclip" size={20} />} label="Ouvrir avec…" hint="une autre appli" onClick={() => void open("other")} disabled={!ready} />
          </div>
        )}
        {notice && <p className="px-5 pt-2 text-center text-xs text-text-muted">{notice}</p>}
      </div>
    </div>,
    document.body,
  );
}

function Choice({ icon, label, hint, onClick, disabled = false }: { icon: ReactNode; label: string; hint: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="flex items-center gap-3 rounded-2xl px-3 py-3 text-left text-[15px] press hover:bg-surface">
      <span className="mc-emoji grid w-7 shrink-0 place-items-center text-xl text-primary" aria-hidden="true">
        {icon}
      </span>
      <span>
        {label}
        <span className="block text-xs text-text-muted">{hint}</span>
      </span>
    </button>
  );
}
