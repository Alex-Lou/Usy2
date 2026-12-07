import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { SaveButton, useSaving } from "../../components/ui/SaveButton";
import { ApiError } from "../../lib/api/client";
import { useAuth } from "../auth/useAuth";
import { compact, pageVars, PRESETS, skin } from "../profile/partStyle";
import { LookScope, lookOf, lookToTheme } from "../profile/LookScope";
import { LookTools } from "../profile/LookTools";
import { InlineBackdrop, PageBackdrop } from "../profile/ProfileBody";
import { SpaceSwitcher } from "../profile/SpaceSwitcher";
import { StyleControls } from "../profile/StyleControls";
import type { PartStyle } from "../profile/types";
import { onCoupleActivity } from "./activity";
import { NO_STYLE, type CoupleStyle } from "./coupleStyle";
import { getNousTheme, saveNousTheme } from "./api";
import { NousPanel } from "./NousPanel";
import { SharedAppearancePanel } from "./SharedAppearancePanel";
import { PageHeader } from "../../components/ui/PageHeader";
import { Icon, type IconName } from "../../components/ui/Icon";
import { Neon } from "../../components/ui/Neon";

type Tab = "nous" | "allure" | "reglages";
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: "nous", label: "Nous", icon: "hearts" },
  { id: "allure", label: "Allure", icon: "palette" },
  { id: "reglages", label: "Réglages communs", icon: "sliders" },
];

type NousParts = { page?: PartStyle; cards?: PartStyle };
/** Its fine parts (Plus d'options) and its look with the tools of Style de MemoCat. */
type NousLook = { parts: NousParts; style: CoupleStyle };
const NO_LOOK: NousLook = { parts: {}, style: NO_STYLE };
type Target = "presets" | "page" | "cards";
const TARGETS: { id: Target; label: string; icon: IconName }[] = [
  { id: "presets", label: "Thèmes prêts", icon: "sparkles" },
  { id: "page", label: "Fond", icon: "images" },
  { id: "cards", label: "Cartes", icon: "cards" },
];

/** Our space in its own look: its background behind the page (the look's, else the page part's), its cards dressed. */
function NousSpace({ look, myId, inline = false }: { look: NousLook; myId: number | undefined; inline?: boolean }) {
  const page = look.parts.page ?? {};
  return (
    <LookScope look={look.style} backdrop={inline ? "inline" : "page"} style={pageVars(page)} className={"relative text-text " + (inline ? "isolate overflow-hidden rounded-token p-4" : "")}>
      {!look.style.background && (inline ? <InlineBackdrop look={page} /> : <PageBackdrop look={page} />)}
      <NousPanel myId={myId} look={skin(look.parts.cards ?? {})} />
    </LookScope>
  );
}

/**
 * 💞 "Notre profil": our shared space — since when, moods, notes, lists,
 * memories — in a look of its own that we choose together, and the app's
 * look chosen by the two of us. Both can edit everything here.
 */
export function OurProfilePage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab: Tab = (["allure", "reglages"] as const).find((t) => t === params.get("onglet")) ?? "nous";
  const [saved, setSaved] = useState<NousLook>(NO_LOOK);
  const [draft, setDraft] = useState<NousLook | null>(null); // the look being edited
  const [target, setTarget] = useState<Target>("presets");
  const saving = useSaving();
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    getNousTheme()
      .then((t) => setSaved({ parts: t.parts ?? {}, style: lookOf(t.style) }))
      .catch(() => {});
  }, []);

  // Either of us may change it: follow, without touching a look being edited.
  useEffect(() => {
    load();
    return onCoupleActivity((a) => a.kind === "appearance" && load());
  }, [load]);

  function go(next: Tab) {
    const q = new URLSearchParams(params);
    if (next === "nous") q.delete("onglet");
    else q.set("onglet", next);
    setParams(q, { replace: true });
  }

  const shown = draft ?? saved;
  const parts = shown.parts;
  const set = (change: (p: NousParts) => NousParts) =>
    setDraft((d) => {
      const cur = d ?? saved;
      return { ...cur, parts: change(cur.parts) };
    });
  const setStyle = (style: CoupleStyle) => setDraft((d) => ({ ...(d ?? saved), style }));

  async function save() {
    if (!draft) return;
    setError(null);
    await saving.run(async () => {
      try {
        const clean = Object.fromEntries(Object.entries(draft.parts).flatMap(([k, v]) => (compact(v) ? [[k, compact(v)]] : [])));
        const t = await saveNousTheme({ parts: clean, style: lookToTheme(draft.style) });
        setSaved({ parts: t.parts ?? {}, style: lookOf(t.style) });
        setDraft(null);
      } catch (err) {
        if (err instanceof ApiError) setError(err.message); // the server's reason; else the button says it
        throw err;
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <SpaceSwitcher />
      <PageHeader title="Notre profil" subtitle="À nous deux : ce qu'on partage, son allure, et celle de l'app." />
      <div role="tablist" aria-label="Rubriques" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 no-scrollbar">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => go(t.id)}
            className={"chip press flex shrink-0 items-center gap-1.5 text-sm " + (tab === t.id ? "border-primary bg-surface-2 font-semibold text-primary" : "text-text-muted hover:border-primary/50")}
          >
            <Icon name={t.icon} glass size={15} /> {t.label}
          </button>
        ))}
      </div>

      {tab === "nous" && <NousSpace look={saved} myId={user?.id} />}

      {tab === "allure" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="lg:order-2">
            <div className="lg:sticky lg:top-[calc(var(--desk-topbar-h)+2rem)]">
              <p className="mb-2 text-sm text-text-muted">Aperçu en direct</p>
              <div className="pointer-events-none max-h-[46dvh] overflow-y-auto rounded-token border border-border lg:max-h-[78dvh]" aria-label="Aperçu de notre espace">
                <div style={{ zoom: 0.62 }}>
                  <NousSpace look={shown} myId={user?.id} inline />
                </div>
              </div>
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-3 lg:order-1">
            <p className="text-xs text-text-muted">L'allure de cet espace seulement, choisie à deux. Nos profils et l'app gardent la leur.</p>
            <LookTools value={shown.style} onChange={setStyle} forTwo />
            <details className="group">
              <summary className="cursor-pointer list-none text-sm font-semibold text-text-muted hover:text-text">
                <span className="group-open:hidden">Plus d'options ▸</span>
                <span className="hidden group-open:inline">Moins d'options ▾</span>
              </summary>
              <div className="mt-3 flex flex-col gap-3">
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Morceau à régler">
                  {TARGETS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={target === t.id}
                      onClick={() => setTarget(t.id)}
                      className={"chip press flex items-center gap-1.5 text-sm " + (target === t.id ? "border-primary bg-surface-2 font-semibold text-primary" : "text-text-muted hover:border-primary/50")}
                    >
                      <Icon name={t.icon} glass size={15} /> {t.label}
                    </button>
                  ))}
                </div>
                {target === "presets" ? (
                  <div className="card p-4">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => set((cur) => ({ page: { ...p.parts.page, photoAssetId: cur.page?.photoAssetId, veil: cur.page?.veil }, cards: p.parts.widgets }))}
                          className="flex flex-col overflow-hidden rounded-token border border-border text-left press hover:border-primary/60"
                        >
                          <span className="h-14" style={{ background: p.swatch }} />
                          <span className="px-3 py-2 text-sm font-semibold">{p.label}</span>
                        </button>
                      ))}
                      <button type="button" onClick={() => set(() => ({}))} className="flex flex-col overflow-hidden rounded-token border border-dashed border-border text-left press hover:border-primary/60">
                        <span className="grid h-14 place-items-center" style={{ background: "var(--app-bg)" }}><Neon name="nuitprofil" size={32} /></span>
                        <span className="px-3 py-2 text-sm font-semibold">Celui de l'app</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <StyleControls
                    key={target}
                    title={target === "page" ? "Fond" : "Cartes"}
                    page={target === "page"}
                    value={parts[target] ?? {}}
                    onChange={(s) => set((cur) => ({ ...cur, [target]: s }))}
                    onReset={() => set((cur) => ({ ...cur, [target]: undefined }))}
                  />
                )}
              </div>
            </details>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          </div>
        </div>
      )}

      {tab === "reglages" && <SharedAppearancePanel />}

      {(draft || saving.state === "done") && ( // saved: the bar stays for its ✓
        <div className="sticky bottom-[calc(var(--tabbar-h)+0.5rem)] z-20 flex flex-wrap items-center gap-2 rounded-token border border-primary/40 bg-surface/95 p-2 shadow-card backdrop-blur lg:bottom-4">
          <span className="px-1 text-sm text-text-muted">{draft ? "Allure modifiée (pour nous deux)" : "Allure enregistrée pour nous deux"}</span>
          <span className="ml-auto flex gap-2">
            {draft && saving.state !== "saving" && <Button variant="ghost" onClick={() => setDraft(null)} className="!px-3 !py-1.5 text-sm">Annuler</Button>}
            <SaveButton
              state={saving.state}
              onClick={() => void save()}
              className="btn-brand press rounded-token px-3 py-1.5 text-sm font-semibold transition hover:brightness-110"
            />
          </span>
        </div>
      )}
    </div>
  );
}
