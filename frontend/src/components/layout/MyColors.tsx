import { useLayoutEffect } from "react";
import { useAuth } from "../../features/auth/useAuth";
import { applyAppColors, useAppColors } from "../../features/profile/appColors";

/**
 * My own MemoCat colours on the page (see features/profile/appColors.ts), or the ones being tried
 * in « Mes couleurs ». In MemoCat's layout only: leaving it (MemoChat), MemoCat's colours go.
 */
export function MyColors() {
  const { user } = useAuth();
  const { shown } = useAppColors(user?.id);
  useLayoutEffect(() => applyAppColors(shown), [shown]);
  return null;
}
