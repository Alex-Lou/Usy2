import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";
import { Input } from "../../components/ui/Input";
import { Skeleton } from "../../components/ui/Skeleton";
import { EmptyState } from "../../components/ui/states";
import { useInfiniteScroll } from "../../hooks/useInfiniteScroll";
import { createAlbum, listAlbums, listPhotos } from "./api";
import type { Album } from "./types";
import { PageHeader } from "../../components/ui/PageHeader";
import { OurYear } from "./OurYear";
import { AlbumTile, oneAtATime } from "./AlbumTile";
import { albumGrowth } from "./albumSeen";
import { useAuth } from "../auth/useAuth";
import { ago } from "../couple/time";

interface AlbumNews {
  albumId: number;
  title: string;
  count: number;
  by: string;
  at: string;
}

export function AlbumsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<Album[] | null>(null);
  // What the other one added since I last opened each album (told by its tile, once it is near the screen).
  // What was added since I last opened each album: counted from the list alone (no request), then
  // who added it and when, one album at a time (AlbumTile's queue).
  const [grown, setGrown] = useState<Record<number, number>>({});
  const [news, setNews] = useState<AlbumNews[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async (pageNum: number) => {
    setLoading(true);
    try {
      const p = await listAlbums(pageNum, 12);
      setTotalPages(p.totalPages);
      setPage(p.page);
      setItems((prev) => (pageNum === 0 || !prev ? p.content : [...prev, ...p.content]));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(0);
  }, [load]);

  useEffect(() => {
    const me = user?.id;
    if (!me || !items) return;
    const found = albumGrowth(me, items);
    setGrown(Object.fromEntries(found.map((g) => [g.album.id, g.added])));
    let alive = true;
    for (const { album, added } of found) {
      void oneAtATime(() => listPhotos(album.id, 0, 100))
        .then((p) => {
          const theirs = p.content.filter((ph) => ph.uploader.id !== me).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
          if (alive && theirs) setNews((all) => (all.some((n) => n.albumId === album.id) ? all : [...all, { albumId: album.id, title: album.title, count: added, by: theirs.uploader.displayName, at: theirs.createdAt }]));
        })
        .catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [items, user?.id]);

  const hasMore = page + 1 < totalPages;
  const sentinel = useInfiniteScroll<HTMLDivElement>(() => {
    if (!loading && hasMore) load(page + 1);
  }, !loading && hasMore);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    try {
      await createAlbum(title, description || null);
      setTitle("");
      setDescription("");
      setOpen(false);
      load(0);
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Nos albums"
        action={
          <Button onClick={() => setOpen((o) => !o)} variant={open ? "surface" : "brand"} className="!px-3 !py-2 text-sm">
            <Icon name={open ? "x" : "plus"} size={16} />
            {open ? "Fermer" : "Nouvel album"}
          </Button>
        }
      />

      {open && (
        <form onSubmit={submit} className="card animate-fade-up p-4">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titre de l'album" maxLength={150} className="mb-2" />
          <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (optionnel)" maxLength={2000} className="mb-3" />
          <Button type="submit" disabled={creating || !title.trim()}>{creating ? "Création…" : "Créer"}</Button>
        </form>
      )}

      <OurYear />

      {items === null ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="aspect-square" />)}
        </div>
      ) : items.length === 0 ? (
        <EmptyState title="Aucun album" subtitle="Crée le premier et remplis-le de souvenirs." />
      ) : (
        <>
          {news.length > 0 && (
            <ul className="mb-3 flex flex-col gap-1">
              {news.map((n) => (
                <li key={n.albumId} className="animate-fade-up">
                  <Link to={`/albums/${n.albumId}`} className="flex items-center gap-2 text-sm text-text-muted hover:text-text">
                    <Icon name="images" size={15} className="text-primary" />
                    <span className="min-w-0 truncate">
                      {n.by} a ajouté {n.count} photo{n.count > 1 ? "s" : ""} à « {n.title} » · {ago(n.at)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {items.map((album) => <AlbumTile key={album.id} album={album} added={grown[album.id] ?? 0} />)}
          </div>
          {hasMore && <div ref={sentinel} className="py-4 text-center text-sm text-text-muted">{loading ? "Chargement…" : ""}</div>}
        </>
      )}
    </div>
  );
}
