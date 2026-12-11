import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AssetImage } from "../../components/AssetImage";
import { FramingEditor } from "../../components/photo/FramingEditor";
import { Slideshow } from "../../components/photo/Slideshow";
import { useCloseOnBack } from "../../hooks/useCloseOnBack";
import { Button } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";
import { Input } from "../../components/ui/Input";
import {
  deleteAlbum,
  deletePhoto,
  getAlbum,
  listPhotos,
  reorderPhotos,
  setAlbumCover,
  updateAlbum,
  updatePhotoCaption,
} from "./api";
import { PhotoUploader } from "./PhotoUploader";
import { HiddenNotesPanel, PawLayer, useHiddenNotes } from "../hidden/HiddenNotes";
import type { Album, Photo } from "./types";
import { markAlbumSeen } from "./albumSeen";
import { useAuth } from "../auth/useAuth";
import { setProfilePhoto } from "../profile/api";

async function loadAllPhotos(albumId: number): Promise<Photo[]> {
  let page = 0;
  let all: Photo[] = [];
  for (;;) {
    const p = await listPhotos(albumId, page, 100);
    all = all.concat(p.content);
    if (page + 1 >= p.totalPages) break;
    page++;
  }
  return all;
}

export function AlbumPage() {
  const { id } = useParams();
  const albumId = Number(id);
  const navigate = useNavigate();
  const { user: me } = useAuth();

  const [album, setAlbum] = useState<Album | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  // Opened: what is in it is seen (its « +3 » on the shelf goes), my own photos added too.
  useEffect(() => {
    if (me && albumId) markAlbumSeen(me.id, albumId, album?.photoCount != null ? Math.max(album.photoCount, photos.length) : undefined);
  }, [me, albumId, album?.photoCount, photos.length]);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [lightbox, setLightbox] = useState<number | null>(null);
  useCloseOnBack(lightbox !== null, () => setLightbox(null)); // the back button closes the photo too
  const [framingPhoto, setFramingPhoto] = useState<Photo | null>(null); // cover being framed
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileDone, setProfileDone] = useState(false); // the message says it worked: a tick before it
  const [slideshow, setSlideshow] = useState(false);

  const refresh = useCallback(() => {
    getAlbum(albumId)
      .then((a) => {
        setAlbum(a);
        setTitle(a.title);
        setDescription(a.description ?? "");
      })
      .catch(() => {});
    loadAllPhotos(albumId).then(setPhotos).catch(() => {});
  }, [albumId]);

  useEffect(refresh, [refresh]);

  async function move(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= photos.length) return;
    const next = [...photos];
    [next[index], next[target]] = [next[target], next[index]];
    setPhotos(next);
    await reorderPhotos(albumId, next.map((p) => p.id));
  }

  function setCaptionLocal(photoId: number, caption: string) {
    setPhotos((list) => list.map((p) => (p.id === photoId ? { ...p, caption } : p)));
  }

  async function removePhoto(photoId: number) {
    if (!window.confirm("Supprimer cette photo ?")) return;
    await deletePhoto(albumId, photoId);
    setPhotos((list) => list.filter((p) => p.id !== photoId));
  }

  async function saveAlbum() {
    if (!title.trim()) return;
    setAlbum(await updateAlbum(albumId, title, description || null));
    setEditing(false);
  }

  async function removeAlbum() {
    if (!window.confirm("Supprimer cet album et toutes ses photos ?")) return;
    await deleteAlbum(albumId);
    navigate("/albums", { replace: true });
  }

  async function applyToProfile(kind: "avatar" | "cover", assetId: number) {
    setProfileSaving(true);
    setProfileMessage(null);
    try {
      await setProfilePhoto(kind, assetId);
      setProfileMessage(kind === "avatar" ? "C'est ta photo de profil" : "C'est ta couverture de profil");
      setProfileDone(true);
    } catch {
      setProfileMessage("La photo n'a pas pu être utilisée pour ton profil.");
      setProfileDone(false);
    } finally {
      setProfileSaving(false);
    }
  }

  if (!album) return <div className="p-8 text-text-muted">Chargement…</div>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between animate-fade-up">
        <Link to="/albums" className="flex items-center gap-1 text-sm text-text-muted hover:text-text press">
          <Icon name="chevronLeft" size={16} /> Albums
        </Link>
        {!editing && (
          <div className="flex gap-1">
            {photos.length > 0 && (
              <button onClick={() => setSlideshow(true)} aria-label="Diaporama" className="grid h-9 w-9 place-items-center rounded-token-sm text-text-muted hover:text-text press">
                <Icon name="play" size={18} />
              </button>
            )}
            <button onClick={() => setEditing(true)} aria-label="Éditer" className="grid h-9 w-9 place-items-center rounded-token-sm text-text-muted hover:text-text press">
              <Icon name="sliders" size={18} />
            </button>
            <button onClick={removeAlbum} aria-label="Supprimer" className="grid h-9 w-9 place-items-center rounded-token-sm text-text-muted hover:text-danger press">
              <Icon name="trash" size={18} />
            </button>
          </div>
        )}
      </div>

      {editing ? (
        <div className="card p-4">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} className="mb-2" />
          <Input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} placeholder="Description" className="mb-3" />
          <div className="flex gap-2">
            <Button onClick={saveAlbum}>Enregistrer</Button>
            <Button variant="surface" onClick={() => setEditing(false)}>Annuler</Button>
          </div>
        </div>
      ) : (
        <div>
          <h1 className="font-display text-3xl font-bold">{album.title}</h1>
          {album.description && <p className="mt-1 text-text-muted">{album.description}</p>}
        </div>
      )}

      <PhotoUploader albumId={albumId} onUploaded={refresh} />

      {photos.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 p-10 text-center">
          <Icon name="images" size={40} className="text-primary" />
          <p className="text-text-muted">Aucune photo. Ajoutes-en depuis ton téléphone.</p>
        </div>
      ) : !editing ? (
        // A photo grid, like a profile on Instagram: captions, order and delete live in edit mode.
        <div className="-mx-4 grid grid-cols-3 gap-0.5 sm:mx-0 sm:gap-1 sm:overflow-hidden sm:rounded-token">
          {photos.map((photo, i) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => {
                setProfileMessage(null);
                setLightbox(i);
              }}
              aria-label={photo.caption ? `Agrandir : ${photo.caption}` : "Agrandir la photo"}
              className="relative block aspect-square w-full overflow-hidden bg-surface-2"
            >
              <AssetImage assetId={photo.assetId} thumbnail className="h-full w-full object-cover transition hover:opacity-90" />
            </button>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((photo, i) => (
            <div key={photo.id} className="card overflow-hidden p-0">
              <button
                onClick={() => {
                  setProfileMessage(null);
                  setLightbox(i);
                }}
                className="block aspect-square w-full bg-surface-2 press"
              >
                <AssetImage assetId={photo.assetId} thumbnail className="h-full w-full object-cover" />
              </button>
              <div className="p-2">
                <input
                  value={photo.caption ?? ""}
                  onChange={(e) => setCaptionLocal(photo.id, e.target.value)}
                  onBlur={() => updatePhotoCaption(albumId, photo.id, photo.caption ?? "")}
                  maxLength={500}
                  placeholder="Légende…"
                  className="mb-2 w-full rounded-token-sm border border-border bg-bg-2/50 px-2 py-1 text-sm outline-none focus:border-primary/70"
                />
                <div className="flex items-center justify-between">
                  <div className="flex gap-1">
                    <button onClick={() => move(i, -1)} aria-label="Monter" className="grid h-7 w-7 place-items-center rounded-token-sm border border-border press hover:border-primary/50"><Icon name="arrowUp" size={14} /></button>
                    <button onClick={() => move(i, 1)} aria-label="Descendre" className="grid h-7 w-7 place-items-center rounded-token-sm border border-border press hover:border-primary/50"><Icon name="arrowDown" size={14} /></button>
                  </div>
                  <button onClick={() => removePhoto(photo.id)} aria-label="Supprimer" className="grid h-7 w-7 place-items-center rounded-token-sm text-text-muted hover:text-danger press"><Icon name="trash" size={14} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {lightbox !== null && photos[lightbox] && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4 animate-pop" onClick={() => setLightbox(null)}>
          <LightboxPhoto assetId={photos[lightbox].assetId} caption={photos[lightbox].caption} />
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {album.coverAssetId === photos[lightbox].assetId && (
              <span className="flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-white"><Icon name="check" size={15} /> Photo à la une de l'album</span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setFramingPhoto(photos[lightbox]); // choose the part shown on the album tile
              }}
              className="rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-white press hover:bg-white/25"
            >
              {album.coverAssetId === photos[lightbox].assetId ? "Recadrer la photo à la une" : "Mettre à la une"}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void applyToProfile("avatar", photos[lightbox].assetId);
              }}
              disabled={profileSaving}
              className="rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-white press hover:bg-white/25 disabled:opacity-50"
            >
              Photo de profil
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void applyToProfile("cover", photos[lightbox].assetId);
              }}
              disabled={profileSaving}
              className="rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-white press hover:bg-white/25 disabled:opacity-50"
            >
              Couverture du profil
            </button>
            <button className="rounded-full btn-brand px-5 py-2 text-sm font-semibold press">Fermer</button>
          </div>
          {profileMessage && (
            <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-sm text-white">
              {profileDone && <Icon name="check" size={15} />}
              {profileMessage}
            </p>
          )}
        </div>
      )}

      {slideshow && (
        <Slideshow
          title={album.title}
          slides={photos.map((p) => ({ assetId: p.assetId, caption: p.caption, date: p.createdAt }))}
          onClose={() => setSlideshow(false)}
        />
      )}

      {framingPhoto && (
        <FramingEditor
          assetId={framingPhoto.assetId}
          aspect={1} // album tiles are square
          initial={album.coverAssetId === framingPhoto.assetId ? album.coverFraming : null}
          title="Cadrer la photo à la une"
          onCancel={() => setFramingPhoto(null)}
          onSave={(f) => {
            setAlbumCover(albumId, framingPhoto.id, f).then(setAlbum).catch(() => {});
            setFramingPhoto(null);
          }}
        />
      )}
    </div>
  );
}

/** The photo in the album lightbox, with its 🐾 hidden notes (a tap on the photo still closes). */
function LightboxPhoto({ assetId, caption }: { assetId: number; caption: string | null }) {
  const hidden = useHiddenNotes(assetId);
  return (
    <>
      <div className="relative max-w-full">
        <AssetImage assetId={assetId} className="max-h-[70vh] max-w-full rounded-token object-contain" />
        <PawLayer notes={hidden.notes} onFound={hidden.found} />
      </div>
      {caption && <p className="mt-3 text-center text-white">{caption}</p>}
      <div className="mt-3 flex w-full justify-center">
        <HiddenNotesPanel assetId={assetId} notes={hidden.notes} revealed={hidden.revealed} onChanged={hidden.reload} />
      </div>
    </>
  );
}
