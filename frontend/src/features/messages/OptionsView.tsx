import { AppCredit } from "../../components/layout/AppCredit";
import { useEffect, useRef, useState } from "react";
import { AssetImage } from "../../components/AssetImage";
import { Icon } from "../../components/ui/Icon";
import { SaveButton, useSaving } from "../../components/ui/SaveButton";
import { uploadImage } from "../../lib/api/assets";
import { StonePawButton } from "../calls/CallButtons";
import { backdropTints } from "./ChatBackdrop";
import { ColorWheel } from "./ColorWheel";
import { MsgIcon } from "./icons";
import { backgroundOf, PATTERNS, sameBackground, START, tryMessageBackground, type BackgroundBase, type MessageBackground, type PatternId } from "./messageBackground";
import { LumSlider } from "./LumSlider";
import { QuickSandbox, QuietTools, SandboxTools } from "./OwnerTools";
import { CalmTools, type CalmControls } from "./CalmTools";
import { OptionsGroup, OptionsSection } from "./OptionsSection";
import { BatteryOptions, batterySummary } from "./BatteryOptions";
import { useOurs } from "./kaomojiOurs";
import { readEcho } from "./sandbox";
import { CybwujiOptions, cybwujiSummary } from "./cybwuji/CybwujiOptions";
import { CompanionOptions, companionSummary } from "./cybwuji/CompanionOptions";
import { CybwujiFace } from "./cybwuji/Cybwuji";
import { useCybwuji } from "./cybwuji/settings";
import { applyColors, EMERALD, inUse, PALETTES, sameColors, sameLook, sampleStyle, type MessageColors, type Tint } from "./messageColors";
import { SCENE_LIST, tryMessageFx, tryMessageScene, tryMessageSky, tryMessageSparks, type SceneId, type SkySetting } from "./scene/messageScene";
import { figureOf, SKY_LEVELS, type MyFigure, type SkyFigure } from "./scene/sky";
import { SkyOptions } from "./scene/SkyOptions";
import { emitScene } from "./scene/sceneBus";
import { ScenePicker } from "./scene/ScenePicker";
import { Neon } from "../../components/ui/Neon";
import { DiagSetting } from "../profile/DiagSetting";

const COUNTS = [
  { count: 1, label: "1 couleur", hint: "tout pareil" },
  { count: 2, label: "2 couleurs", hint: "boutons + verre" },
  { count: 3, label: "3 couleurs", hint: "+ un reflet" },
] as const;
const ROLES = ["stone", "glass", "glow"] as const;
const KINDS = [
  { kind: null, label: "Aucun" },
  { kind: "photo", label: "Photo" },
  { kind: "gradient", label: "Dégradé" },
  { kind: "plain", label: "Couleur unie" },
] as const;

/**
 * ⋮ → Options: my MemoChat colours (theirs stay theirs). Whatever is tried shows at once on the
 * whole screen, a preview in the section that needs it; « Enregistrer » (its bar comes when
 * something changed) keeps it on my account, leaving without it goes back to the saved ones. The
 * living scene is tried the same way, and kept on this phone. Everything is put away in sections
 * that unfold (OptionsSection), one at a time, inside categories that unfold too (OptionsGroup), all
 * closed on arriving.
 * {@code owner}: the guardian's own tools (« Rien que pour moi »), on his account alone; null elsewhere.
 * {@code calm}: « Calmer le jeu », for both (his among his own tools, hers on its own).
 */
export function OptionsView({ saved, onSave, savedBackground, onSaveBackground, savedScene, onSaveScene, savedFx, onSaveFx, savedSparks, onSaveSparks, savedSky, onSaveSky, myFigures, onBack, partnerName, myName, calm, owner = null, onOpenWorkshop }: {
  saved: MessageColors;
  onSave: (colors: MessageColors) => Promise<void>;
  savedBackground: MessageBackground | null;
  onSaveBackground: (background: MessageBackground | null) => Promise<void>;
  savedScene: SceneId | null;
  onSaveScene: (scene: SceneId | null) => Promise<void>;
  savedFx: boolean;
  onSaveFx: (on: boolean) => Promise<void>;
  /** The scenes with sparks round the bubbles (Scène vivante → Particules), on this phone. */
  savedSparks: SceneId[];
  onSaveSparks: (scenes: SceneId[]) => Promise<void>;
  /** The constellations' figure and brightness (Scène vivante), on this phone; and the ones drawn here. */
  savedSky: SkySetting;
  onSaveSky: (sky: SkySetting) => Promise<void>;
  myFigures: { mine: MyFigure[]; add: (f: SkyFigure) => string; remove: (id: string) => void };
  onBack: () => void;
  partnerName: string;
  /** My display name (the calm question is in my name). */
  myName: string;
  calm: CalmControls;
  owner?: { muted: boolean; onOpenSandbox: () => void } | null;
  /** (◕ᴗ◕) « ✎ Créer »: back to the conversation, the kaomoji drawer open on its workshop. */
  onOpenWorkshop: () => void;
}) {
  const [draft, setDraft] = useState(saved);
  const [state, setState] = useState<{ busy: boolean; text: string | null; ok?: boolean }>({ busy: false, text: null });
  const saving = useSaving();
  const keep = useRef(saved);
  keep.current = saved;
  useEffect(() => applyColors(draft), [draft]);
  useEffect(() => () => applyColors(keep.current), []); // left without saving: the saved ones again

  // The background, tried the same way: on the whole screen at once, the saved one again on leaving.
  const [background, setBackground] = useState(savedBackground);
  const touchedBackground = useRef(false);
  useEffect(() => {
    if (!touchedBackground.current) setBackground(savedBackground); // came from the server after opening
  }, [savedBackground]);
  useEffect(() => tryMessageBackground(background), [background]);
  useEffect(() => () => tryMessageBackground(undefined), []);
  // The living scene, tried the same way.
  const [scene, setScene] = useState(savedScene);
  useEffect(() => tryMessageScene(scene), [scene]);
  useEffect(() => () => tryMessageScene(undefined), []);
  const changeScene = (next: SceneId | null) => {
    setScene(next);
    setState({ busy: false, text: null });
  };
  // The effects on the bubbles, tried the same way; « Voir » plays them on the preview above.
  const [fxOn, setFxOn] = useState(savedFx);
  useEffect(() => tryMessageFx(fxOn), [fxOn]);
  useEffect(() => () => tryMessageFx(undefined), []);
  const changeFx = (on: boolean) => {
    setFxOn(on);
    setState({ busy: false, text: null });
  };
  // The sparks round the bubbles, kept for each scene apart, tried the same way; « Voir » plays them on the preview.
  const [sparks, setSparks] = useState(savedSparks);
  useEffect(() => tryMessageSparks(sparks), [sparks]);
  useEffect(() => () => tryMessageSparks(undefined), []);
  const sparksOn = scene !== null && sparks.includes(scene);
  const changeSparks = (on: boolean) => {
    if (!scene) return;
    setSparks((list) => (on ? [...list.filter((s) => s !== scene), scene] : list.filter((s) => s !== scene)));
    setState({ busy: false, text: null });
  };
  const showSparks = () => {
    preview.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => emitScene({ type: "sparksdemo" }), 450);
  };
  const showFx = () => {
    preview.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => emitScene({ type: "fxdemo" }), 450);
  };
  // The constellations' figure and brightness, tried the same way.
  const [sky, setSky] = useState(savedSky);
  useEffect(() => tryMessageSky(sky), [sky]);
  useEffect(() => () => tryMessageSky(undefined), []);
  const changeSky = (next: SkySetting) => {
    setSky(next);
    setState({ busy: false, text: null });
  };
  const skyFigure = figureOf(sky.fig, myFigures.mine);
  const [uploading, setUploading] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const changeBackground = (next: MessageBackground | null) => {
    touchedBackground.current = true;
    setBackground(next);
    setState({ busy: false, text: null });
  };
  // Its two halves, each changed on its own: the base, and the patterns over it.
  const base = background?.base ?? null;
  const pattern = background?.pattern ?? null;
  const changeBase = (next: BackgroundBase | null) => changeBackground(backgroundOf(next, pattern));
  const changePattern = (next: PatternId | null) => changeBackground(backgroundOf(base, next));
  const pickKind = (kind: (typeof KINDS)[number]["kind"]) => {
    if (kind === "photo") return photoInput.current?.click(); // chosen once a photo is picked
    if (kind === (base?.kind ?? null)) return;
    if (kind === null) changeBase(null);
    else if (kind === "gradient") changeBase({ kind, from: START.from, to: START.to });
    else changeBase({ kind, color: START.plain });
  };
  async function choosePhoto(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setState({ busy: false, text: null });
    try {
      const asset = await uploadImage(file);
      changeBase({ kind: "photo", assetId: asset.id });
    } catch {
      setState({ busy: false, text: "La photo n'a pas pu être envoyée : réessaie." });
    } finally {
      setUploading(false);
    }
  }

  // The preview, in the section that needs it (Couleurs, Effets): only to look at.
  const preview = useRef<HTMLDivElement | null>(null);
  const previewRef = (el: HTMLDivElement | null) => {
    preview.current = el;
    el?.setAttribute("inert", "");
  };
  // One category open at a time, one section open in it, all closed on arriving.
  const [group, setGroup] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (id: string) => () => setOpen((o) => (o === id ? null : id));
  const toggleGroup = (id: string) => () => {
    setGroup((g) => (g === id ? null : id));
    setOpen(null);
  };
  const ours = useOurs();
  const cyb = useCybwuji();
  const [echo, setEcho] = useState(readEcho); // the guardian's sandbox (its summary)

  const change = (next: MessageColors) => {
    setDraft(next);
    setState({ busy: false, text: null });
  };
  const slide = (i: number, t: Tint) => change({ ...draft, [ROLES[i]]: t });
  // One more colour: its circle comes out beside the others (not hidden under one of them).
  const withCount = (count: MessageColors["count"]): MessageColors => {
    const next = { ...draft, count };
    const same = (a: Tint, b: Tint) => a.hue === b.hue && a.sat === b.sat;
    if (count >= 2 && draft.count < 2 && same(next.glass, next.stone)) next.glass = { hue: (next.stone.hue + 25) % 360, sat: next.stone.sat };
    if (count === 3 && draft.count < 3 && same(next.glow, next.glass)) next.glow = { hue: (next.glass.hue + 70) % 360, sat: next.glass.sat };
    return next;
  };
  const palette = PALETTES.find((p) => sameColors(p.colors, draft));
  const colorsDirty = !sameLook(draft, saved);
  const backgroundDirty = !sameBackground(background, savedBackground);
  const sceneDirty = scene !== savedScene;
  const fxDirty = fxOn !== savedFx;
  const sparksDirty = [...sparks].sort().join() !== [...savedSparks].sort().join();
  const skyDirty = sky.fig !== savedSky.fig || sky.level !== savedSky.level;
  const dirty = colorsDirty || backgroundDirty || sceneDirty || fxDirty || sparksDirty || skyDirty;
  const labels = draft.count === 1 ? ["Tout"] : ["Boutons", "Verre", "Reflet"];

  async function save() {
    setState({ busy: true, text: null });
    const onAccount = colorsDirty || backgroundDirty, onPhone = sceneDirty || fxDirty || sparksDirty || skyDirty;
    const ok = await saving.run(() =>
      Promise.all([colorsDirty && onSave(draft), backgroundDirty && onSaveBackground(background), sceneDirty && onSaveScene(scene), fxDirty && onSaveFx(fxOn), sparksDirty && onSaveSparks(sparks), skyDirty && onSaveSky(sky)]),
    );
    // Failed: the button says it (red, « Réessayer »).
    setState(ok ? { busy: false, ok: true, text: onAccount ? (onPhone ? "Couleurs et fond sur tous tes appareils, scène et effets sur ce téléphone." : "Sur tous tes appareils.") : "Sur ce téléphone." } : { busy: false, text: null });
  }
  /** « Annuler »: everything tried goes back to what is saved. */
  function revert() {
    setDraft(saved);
    changeBackground(savedBackground);
    setScene(savedScene);
    setFxOn(savedFx);
    setSparks(savedSparks);
    setSky(savedSky);
    setState({ busy: false, text: null });
  }

  // What each closed section says (« · à enregistrer » while tried and not kept).
  const notKept = (dirtyHere: boolean) => (dirtyHere ? " · à enregistrer" : "");
  const kind = KINDS.find((k) => k.kind === (base?.kind ?? null))?.label ?? "Aucun";
  const patternName = PATTERNS.find((p) => p.id === pattern)?.label;
  const sums = {
    colors: `${palette ? palette.name : "Sur mesure"} · ${COUNTS[draft.count - 1].label}${notKept(colorsDirty)}`,
    background: `${kind}${patternName ? ` · motif ${patternName}` : ""}${notKept(backgroundDirty)}`,
    scene: `${scene === "belier" ? `Constellation · ${skyFigure.name}` : scene === "constellation" ? "Constellation · notre ciel" : (SCENE_LIST.find((x) => x.id === scene)?.name ?? "Aucune")}${scene === "belier" || scene === "constellation" ? ` · ${SKY_LEVELS[sky.level]?.label.toLowerCase()}` : ""}${sparksOn ? " · particules" : ""}${notKept(sceneDirty || sparksDirty || skyDirty)}`,
    fx: `${fxOn ? "Activés" : "Désactivés"}${notKept(fxDirty)}`,
    kao: ours.length ? `${ours.length} dans ★ Les nôtres` : "Crée les tiens, pièce par pièce",
    calm: calm.view.phase !== "NONE" ? "En pause" : "Proposer de parler calmement",
  };
  const chip = (on: boolean) => "msg-field msg-count rounded-full px-3.5 py-1.5 text-[13px] font-semibold press " + (on ? "msg-count--on" : "");
  const glyph = (name: "scene" | "bubbles" | "dove") => <MsgIcon name={name} size={19} />;

  // The little conversation in my colours (Couleurs; Effets plays them on it).
  const previewBox = (
    <div ref={previewRef} className="msg-field pointer-events-none rounded-[18px] px-3 pb-3 pt-2" aria-hidden="true">
      <div className="flex justify-end gap-1">
        <StonePawButton label="Appel vocal" onClick={() => {}}><MsgIcon name="phone" size={15} /></StonePawButton>
        <StonePawButton label="Appel vidéo" onClick={() => {}}><MsgIcon name="video" size={15} /></StonePawButton>
      </div>
      <div className="msg-in mt-1 flex" data-fx-preview="in"><div className="msg-bubble text-[14px]">Coucou toi 🌙 <span className="msg-meta">21:05</span></div></div>
      <div className="msg-out mt-1.5 flex justify-end" data-fx-preview="out"><div className="msg-bubble text-[14px]">J'essaie mes couleurs ✨ <span className="msg-meta">21:06</span></div></div>
      <div className="mt-2.5 flex items-center gap-2">
        <span className="msg-field flex h-10 flex-1 items-center rounded-full px-4 text-[13px] text-text-muted">Message</span>
        <span className="msg-cta grid h-10 w-10 place-items-center rounded-full"><Icon name="mic" size={19} /></span>
      </div>
    </div>
  );

  return (
    <>
      <header className="msg-bar flex shrink-0 items-center gap-2 px-2 py-2">
        <button type="button" onClick={onBack} aria-label="Retour" className="grid h-10 w-10 place-items-center rounded-full press">
          <Icon name="chevronLeft" size={22} />
        </button>
        <h1 className="text-[15px] font-bold">Options</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-md flex-col gap-2 px-4 pb-10 pt-4">
          {owner && <QuickSandbox onOpen={owner.onOpenSandbox} />}


          <OptionsGroup title="Apparence" summary={`Couleurs · Fond · Scène · Effets${notKept(colorsDirty || backgroundDirty || sceneDirty || fxDirty || sparksDirty || skyDirty)}`} open={group === "look"} onToggle={toggleGroup("look")}>
            <OptionsSection glyph={<Icon name="palette" size={19} />} title="Couleurs" who="pour moi" summary={sums.colors} open={open === "colors"} onToggle={toggle("colors")}>
              <p className="text-xs text-text-muted">Rien que chez toi : {partnerName} garde les siennes.</p>
              {previewBox}
              <section aria-labelledby="msg-count">
                <h3 id="msg-count" className="text-[13px] font-bold">Combien de couleurs ?</h3>
                <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="msg-count">
                  {COUNTS.map((c) => (
                    <button
                      key={c.count}
                      type="button"
                      role="radio"
                      aria-checked={draft.count === c.count}
                      onClick={() => change(withCount(c.count))}
                      className={"msg-field msg-count rounded-[14px] px-2 pb-2 pt-2.5 text-center press " + (draft.count === c.count ? "msg-count--on" : "")}
                    >
                      <span className="msg-colors msg-count-bar block" style={sampleStyle(withCount(c.count))} />
                      <b className="mt-1.5 block text-[14px]">{c.label}</b>
                      <span className="block text-[10.5px] text-text-muted">{c.hint}</span>
                    </button>
                  ))}
                </div>
              </section>
              <section aria-labelledby="msg-palettes">
                <h3 id="msg-palettes" className="text-[13px] font-bold">Palettes</h3>
                <div className="mt-2 grid grid-cols-4 gap-x-1.5 gap-y-3">
                  {PALETTES.map((p) => (
                    <button key={p.name} type="button" onClick={() => change({ ...p.colors, lum: draft.lum })} aria-pressed={palette === p} className="flex flex-col items-center gap-1.5 text-[11.5px] press">
                      <span className={"msg-colors msg-swatch " + (palette === p ? "msg-swatch--on" : "")} style={sampleStyle(p.colors)}>
                        {p.colors.count === 3 && <i className="msg-swatch-glow" />}
                      </span>
                      <span className={palette === p ? "font-bold" : "text-text-muted"}>{p.name}</span>
                    </button>
                  ))}
                  <span className="flex flex-col items-center gap-1.5 text-[11.5px]">
                    <span className={"msg-swatch msg-swatch--custom " + (palette ? "" : "msg-swatch--on")} aria-hidden="true" />
                    <span className={palette ? "text-text-muted" : "font-bold"}>Sur mesure</span>
                  </span>
                </div>
              </section>
              <section aria-labelledby="msg-lum">
                <h3 id="msg-lum" className="text-[13px] font-bold">Plus foncé ou plus clair</h3>
                <div className="msg-field mt-2 rounded-[16px] px-3 py-3">
                  <LumSlider value={draft.lum} onChange={(lum) => change({ ...draft, lum })} />
                </div>
              </section>
              <section className="msg-field flex flex-col items-center gap-2 rounded-[18px] px-3 py-4" aria-label="Sur mesure">
                <ColorWheel tints={inUse(draft)} labels={labels} onChange={slide} />
                <p className="text-center text-[11px] text-text-muted">Fais glisser les cercles : le tour change la couleur, le centre l'adoucit.</p>
              </section>
              <button type="button" onClick={() => change(EMERALD)} disabled={sameLook(draft, EMERALD)} className="msg-field rounded-[14px] py-2.5 text-sm font-semibold press disabled:opacity-50">
                Rétablir l'émeraude
              </button>
            </OptionsSection>

            <OptionsSection glyph={<Icon name="images" size={19} />} title="Fond" who="pour moi" summary={sums.background} open={open === "background"} onToggle={toggle("background")}>
              <p className="text-xs text-text-muted">Derrière ta conversation, rien que chez toi.</p>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Fond">
                {KINDS.map((k) => {
                  const on = (base?.kind ?? null) === k.kind;
                  return (
                    <button
                      key={k.label}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => pickKind(k.kind)}
                      disabled={uploading}
                      className={"msg-field msg-count rounded-full px-3.5 py-1.5 text-[13px] font-semibold press " + (on ? "msg-count--on" : "")}
                    >
                      {k.kind === "photo" && uploading ? "Envoi…" : k.label}
                    </button>
                  );
                })}
              </div>
              {base?.kind === "photo" && (
                <div className="msg-field flex items-center gap-3 rounded-[18px] p-2.5">
                  <AssetImage assetId={base.assetId} className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                  <p className="min-w-0 flex-1 text-xs text-text-muted">Assombrie et un peu floue, pour que les bulles restent lisibles.</p>
                  <button type="button" onClick={() => photoInput.current?.click()} disabled={uploading} className="msg-cta shrink-0 rounded-full px-3 py-1.5 text-xs font-bold press">
                    Changer
                  </button>
                </div>
              )}
              {base?.kind === "gradient" && (
                <div className="msg-field flex flex-col items-center gap-2 rounded-[18px] px-3 py-4">
                  <ColorWheel tints={[base.from, base.to]} labels={["Haut", "Bas"]} onChange={(i, t) => changeBase(i === 0 ? { ...base, from: t } : { ...base, to: t })} />
                  <div className="w-full pt-2">
                    <LumSlider tone="bg" value={base.lum ?? 50} sample={backdropTints(base)} onChange={(lum) => changeBase({ ...base, lum })} />
                  </div>
                </div>
              )}
              {base?.kind === "plain" && (
                <div className="msg-field flex flex-col items-center gap-2 rounded-[18px] px-3 py-4">
                  <ColorWheel tints={[base.color]} labels={["Fond"]} onChange={(_, t) => changeBase({ ...base, color: t })} />
                  <div className="w-full pt-2">
                    <LumSlider tone="bg" value={base.lum ?? 50} sample={backdropTints(base)} onChange={(lum) => changeBase({ ...base, lum })} />
                  </div>
                </div>
              )}
              <h3 id="msg-patterns" className="mt-1 text-[13px] font-bold">Motifs par-dessus</h3>
              <div className="-mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="msg-patterns">
                {[{ id: null, label: "Aucun" }, ...PATTERNS].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    role="radio"
                    aria-checked={pattern === p.id}
                    onClick={() => changePattern(p.id)}
                    className={"msg-field msg-count rounded-full px-3.5 py-1.5 text-[13px] font-semibold press " + (pattern === p.id ? "msg-count--on" : "")}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </OptionsSection>

            <OptionsSection glyph={glyph("scene")} title="Scène vivante" who="ce téléphone" summary={sums.scene} open={open === "scene"} onToggle={toggle("scene")}>
              <ScenePicker value={scene} onChange={changeScene} figure={skyFigure} />
              {(scene === "belier" || scene === "constellation") && (
                <SkyOptions scene={scene} onScene={changeScene} value={sky} onChange={changeSky} mine={myFigures.mine} onAdd={myFigures.add} onRemove={myFigures.remove} />
              )}
              {scene && (
                <>
                  <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Particules autour des bulles">
                    <span className="mr-auto text-[13px] font-semibold">Particules autour des bulles</span>
                    {[{ on: false, label: "Non" }, { on: true, label: "Oui" }].map((o) => (
                      <button key={o.label} type="button" role="radio" aria-checked={sparksOn === o.on} onClick={() => changeSparks(o.on)} className={chip(sparksOn === o.on)}>
                        {o.label}
                      </button>
                    ))}
                    {sparksOn && (
                      <button type="button" onClick={showSparks} className="msg-field flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold press">
                        <Icon name="play" size={13} />
                        Voir
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-text-muted">
                    Avec {scene === "belier" ? "Constellation" : SCENE_LIST.find((x) => x.id === scene)?.name} : un petit éclat de points à la couleur de qui écrit, autour d'un nouveau message, puis plus rien. Retenu pour chaque scène ; rien quand le téléphone demande moins d'animations.
                  </p>
                  {sparksOn && previewBox}
                </>
              )}
            </OptionsSection>

            <OptionsSection glyph={glyph("bubbles")} title="Effets sur les bulles" who="ce téléphone" summary={sums.fx} open={open === "fx"} onToggle={toggle("fx")}>
              <p className="text-xs text-text-muted">
                Au moment seulement : une lumière autour d'un nouveau message, les pattes quand {partnerName} écrit, une bulle de lumière quand c'est lu, un éclat pour une réaction, un fil vers le message auquel on répond. Au repos, les bulles restent les mêmes. Rien que sur ce téléphone.
              </p>
              <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Effets sur les bulles">
                {[{ on: false, label: "Désactivés" }, { on: true, label: "Activés" }].map((o) => (
                  <button key={o.label} type="button" role="radio" aria-checked={fxOn === o.on} onClick={() => changeFx(o.on)} className={chip(fxOn === o.on)}>
                    {o.label}
                  </button>
                ))}
                {fxOn && (
                  <button type="button" onClick={showFx} className="msg-field ml-auto flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold press">
                    <Icon name="play" size={13} />
                    Voir
                  </button>
                )}
              </div>
              {fxOn && previewBox}
            </OptionsSection>
          </OptionsGroup>

          <OptionsGroup title="Expression" summary={cyb.companionAllowed ? "Kaomoji · Cybwuji · Compagnon" : "Kaomoji · Cybwuji"} open={group === "say"} onToggle={toggleGroup("say")}>
            <OptionsSection glyph="(◕ᴗ◕)" title="Kaomoji" who="pour nous deux" summary={sums.kao} open={open === "kao"} onToggle={toggle("kao")}>
              <p className="text-xs text-text-muted">Crée les tiens, pièce par pièce : ils vont dans ★ Les nôtres, chez toi et chez {partnerName}.</p>
              <button type="button" onClick={onOpenWorkshop} className="msg-cta self-start rounded-full px-4 py-2 text-[13px] font-bold press">
                ✎ Créer
              </button>
            </OptionsSection>

            <OptionsSection glyph={<span className="text-[17px] leading-none">✦</span>} title="Cybwuji" who="pour moi" summary={cybwujiSummary(cyb)} open={open === "cyb"} onToggle={toggle("cyb")}>
              <CybwujiOptions partnerName={partnerName} />
            </OptionsSection>

            {cyb.companionAllowed && (
              <OptionsSection glyph={<CybwujiFace who="pip" size={22} theme={cyb.colours === "theme"} />} title="Compagnon" who="pour moi" summary={companionSummary(cyb)} open={open === "pet"} onToggle={toggle("pet")}>
                <CompanionOptions />
              </OptionsSection>
            )}
          </OptionsGroup>

          <OptionsGroup title="Téléphone" summary="Économie de batterie" open={group === "phone"} onToggle={toggleGroup("phone")}>
            <OptionsSection glyph={<Neon name="batterie" size={22} />} title="Économie de batterie" who="ce téléphone" summary={batterySummary()} open={open === "battery"} onToggle={toggle("battery")}>
              <BatteryOptions />
            </OptionsSection>
          </OptionsGroup>

          <OptionsGroup title="Conversation" summary="Calmer le jeu" open={group === "talk"} onToggle={toggleGroup("talk")}>
            <OptionsSection glyph={glyph("dove")} title="Calmer le jeu" who="pour nous deux" summary={sums.calm} open={open === "calm"} onToggle={toggle("calm")}>
              <CalmTools partnerName={partnerName} myName={myName} partner={owner ? "elle" : "il"} calm={calm} />
            </OptionsSection>
          </OptionsGroup>

          {owner && (
            <OptionsGroup title="Rien que pour moi" summary="Sourdine · Bac à sable · Lenteurs" open={group === "mine"} onToggle={toggleGroup("mine")}>
              <OptionsSection glyph={<Icon name="bellOff" size={19} />} title="Sourdine" summary={owner.muted ? "Activée · ses appels sonnent toujours" : "Désactivée"} open={open === "quiet"} onToggle={toggle("quiet")}>
                <QuietTools muted={owner.muted} partnerName={partnerName} />
              </OptionsSection>
              <OptionsSection glyph={<MsgIcon name="edit" size={18} />} title="Bac à sable" summary={`Écho ${echo ? "activé" : "désactivé"}`} open={open === "sandbox"} onToggle={toggle("sandbox")}>
                <SandboxTools echo={echo} onEcho={setEcho} onOpenSandbox={owner.onOpenSandbox} />
              </OptionsSection>
              {/* ⏱ What was slow in MemoChat on this phone: its own list (each app keeps its own), as in MemoCat's Réglages. */}
              <OptionsSection glyph={<Icon name="clock" size={19} />} title="Lenteurs" who="ce téléphone" summary="Ce qui a été lent ici" open={open === "diag"} onToggle={toggle("diag")}>
                <DiagSetting />
              </OptionsSection>
            </OptionsGroup>
          )}
          <input ref={photoInput} type="file" accept="image/*" hidden onChange={(e) => { void choosePhoto(e.target.files?.[0]); e.target.value = ""; }} />
          <div className="mt-4">
            <AppCredit app="MemoChat" />
          </div>
        </div>
      </div>
      {(dirty || saving.state !== "idle") && (
        // Something tried and not kept: « Annuler » or « Enregistrer », always at hand.
        <div className="msg-bar msg-savebar flex shrink-0 flex-col gap-1.5 px-4 pt-2.5 animate-fade-up">
          {state.text && (
            <p role="status" className="flex items-center justify-center gap-1 text-center text-xs text-text-muted">
              {state.ok && <Icon name="check" size={13} className="text-primary" />}
              {state.text}
            </p>
          )}
          <div className="mx-auto flex w-full max-w-md gap-2.5">
            <button type="button" onClick={revert} disabled={!dirty || saving.state === "saving"} className="msg-field flex-1 rounded-[14px] py-3 text-sm font-semibold press disabled:opacity-50">
              Annuler
            </button>
            <SaveButton state={saving.state} onClick={() => void save()} disabled={!dirty} className="msg-cta flex-1 rounded-[14px] py-3 text-sm font-bold press disabled:opacity-60" />
          </div>
        </div>
      )}
    </>
  );
}
