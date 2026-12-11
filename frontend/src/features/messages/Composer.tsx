import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AssetImage } from "../../components/AssetImage";
import { GifPicker } from "../../components/rich/GifPicker";
import { isSendKey, useAutoGrow } from "../../components/rich/useRichInput";
import { Icon } from "../../components/ui/Icon";
import { uploadAudio, type Asset } from "../../lib/api/assets";
import { AUDIO_ACCEPT, checkFile, DOCUMENT_ACCEPT, isImage, PDF_ACCEPT, uploadAttachment, VIDEO_ACCEPT } from "../chat/attachments";
import { onHandedToChat, takeForChat } from "../feed/sharedContent";
import { QuoteText } from "../chat/Quote";
import type { Message } from "../chat/types";
import { canRecordVoice, formatDuration, MAX_VOICE_SECONDS, useVoiceRecorder } from "../chat/useVoiceRecorder";
import { MsgIcon } from "./icons";
import { applySuggestion, forgetWorkshop, rememberUsed, suggestFor, workshopAsked } from "./kaomoji";
import { Kao, KaomojiDrawer } from "./KaomojiDrawer";
import { CybwujiFace } from "./cybwuji/Cybwuji";
import { StickerSheet } from "./cybwuji/Stickers";
import { cybwujiOn, rememberSticker, useCybwuji } from "./cybwuji/settings";

const MAX_TEXT = 2000;
/** Photos or files sent together in one message (the server allows as many). */
const MAX_FILES = 10;

interface Pending {
  key: number;
  file: File;
  preview: string | null;
}

/**
 * The message box: text that grows, a ＋ for a photo, the camera, a GIF or a
 * file (uploaded first, then sent), and the microphone while it is empty.
 * Above it, the message being answered or rewritten. In the guardian's sandbox: text and GIF only
 * (nothing shared from another app lands there).
 */
export function Composer({ partnerName, myId, replyTo, editing, onSend, onSaveEdit, onCancel, onTyping, sandbox = false }: {
  partnerName: string;
  myId: number | undefined;
  replyTo: Message | null;
  editing: Message | null;
  onSend: (text: string, attachments: Asset[]) => void;
  onSaveEdit: (text: string) => void;
  onCancel: () => void;
  onTyping: () => void;
  sandbox?: boolean;
}) {
  const [text, setText] = useState("");
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    if (!menu) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [menu]);
  const [gifs, setGifs] = useState(false);
  // (◕ᴗ◕) The drawer; opened on the workshop when « ✎ Créer » was touched in Options just before.
  const [kaomoji, setKaomoji] = useState<false | "open" | "atelier">(() => (workshopAsked() ? "atelier" : false));
  useEffect(() => forgetWorkshop(), []);
  const [hushSuggest, setHushSuggest] = useState(false); // the little bubble put away (Échap) until the next key
  // (✦) The Cybwuji stickers: Bulle's little face on the right of the field opens them (not with « Non » in Options).
  const cyb = useCybwuji();
  const [stickers, setStickers] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]);
  const pendingKey = useRef(0);
  const pendingNow = useRef(pending); // (read by a share arriving while the box is open)
  pendingNow.current = pending;
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState<string | null>(null); // « 2/5 » while several files go up
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  // Sent while a keyboard was still dictating, the keyboard may put (part of) the text back in the
  // emptied box when it finishes: that echo is dropped, so it never goes twice.
  const lastSent = useRef<{ text: string; at: number } | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  useAutoGrow(ref, text);

  /** Opens the phone's picker on one kind of file (videos, audio, PDF…); the menu closes at once. */
  function openPicker(accept: string) {
    setMenu(false);
    const input = fileInput.current;
    if (!input) return;
    input.accept = accept;
    input.click();
  }

  // Rewriting a message: its text comes into the box; leaving it empties the box
  // (what was being typed before a reply stays).
  const wasEditing = useRef(false);
  useEffect(() => {
    if (editing) setText(editing.content);
    else if (wasEditing.current) setText("");
    wasEditing.current = !!editing;
  }, [editing]);
  useEffect(() => {
    if (editing || replyTo) ref.current?.focus();
  }, [editing, replyTo]);

  // Thumbnails are freed once gone from the strip (and when leaving).
  const previews = useRef(new Set<string>());
  useEffect(() => {
    const kept = new Set(pending.map((p) => p.preview).filter((u): u is string => !!u));
    previews.current.forEach((u) => !kept.has(u) && URL.revokeObjectURL(u));
    previews.current = kept;
  }, [pending]);
  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL(u)), []);

  // Content shared from another app (the feed's "post or message?" choice, or MemoChat's « Partager »,
  // also while open): in the box, nothing sent.
  useEffect(() => {
    if (sandbox) return; // meant for the real conversation: it waits for it
    const take = () => {
      const shared = takeForChat();
      if (!shared) return;
      if (shared.text) setText((t) => (t ? `${t}\n${shared.text}` : shared.text));
      const files = shared.files ?? (shared.file ? [shared.file] : []);
      if (files.length) pick(files);
      if (shared.refused?.length) setError(`Trop lourd pour être envoyé (max 100 Mo) : ${shared.refused.join(", ")}`);
    };
    take();
    return onHandedToChat(take);
  }, []); // (pick reads the strip through a ref)

  const voice = useVoiceRecorder((recording) => void run(async () => onSend("", [await uploadAudio(recording)]), "Envoi du vocal impossible, réessaie."));

  async function run(task: () => Promise<void>, fallback: string) {
    setSending(true);
    setError(null);
    try {
      await task();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : fallback);
    } finally {
      setSending(false);
    }
  }

  /** Adds picked files to the strip, up to MAX_FILES in all; a file that can't go is said, the others stay. */
  function pick(files: File[]) {
    setMenu(false);
    if (files.length === 0) return;
    const room = MAX_FILES - pendingNow.current.length;
    const problems = files.map(checkFile).filter((p): p is string => !!p);
    const ok = files.filter((f) => !checkFile(f));
    const added = ok.slice(0, Math.max(0, room));
    setError(problems[0] ?? (ok.length > added.length ? `${MAX_FILES} photos ou fichiers au plus par message` : null));
    if (added.length === 0) return;
    setPending((list) => [
      ...list,
      ...added.map((file) => ({ key: ++pendingKey.current, file, preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : null })),
    ]);
  }

  function submit(e?: FormEvent) {
    e?.preventDefault();
    const value = text.trim();
    if (editing) {
      if (value && value !== editing.content) onSaveEdit(value);
      else onCancel();
      return;
    }
    if ((!value && pending.length === 0) || sending) return; // not connected yet: it waits in the outbox
    if (value) lastSent.current = { text: value, at: Date.now() };
    const files = pending;
    void run(async () => {
      // One after the other, in the order picked; then one message carries them all.
      const uploaded: Asset[] = [];
      try {
        for (const [i, p] of files.entries()) {
          if (files.length > 1) setProgress(`${i + 1}/${files.length}`);
          uploaded.push(await uploadAttachment(p.file));
        }
      } finally {
        setProgress(null);
      }
      onSend(value, uploaded);
      setText("");
      setPending([]);
    }, "Envoi impossible, réessaie.");
  }

  // (◕ᴗ◕) A kaomoji begun, or a word that calls for one: the little bubble offers some.
  const suggestion = hushSuggest || voice.recording ? null : suggestFor(text);
  const putKaomoji = (k: string, replacing = suggestion) => {
    rememberUsed(k);
    setText((t) => (replacing ? applySuggestion(t, replacing, k) : `${t}${t && !/\s$/.test(t) ? " " : ""}${k} `));
    setKaomoji(false);
    requestAnimationFrame(() => ref.current?.focus());
  };

  const empty = text.trim().length === 0 && pending.length === 0;
  const showMic = canRecordVoice && empty && !editing && !sandbox;

  if (voice.recording) {
    return (
      <div className="flex items-center gap-2 px-2 pb-3 pt-2">
        <button type="button" onClick={() => voice.stop(false)} aria-label="Annuler le vocal" className="grid h-11 w-11 place-items-center rounded-full text-text-muted press">
          <Icon name="trash" size={20} />
        </button>
        <div className="msg-field flex h-11 flex-1 items-center gap-2 rounded-full px-4">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-danger" aria-hidden="true" />
          <span className="tabular-nums">{formatDuration(voice.seconds)}</span>
          <span className="text-xs text-text-muted">/ {formatDuration(MAX_VOICE_SECONDS)}</span>
        </div>
        <button type="button" onClick={() => voice.stop(true)} aria-label="Envoyer le vocal" className="msg-cta grid h-11 w-11 place-items-center rounded-full press">
          <Icon name="send" size={20} />
        </button>
      </div>
    );
  }

  const context = editing ?? replyTo;
  return (
    <form onSubmit={submit} className="relative flex flex-col px-2 pb-3 pt-2">
      {context && (
        <div className="msg-quote mx-1 mb-1.5 flex items-center gap-2 px-3 py-1.5">
          <MsgIcon name={editing ? "edit" : "reply"} size={16} className="shrink-0 text-primary" />
          {context.attachment && isImage(context.attachment) && (
            // The photo or GIF being answered, small: which one, when there are several.
            <AssetImage assetId={context.attachment.id} thumbnail className="h-10 w-10 shrink-0 rounded-lg object-cover" />
          )}
          <span className="min-w-0 flex-1 text-[12.5px]">
            <b className="block text-xs">{editing ? "Modifier le message" : `Répondre à ${context.sender.id === myId ? "toi" : partnerName}`}</b>
            <span className="block truncate text-text-muted"><QuoteText m={context} /></span>
          </span>
          <button type="button" onClick={onCancel} aria-label="Annuler" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-text-muted press">
            <Icon name="x" size={16} />
          </button>
        </div>
      )}

      {pending.length === 1 && (
        <div className="msg-field mx-1 mb-1.5 flex items-center gap-3 rounded-2xl p-2">
          {pending[0].preview ? <img src={pending[0].preview} alt="" className="h-14 w-14 rounded-xl object-cover" /> : <span className="mx-3 text-text-muted"><KindIcon file={pending[0].file} size={28} /></span>}
          <span className="min-w-0 flex-1 truncate text-sm">{pending[0].file.name}</span>
          <button type="button" onClick={() => setPending([])} aria-label="Retirer" className="grid h-8 w-8 place-items-center rounded-full text-text-muted press">
            <Icon name="x" size={16} />
          </button>
        </div>
      )}
      {pending.length > 1 && (
        // Several: a strip of thumbnails, each with its own ✕, and how many of the 10.
        <div className="msg-field mx-1 mb-1.5 rounded-2xl p-2">
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-1 pt-1">
            {pending.map((p) => (
              <div key={p.key} className="relative h-16 w-16 shrink-0">
                {p.preview ? (
                  <img src={p.preview} alt="" className="h-full w-full rounded-xl object-cover" />
                ) : (
                  <span className="flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-xl bg-surface px-1 text-center">
                    <span className="text-text-muted"><KindIcon file={p.file} size={20} /></span>
                    <span className="w-full truncate text-[10px] text-text-muted">{p.file.name}</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setPending((list) => list.filter((x) => x.key !== p.key))}
                  aria-label={`Retirer ${p.file.name}`}
                  className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-bg text-text shadow press"
                >
                  <Icon name="x" size={12} />
                </button>
              </div>
            ))}
          </div>
          <p className="mt-1.5 px-1 text-[11.5px] text-text-muted">
            {progress ? `Envoi ${progress}…` : `${pending.length} / ${MAX_FILES} · envoyés ensemble`}
          </p>
        </div>
      )}

      {error && <p role="alert" className="mx-2 mb-1 text-xs text-danger">{error}</p>}

      {suggestion && (
        // (◕ᴗ◕) Over the field: a touch puts it in the message (in place of the word that called it).
        <div className="msg-sheet absolute bottom-full left-3 right-14 z-30 mb-1 rounded-2xl p-1.5 shadow-lg animate-pop" role="listbox" aria-label="Kaomoji proposés">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
            <span className="shrink-0 px-1 text-[11px] text-text-muted">{suggestion.word ? `« ${suggestion.word} »` : "un kaomoji ?"}</span>
            {suggestion.list.map((k, i) => (
              <button
                key={k}
                type="button"
                role="option"
                aria-selected={i === 0}
                onPointerDown={(e) => e.preventDefault()} // the keyboard stays open
                onClick={() => putKaomoji(k)}
                className={"msg-field shrink-0 rounded-xl px-2.5 py-1.5 text-[13.5px] press " + (i === 0 ? "msg-count--on" : "")}
              >
                <Kao k={k} />
              </button>
            ))}
          </div>
        </div>
      )}

      {menu && (
        // A touch anywhere else closes the menu (the invisible layer catches it).
        <div className="fixed inset-0 z-20" aria-hidden="true" onPointerDown={() => setMenu(false)} />
      )}
      {menu && (
        <div className="msg-sheet absolute bottom-full left-3 z-30 mb-1 flex flex-col overflow-hidden rounded-2xl text-[14.5px] shadow-lg">
          {!sandbox && <MenuItem icon={<Icon name="images" size={20} />} label="Photos" onClick={() => { setMenu(false); photoInput.current?.click(); }} />}
          {!sandbox && <MenuItem icon={<Icon name="camera" size={20} />} label="Appareil photo" onClick={() => { setMenu(false); cameraInput.current?.click(); }} />}
          <MenuItem icon={<Icon name="smile" size={20} />} label="GIF" onClick={() => { setMenu(false); setGifs(true); }} />
          {!sandbox && <MenuItem icon={<MsgIcon name="video" size={20} />} label="Vidéo" onClick={() => openPicker(VIDEO_ACCEPT)} />}
          {!sandbox && <MenuItem icon={<Icon name="music" size={20} />} label="Audio" onClick={() => openPicker(AUDIO_ACCEPT)} />}
          {!sandbox && <MenuItem icon={<Icon name="file" size={20} />} label="PDF" onClick={() => openPicker(PDF_ACCEPT)} />}
          {!sandbox && <MenuItem icon={<Icon name="paperclip" size={20} />} label="Autre fichier" hint="Word, Excel…" onClick={() => openPicker(DOCUMENT_ACCEPT)} />}
        </div>
      )}

      <div className="flex items-end gap-1.5">
        {/* min-w-0: on a narrow phone the text gives room, never the buttons (nothing past the screen's edge). */}
        <div className="msg-field flex min-h-11 min-w-0 flex-1 items-end rounded-[22px] pl-1">
          {!editing && (
            <button type="button" onClick={() => setMenu((o) => !o)} aria-expanded={menu} aria-label="Joindre" className="grid h-11 w-10 shrink-0 place-items-center text-text-muted press">
              <Icon name="plus" size={22} className={menu ? "rotate-45 transition-transform" : "transition-transform"} />
            </button>
          )}
          <textarea
            ref={ref}
            rows={1}
            value={text}
            maxLength={MAX_TEXT}
            placeholder={sandbox ? "Bac à sable" : "Message"}
            aria-label={sandbox ? "Message dans le bac à sable" : "Message"}
            onChange={(e) => {
              const typed = e.target.value.trim();
              const sent = lastSent.current;
              // (all at once into the empty box: typing comes letter by letter and is never caught)
              if (!editing && text === "" && typed.length >= 4 && sent && Date.now() - sent.at < 3000 && sent.text.includes(typed)) {
                setText(""); // the keyboard's echo of what just went
                return;
              }
              setText(e.target.value);
              setHushSuggest(false);
              if (!editing) onTyping();
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" && suggestion) {
                setHushSuggest(true);
                return;
              }
              if (isSendKey(e)) {
                e.preventDefault();
                submit();
              }
            }}
            className={"min-w-0 flex-1 resize-none bg-transparent py-[11px] pr-1 text-[15px] leading-snug outline-none placeholder:text-text-muted " + (editing ? "pl-3" : "")}
          />
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              ref.current?.blur(); // the keyboard goes cleanly: the drawer has the room, nothing stuck between
              setKaomoji("open");
            }}
            aria-label="Kaomoji"
            className="my-[7px] mr-1.5 h-[30px] shrink-0 self-end rounded-full px-2 text-[11.5px] font-bold text-primary press"
          >
            (◕ᴗ◕)
          </button>
          {cybwujiOn(cyb) && !editing && (
            <button
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                ref.current?.blur();
                setStickers(true);
              }}
              aria-label="Stickers Cybwuji"
              className="my-[7px] mr-1.5 grid h-[30px] w-[30px] shrink-0 self-end place-items-center rounded-full bg-primary/15 press"
            >
              <CybwujiFace who="bulle" size={28} theme={cyb.colours === "theme"} />
            </button>
          )}
        </div>
        {showMic ? (
          <button type="button" onClick={() => void voice.start()} disabled={sending} aria-label="Enregistrer un vocal" className="msg-cta grid h-11 w-11 shrink-0 place-items-center rounded-full press disabled:opacity-50">
            <Icon name="mic" size={21} />
          </button>
        ) : (
          <button type="submit" disabled={sending || (empty && !editing)} aria-label={editing ? "Enregistrer" : "Envoyer"} className="msg-cta grid h-11 w-11 shrink-0 place-items-center rounded-full press disabled:opacity-50">
            <Icon name="send" size={20} className={sending ? "animate-pulse" : ""} />
          </button>
        )}
      </div>
      {voice.error && <p role="alert" className="mx-2 mt-1 text-xs text-danger">{voice.error}</p>}

      <input ref={photoInput} type="file" accept="image/*" multiple hidden onChange={(e) => { pick(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { pick(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
      <input ref={fileInput} type="file" accept={DOCUMENT_ACCEPT} multiple hidden onChange={(e) => { pick(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
      {gifs && <GifPicker onPick={(asset) => onSend("", [asset])} onClose={() => setGifs(false)} />}
      {stickers && (
        <StickerSheet
          theme={cyb.colours === "theme"}
          onPick={(code) => {
            rememberSticker(code);
            setStickers(false);
            onSend(code, []); // it goes at once, like a GIF (what is being typed stays)
          }}
          onClose={() => setStickers(false)}
        />
      )}
      {kaomoji && (
        <KaomojiDrawer
          onPick={(k) => putKaomoji(k, null)}
          onClose={(typing) => {
            setKaomoji(false);
            if (typing) requestAnimationFrame(() => ref.current?.focus()); // its ✕: back to writing, the keyboard comes back
          }}
          partnerName={partnerName}
          startTab={kaomoji === "atelier" ? "atelier" : undefined}
        />
      )}
    </form>
  );
}

function MenuItem({ icon, label, hint, onClick }: { icon: ReactNode; label: string; hint?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-3 px-4 py-2.5 text-left press hover:bg-surface">
      <span className="text-primary">{icon}</span>
      <span>
        {label}
        {hint && <span className="ml-1.5 text-xs text-text-muted">{hint}</span>}
      </span>
    </button>
  );
}

/** What a picked file looks like before it goes: a video, a sound, or a document. */
function KindIcon({ file, size }: { file: File; size: number }) {
  if (file.type.startsWith("video/")) return <MsgIcon name="video" size={size} />;
  if (file.type.startsWith("audio/")) return <Icon name="music" size={size} />;
  return <Icon name="file" size={size} />;
}
