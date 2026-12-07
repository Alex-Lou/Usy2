import { Link } from "react-router-dom";
import { PageHeader } from "../../components/ui/PageHeader";
import { useAuth } from "../auth/useAuth";
import { useHubStates, type Pill, type Vis } from "./hubStates";
import { Neon, type NeonName } from "../../components/ui/Neon";

interface GameCard {
  to: string;
  title: string;
  tagline: string;
  mode: string;
  icon: NeonName;
}

const GAMES: GameCard[] = [
  {
    to: "/jeux/quiz",
    title: "Quiz",
    tagline: "9 thèmes, 450 questions sur un chemin de niveaux… et des défis à se lancer.",
    mode: "Solo · à deux",
    icon: "quiz",
  },
  {
    to: "/jeux/direct",
    title: "En direct",
    tagline: "Quiz en duel ou « Même longueur d'onde » : la même question au même moment. Pas là ? La partie attend.",
    mode: "À deux · en direct",
    icon: "direct",
  },
  {
    to: "/jeux/bataille",
    title: "Bataille navale",
    tagline: "On place nos flottes, un tir chacun… Le gagnant choisit le thème de la revanche.",
    mode: "À deux · tour par tour",
    icon: "bataille",
  },
  {
    to: "/jeux/morpion",
    title: "Morpion",
    tagline: "On aligne nos compagnons, à deux, en temps réel.",
    mode: "À deux · en ligne",
    icon: "morpion",
  },
  {
    to: "/jeux/snake",
    title: "Snake",
    tagline: "Grignote un max de fruits sans te mordre la queue.",
    mode: "Solo · arcade",
    icon: "snake",
  },
  {
    to: "/jeux/mots-fleches",
    title: "Mots fléchés",
    tagline: "Une nouvelle grille à chaque partie, en trois tailles. Seul, ou à deux sur la même grille en direct.",
    mode: "Solo · à deux",
    icon: "fleches",
  },
  {
    to: "/jeux/petit-bac",
    title: "Petit Bac",
    tagline: "Une lettre, nos catégories : le premier qui crie « Stop ! »… et chacun valide les réponses de l'autre.",
    mode: "À deux · direct ou à son rythme",
    icon: "petitbac",
  },
  {
    to: "/jeux/sudoku",
    title: "Sudoku",
    tagline: "Quatre niveaux, de Facile à Expert : une nouvelle grille à chaque partie.",
    mode: "Solo · réflexion",
    icon: "sudoku",
  },
];

/** My best at Snake, as kept on this phone (SnakePage). */
function snakeBest(): number {
  try {
    return Number(localStorage.getItem("memocat.snake.best")) || 0;
  } catch {
    return 0;
  }
}

const PILL: Record<Pill["kind"], string> = { mine: "mc-pill-mine", her: "mc-pill-her", day: "mc-pill-day" };

/** The game as it stands, drawn small in place of its sign (alive.css: .mc-radar, .mc-ttt, .mc-grid). */
function GameVis({ vis }: { vis: Vis }) {
  if (vis.kind === "radar") return <span className="mc-radar" aria-hidden="true">{vis.hit && <i />}</span>;
  if (vis.kind === "ttt")
    return (
      <span className="mc-ttt" aria-hidden="true">
        {vis.board.map((c, i) => <i key={i} className={c === "X" ? "x" : c === "O" ? "o" : ""}>{c === "X" ? "✕" : c === "O" ? "○" : ""}</i>)}
      </span>
    );
  const filled = Math.round((vis.progress / 100) * 16);
  return <span className="mc-grid" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <i key={i} className={i < filled ? "on" : ""} />)}</span>;
}

export function GamesHub() {
  const { user } = useAuth();
  const { tiles, nousDaily, partnerName } = useHubStates(user?.id);
  const best = snakeBest();
  // What waits for me first (the rest keeps its order).
  const games = [...GAMES].sort((a, b) => Number(!!tiles[b.to]?.mine) - Number(!!tiles[a.to]?.mine));

  return (
    <div className="mx-auto max-w-2xl lg:max-w-content">
      <div className="mb-4">
        <PageHeader title="Jeux" subtitle="On joue ensemble ? 💕" />
      </div>

      <Link
        to="/jeux/nous"
        className="nd-hero card group relative mb-4 flex items-center gap-4 overflow-hidden p-5 press animate-fade-up"
        aria-label="Nous deux : questions entre amoureux et devine-moi"
      >
        <Neon name="nousdeux" size={56} className="nd-float" />
        <span className="flex-1">
          <span className="block font-display text-xl font-bold">Nous deux</span>
          <span className="block text-sm opacity-90">
            {nousDaily ? `${partnerName ?? "L'autre"} a répondu à la question du jour. Devine sa réponse…` : "Questions entre amoureux, et devine ce que l'autre a répondu…"}
          </span>
        </span>
        <span className={"rounded-full bg-white/25 px-3 py-1.5 text-sm font-semibold " + (nousDaily ? "mc-beat" : "")}>{nousDaily ? "Deviner →" : "Jouer →"}</span>
      </Link>

      {/* Tiles, two per row even on a phone: the whole tile opens the game. */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {games.map((g) => {
          const t = tiles[g.to];
          const line = t?.line ?? (g.to === "/jeux/snake" && best ? `Ton record : ${best}.` : null);
          return (
            <Link key={g.to} to={g.to} className={"card group relative flex flex-col gap-1.5 p-4 press transition hover:border-primary/60 " + (t?.mine ? "mc-tile-mine" : "")}>
              {t?.pill && (
                <span className={`mc-pill ${PILL[t.pill.kind]} absolute right-3 top-3 rounded-full px-2 py-0.5 text-[11px] font-bold animate-pop`}>
                  {t.pill.text}
                </span>
              )}
              {t?.vis ? <GameVis vis={t.vis} /> : <Neon name={g.icon} size={44} className="transition group-hover:scale-110" />}
              <h2 className="font-display text-base font-bold leading-tight">{g.title}</h2>
              <p className="line-clamp-2 text-xs text-text-muted">{line ?? g.tagline}</p>
              <span className="mt-auto pt-1 text-[11px] font-medium text-text-muted">{t?.score ? <b className="inline-flex items-center gap-1 text-text">{t.scoreSign && <Neon name={t.scoreSign} size={16} />}{t.score}</b> : g.mode}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
