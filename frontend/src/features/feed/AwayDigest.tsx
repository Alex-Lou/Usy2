import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { albumGrowth } from "../albums/albumSeen";
import { listAlbums } from "../albums/api";
import { useHubStates } from "../games/hubStates";
import { liteOn } from "../../lib/lite";
import { Neon, type NeonName } from "../../components/ui/Neon";

interface Row {
  to: string;
  sign: NeonName;
  text: string;
  go: string;
}

const GAME_SIGNS: Record<string, [NeonName, string]> = {
  "/jeux/bataille": ["bataille", "la Bataille"],
  "/jeux/petit-bac": ["petitbac", "le Petit Bac"],
  "/jeux/morpion": ["morpion", "le Morpion"],
  "/jeux/quiz": ["quiz", "le Quiz"],
  "/jeux/direct": ["direct", "En direct"],
};

/**
 * ✨ « Pendant ton absence » (« MemoCat vivant, la suite »): what moved since I last came, a line
 * each, in turn: photos added to an album, the games waiting for me, today's question she
 * answered. A touch goes there. Nothing new: no card.
 */
export function AwayDigest() {
  // A moment after the home itself (its posts first: these few small calls never compete with them).
  const [go, setGo] = useState(false);
  useEffect(() => {
    if (liteOn()) return; // (🔋 saving the battery: no digest, none of its calls)
    const t = window.setTimeout(() => setGo(true), 1500);
    return () => window.clearTimeout(t);
  }, []);
  return go ? <Digest /> : null;
}

function Digest() {
  const { user } = useAuth();
  const me = user?.id;
  const { tiles, nousDaily, partnerName } = useHubStates(me);
  const [albums, setAlbums] = useState<Row[]>([]);

  useEffect(() => {
    if (!me) return;
    let alive = true;
    listAlbums(0, 12)
      .then((p) => {
        if (!alive) return;
        setAlbums(
          albumGrowth(me, p.content).map(({ album, added }) => ({
            to: `/albums/${album.id}`,
            sign: "photo" as NeonName,
            text: `${added} photo${added > 1 ? "s" : ""} dans « ${album.title} »`,
            go: "Voir",
          })),
        );
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [me]);

  const games: Row[] = Object.entries(GAME_SIGNS)
    .filter(([to]) => tiles[to]?.mine)
    .map(([to, [sign, name]]) => ({ to, sign, text: `À toi : ${name}`, go: "Jouer" }));
  const rows: Row[] = [
    ...albums,
    ...games,
    ...(nousDaily ? [{ to: "/jeux/nous", sign: "nousdeux" as NeonName, text: `${partnerName ?? "L'autre"} a répondu à la question du jour`, go: "Deviner" }] : []),
  ];
  if (!rows.length) return null;

  return (
    <section className="card p-4 animate-fade-up" aria-label="Pendant ton absence">
      <h2 className="mb-1 font-display text-lg font-bold">Pendant ton absence</h2>
      <ul>
        {rows.map((r, i) => (
          <li key={r.to} className="mc-away-row border-t border-border first:border-t-0" style={{ animationDelay: `${i * 0.15}s` }}>
            <Link to={r.to} className="flex items-center gap-3 py-2 text-sm press">
              <Neon name={r.sign} size={28} />
              <span className="min-w-0 flex-1 truncate text-text">{r.text}</span>
              <span className="text-xs font-semibold text-primary">{r.go}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
