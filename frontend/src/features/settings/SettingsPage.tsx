import { useCallback, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AppCredit } from "../../components/layout/AppCredit";
import { Icon } from "../../components/ui/Icon";
import { PageHeader } from "../../components/ui/PageHeader";
import { useAuth } from "../auth/useAuth";
import { AccountsSetting } from "../profile/AccountsSetting";
import { FestiveSetting } from "../profile/FestiveSetting";
import { DangerZone } from "../profile/DangerZone";
import { DevicesSetting } from "../profile/DevicesSetting";
import { ExportSetting } from "../profile/ExportSetting";
import { GlassSetting } from "../profile/GlassSetting";
import { NewsSetting } from "../profile/NewsSetting";
import { PasswordSetting } from "../profile/PasswordSetting";
import { NotificationsSetting, PERMISSION_SUMMARY } from "./NotificationsSetting";
import { SettingsCategory } from "./SettingsCategory";
import { systemPermission } from "../notifications/systemNotify";
import { DiagSetting, useIsFirstAccount } from "../profile/DiagSetting";

type Category = "look" | "style" | "alerts" | "feed" | "security" | "accounts" | "festive" | "memories" | "diag";

/** ?ouvrir=… opens one category on arrival (e.g. « Changer mon mot de passe » after a refused device). */
const OPEN_FROM_LINK: Record<string, Category> = { securite: "security", notifications: "alerts" };

/** A line that opens another page (where the setting lives, unchanged). */
function PageLink({ to, label, hint }: { to: string; label: string; hint?: string }) {
  return (
    <Link to={to} className="card flex items-center gap-3 p-4 press hover:border-primary/50">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="block text-xs text-text-muted">{hint}</span>}
      </span>
      <Icon name="chevronDown" size={16} className="-rotate-90 text-text-muted" />
    </Link>
  );
}

/**
 * ⚙️ All of MemoCat's settings in one place, in categories that fold like WuOS's: one open at a
 * time, all closed on arrival. Each setting is the one it was (same component, same saving): only
 * its place changed (before: the ☰ menu, the account menu, the « Moi » tab of my profile).
 */
export function SettingsPage() {
  const { logout } = useAuth();
  const [params] = useSearchParams();
  const [open, setOpen] = useState<Category | null>(() => OPEN_FROM_LINK[params.get("ouvrir") ?? ""] ?? null);
  const [permission, setPermission] = useState(systemPermission);
  const onPermission = useCallback((p: typeof permission) => setPermission(p), []);
  const toggle = (c: Category) => () => setOpen((now) => (now === c ? null : c));
  const first = useIsFirstAccount();

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-3 pb-10">
      <PageHeader title="Réglages" />

      <SettingsCategory glyph="palette" title="Mon apparence" who="pour moi" summary="Mes couleurs · Verre dépoli" open={open === "look"} onToggle={toggle("look")}>
        <PageLink to="/profile/couleurs" label="Mes couleurs" hint="Rien que chez toi, sur tous tes appareils" />
        <GlassSetting />
      </SettingsCategory>

      <SettingsCategory glyph="hearts" title="Style de MemoCat" who="pour nous deux" summary="Couleurs, fond, motifs et matière" open={open === "style"} onToggle={toggle("style")}>
        <PageLink to="/profile/style" label="Couleurs, fond, motifs et matière" hint="On voit le même MemoCat" />
      </SettingsCategory>

      <SettingsCategory glyph="bell" title="Notifications et sons" summary={`${PERMISSION_SUMMARY[permission]} · Sons et vibrations`} open={open === "alerts"} onToggle={toggle("alerts")}>
        <NotificationsSetting onPermission={onPermission} />
      </SettingsCategory>

      <SettingsCategory glyph="news" title="Mon fil et ma barre" summary="Onglet Actus · Barre latérale" open={open === "feed"} onToggle={toggle("feed")}>
        <NewsSetting />
        <PageLink to="/profile/barre" label="Ma barre latérale" hint="Les blocs à côté de ton fil" />
      </SettingsCategory>

      <SettingsCategory glyph="shield" title="Sécurité" summary="Mot de passe et connexions" open={open === "security"} onToggle={toggle("security")}>
        <PasswordSetting />
        <DevicesSetting />
        <DangerZone />
      </SettingsCategory>

      {first && (
        <SettingsCategory glyph="user" title="Comptes" who="toi seul" summary="Bloquer ou débloquer un compte" open={open === "accounts"} onToggle={toggle("accounts")}>
          <AccountsSetting />
        </SettingsCategory>
      )}

      {first && (
        <SettingsCategory glyph="gift" title="Ambiance de Noël" who="toi seul" summary="MemoCat et MemoChat à Noël, pour vous deux" open={open === "festive"} onToggle={toggle("festive")}>
          <FestiveSetting />
        </SettingsCategory>
      )}

      {first && (
        <SettingsCategory glyph="clock" title="Lenteurs" who="ce téléphone" summary="Ce qui a été lent ici" open={open === "diag"} onToggle={toggle("diag")}>
          <DiagSetting />
        </SettingsCategory>
      )}

      <SettingsCategory glyph="download" title="Nos souvenirs" summary="Tout télécharger en un fichier" open={open === "memories"} onToggle={toggle("memories")}>
        <ExportSetting />
      </SettingsCategory>

      <button
        type="button"
        onClick={logout}
        className="card mt-2 flex items-center justify-center gap-2 p-3 font-semibold text-danger press hover:border-danger/50"
      >
        <Icon name="logout" size={18} />
        Se déconnecter
      </button>
      <AppCredit app="MemoCat" />
    </div>
  );
}
