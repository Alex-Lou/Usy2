import { useLocation } from "react-router-dom";
import { useLiveUpdate } from "../../lib/appUpdate";
import { NeonScreen } from "../ui/NeonCat";

/** « Redémarrer » on new screens: the cat says « Mise à jour… » while the app reloads on them (lib/appUpdate). */
export function UpdatingScreen() {
  const live = useLiveUpdate();
  const { pathname } = useLocation();
  if (live.status !== "restarting") return null;
  return <NeonScreen app={pathname.startsWith("/messages") ? "MemoChat" : "MemoCat"} what="Mise à jour" over />;
}
