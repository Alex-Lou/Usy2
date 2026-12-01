import { useCallback, useEffect, useRef, useState } from "react";
import { AssetImage } from "../../components/AssetImage";
import { Icon } from "../../components/ui/Icon";
import { useInView } from "../../hooks/useInView";
import { getStorageUsage, type Asset, type StorageUsage } from "../../lib/api/assets";
import { ApiError, apiUrl } from "../../lib/api/client";
import { audioTitle, formatSize, isImage, isVideo } from "../chat/attachments";
import { MsgIcon } from "./icons";
import {
  deleteMedia, getMedia, getMediaSummary, mediaDownloadLink, toAsset,
  type MediaItem, type MediaKind, type MediaSort, type MediaSummary,
} from "./mediaApi";

const TABS: { kind: MediaKind; label: string }[] = [
  { kind: "visual", label: "Photos & vidéos" },
  { kind: "audio", label: "Audio" },
  { kind: "file", label: "Fichiers" },
];
const EMPTY: Record<MediaKind, string> = {
  visual: "Aucune photo ni vidéo pour l'instant.",
  audio: "Aucun message vocal ni son pour l'instant.",
  file: "Aucun fichier pour l'instant.",
};

/** One tile or row: the same file may sit in two messages. */
export const mediaKey = (item: MediaItem) => `${item.messageId}:${item.assetId}`;

function shortDate(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "aujourd'hui";
  if (d.toDateString() === yesterday.toDateString()) return "hier";
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", ...(d.getFullYear() !== today.getFullYear() && { year: "numeric" }) });
}

/**
 * Infos › Médias partagés: every photo, video, audio and file of the conversation,
 * the most recent (or the heaviest) first. « Sélectionner » picks some, to download
 * them as a ZIP or delete one's own (it frees room in the database; the bubble keeps
 * a « Photo supprimée » mark). A photo opens in the viewer, anything else in its message.
 * `picked`: null while not selecting (InfoView shows how many are picked).
 */
export function MediaGallery({ partnerName, picked, onPick, onOpenPhotos, onOpenMessage }: {
  partnerName: string;
  picked: MediaItem[] | null;
  onPick: (picked: MediaItem[] | null) => void;
  onOpenPhotos: (photos: Asset[], index: number) => void;
  onOpenMessage: (messageId: number) => void;
}) {
  const [kind, setKind] = useState<MediaKind>("visual");
  const [sort, setSort] = useState<MediaSort>("recent");
  const [items, setItems] = useState<MediaItem[]>([]);
  const [page, setPage] = useState<{ next: number; hasMore: boolean; loading: boolean; failed: boolean }>({ next: 0, hasMore: true, loading: false, failed: false });
  const [summary, setSummary] = useState<MediaSummary | null>(null);
  const [usage, setUsage] = useState<StorageUsage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);
  const request = useRef(0); // the latest list asked for: an older answer is dropped
  const [endRef, nearEnd] = useInView<HTMLDivElement>();

  const load = useCallback((next: number) => {
    const id = ++request.current;
    setPage((p) => ({ ...p, loading: true, failed: false }));
    getMedia(kind, sort, next)
      .then((result) => {
        if (id !== request.current) return;
        setItems((prev) => (next === 0 ? result.items : [...prev, ...result.items]));
        setPage({ next: next + 1, hasMore: result.hasMore, loading: false, failed: false });
      })
      .catch(() => id === request.current && setPage((p) => ({ ...p, loading: false, failed: true })));
  }, [kind, sort]);

  useEffect(() => {
    setItems([]);
    load(0);
  }, [load, reloads]);
  useEffect(() => {
    getMediaSummary().then(setSummary).catch(() => {});
    getStorageUsage().then(setUsage).catch(() => {});
  }, [reloads]);
  // Further down: the next page, as long as the end of the list is near.
  useEffect(() => {
    if (nearEnd && page.hasMore && !page.loading && !page.failed && page.next > 0) load(page.next);
  }, [nearEnd, page, load]);

  const isPicked = (item: MediaItem) => !!picked?.some((p) => mediaKey(p) === mediaKey(item));
  const tap = (item: MediaItem) => {
    if (picked) {
      onPick(isPicked(item) ? picked.filter((p) => mediaKey(p) !== mediaKey(item)) : [...picked, item]);
    } else if (isImage(item)) {
      const photos = items.filter(isImage);
      onOpenPhotos(photos.map(toAsset), photos.findIndex((p) => mediaKey(p) === mediaKey(item)));
    } else {
      onOpenMessage(item.messageId);
    }
  };

  const assetIds = (list: MediaItem[]) => [...new Set(list.map((i) => i.assetId))];
  const bytesOf = (list: MediaItem[]) => list.reduce((sum, i) => sum + i.sizeBytes, 0);

  async function download() {
    if (!picked?.length) return;
    setBusy(true);
    setError(null);
    try {
      const { url } = await mediaDownloadLink(assetIds(picked));
      window.location.href = apiUrl(url); // the browser downloads the ZIP itself
      onPick(null);
    } catch (e) {
      setError(e instanceof ApiError && e.message ? e.message : "Le téléchargement n'a pas pu démarrer, réessaie.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const mine = picked?.filter((i) => i.mine) ?? [];
    if (!mine.length) return;
    const theirs = picked!.length - mine.length;
    const what = mine.length === 1 ? "ce fichier" : `ces ${mine.length} fichiers`;
    const question = `Supprimer ${what} (${formatSize(bytesOf(mine))}) ?\nIls disparaissent de la conversation, pour vous deux.`
      + (theirs ? `\n\n${theirs} ${theirs > 1 ? "sont" : "est"} à ${partnerName} : seuls les tiens se suppriment.` : "");
    if (!window.confirm(question)) return;
    setBusy(true);
    setError(null);
    try {
      await deleteMedia(assetIds(mine));
      onPick(null);
      setReloads((r) => r + 1);
    } catch (e) {
      setError(e instanceof ApiError && e.message ? e.message : "La suppression n'a pas abouti, réessaie.");
    } finally {
      setBusy(false);
    }
  }

  const mineCount = picked?.filter((i) => i.mine).length ?? 0;
  return (
    <section className={"w-full max-w-sm " + (picked ? "mt-1 pb-24" : "mt-8")} aria-label="Médias partagés">
      {!picked && (
        <>
          <div className="flex items-baseline justify-between">
            <h2 className="text-[15px] font-bold">Médias partagés</h2>
            {items.length > 0 && (
              <button type="button" onClick={() => onPick([])} className="text-sm font-semibold text-primary press">
                Sélectionner
              </button>
            )}
          </div>
          {usage && (
            <div className="mt-1.5">
              <p className="text-xs text-text-muted">Stockage : {formatSize(usage.usedBytes)} sur {formatSize(usage.quotaBytes)}</p>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-border">
                <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (usage.usedBytes / Math.max(1, usage.quotaBytes)) * 100)}%` }} />
              </div>
            </div>
          )}
        </>
      )}

      <div className="mt-3 flex gap-1.5 overflow-x-auto" role="tablist">
        {TABS.map((t) => {
          const count = summary?.[t.kind].count;
          return (
            <button
              key={t.kind}
              type="button"
              role="tab"
              aria-selected={kind === t.kind}
              onClick={() => setKind(t.kind)}
              className={"shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-semibold press " + (kind === t.kind ? "msg-cta" : "msg-field text-text-muted")}
            >
              {t.label}{count ? ` · ${count}` : ""}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex items-center gap-3 text-xs text-text-muted">
        <span>Trier :</span>
        {(["recent", "size"] as const).map((s) => (
          <button key={s} type="button" onClick={() => setSort(s)} aria-pressed={sort === s} className={"press " + (sort === s ? "font-semibold text-primary" : "")}>
            {s === "recent" ? "Récents" : "Les plus lourds"}
          </button>
        ))}
        {summary && summary[kind].bytes > 0 && <span className="ml-auto">{formatSize(summary[kind].bytes)} en tout</span>}
      </div>

      {kind === "visual" ? (
        <div className="mt-3 grid grid-cols-3 gap-1">
          {items.map((item) => (
            <Tile key={mediaKey(item)} item={item} showSize={sort === "size"} picking={!!picked} picked={isPicked(item)} onTap={() => tap(item)} />
          ))}
          {page.loading && items.length === 0 && Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-square animate-pulse rounded-md bg-border" />)}
        </div>
      ) : (
        <ul className="mt-2 flex flex-col">
          {items.map((item) => (
            <Row key={mediaKey(item)} item={item} partnerName={partnerName} picking={!!picked} picked={isPicked(item)} onTap={() => tap(item)} />
          ))}
        </ul>
      )}
      {page.failed && (
        <p className="mt-4 text-center text-sm text-text-muted">
          Les médias ne se chargent pas. <button type="button" onClick={() => load(page.next)} className="underline">Réessayer</button>
        </p>
      )}
      {!page.loading && !page.failed && items.length === 0 && <p className="mt-6 text-center text-sm text-text-muted">{EMPTY[kind]}</p>}
      <div ref={endRef} className="h-px" />

      {picked && (
        <div className="msg-bar fixed inset-x-0 bottom-0 z-10 border-t border-border" style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
          {error && <p role="alert" className="px-4 pt-2 text-center text-xs text-danger">{error}</p>}
          <div className="mx-auto flex max-w-sm items-center gap-2 px-4 py-3">
            <span className="min-w-0 flex-1 text-[13px] leading-tight">
              <b>{picked.length}</b>
              {picked.length > 0 && <span className="text-text-muted"> · {formatSize(bytesOf(picked))}</span>}
            </span>
            <button type="button" onClick={() => void download()} disabled={busy || picked.length === 0} className="msg-soft flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13.5px] font-semibold press disabled:opacity-50">
              <Icon name="download" size={16} />
              Télécharger
            </button>
            <button
              type="button"
              onClick={() => void remove()}
              disabled={busy || mineCount === 0}
              title={picked.length > 0 && mineCount === 0 ? "Seuls tes envois se suppriment" : undefined}
              className="msg-danger flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13.5px] font-semibold press disabled:opacity-50"
            >
              <Icon name="trash" size={16} />
              Supprimer
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/** The round mark of selection mode: empty, or ticked. */
function PickMark({ picked }: { picked: boolean }) {
  return (
    <span className={"grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 " + (picked ? "msg-cta border-transparent" : "border-current opacity-90")} aria-hidden="true">
      {picked && <MsgIcon name="check" size={14} strokeWidth={3} />}
    </span>
  );
}

function Tile({ item, showSize, picking, picked, onTap }: { item: MediaItem; showSize: boolean; picking: boolean; picked: boolean; onTap: () => void }) {
  const video = isVideo(item);
  return (
    <button
      type="button"
      onClick={onTap}
      aria-pressed={picking ? picked : undefined}
      aria-label={(video ? "Vidéo " : "Photo ") + item.filename}
      className={"msg-tile relative block aspect-square overflow-hidden rounded-md press " + (picked ? "msg-picked" : "")}
    >
      {isImage(item) ? (
        <AssetImage assetId={item.assetId} thumbnail ratio={1} className="h-full w-full object-cover" />
      ) : (
        <span className="msg-field grid h-full w-full place-items-center text-text-muted">
          <Icon name="play" size={30} />
        </span>
      )}
      {(video || showSize) && (
        <span className="absolute bottom-1 left-1 flex items-center gap-0.5 rounded-full bg-black/60 px-1.5 py-0.5 text-[11px] font-semibold text-white">
          {video && <Icon name="play" size={10} />}
          {formatSize(item.sizeBytes)}
        </span>
      )}
      {picking && (
        <span className="absolute right-1.5 top-1.5 text-white drop-shadow">
          <PickMark picked={picked} />
        </span>
      )}
    </button>
  );
}

function Row({ item, partnerName, picking, picked, onTap }: { item: MediaItem; partnerName: string; picking: boolean; picked: boolean; onTap: () => void }) {
  const audio = item.contentType.startsWith("audio/");
  const asset = toAsset(item);
  const title = audio ? audioTitle(asset) ?? "Message vocal" : item.filename;
  const icon = !audio ? "file" : audioTitle(asset) ? "music" : "mic";
  return (
    <li className="border-b border-border last:border-0">
      <button type="button" onClick={onTap} aria-pressed={picking ? picked : undefined} className="flex w-full items-center gap-3 py-2.5 text-left press">
        <span className="msg-field grid h-11 w-11 shrink-0 place-items-center rounded-xl text-text-muted">
          <Icon name={icon} size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14.5px] font-semibold">{title}</span>
          <span className="block truncate text-xs text-text-muted">
            {item.mine ? "Toi" : partnerName} · {formatSize(item.sizeBytes)} · {shortDate(item.createdAt)}
          </span>
        </span>
        {picking && <span className={picked ? "" : "text-text-muted"}><PickMark picked={picked} /></span>}
      </button>
    </li>
  );
}
