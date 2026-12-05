import { useEffect, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { StyleBackdrop } from "../../components/layout/SharedLook";
import { fromDto, NO_STYLE, styleVars, toDto, type CoupleStyle, type StyleDto } from "../couple/coupleStyle";

/**
 * 🎨 A profile's own look, or « Notre profil »'s, chosen with the tools of Style de MemoCat (LookTools):
 * its colours, its background with its patterns, its material, on its page only (tokens.css and
 * style.css: .mc-look). Kept in its theme (`style`, the same shape as Style de MemoCat's).
 */

/** The look kept in a theme (null: none). */
export function lookOf(dto: Partial<StyleDto> | null | undefined): CoupleStyle {
  return dto ? fromDto({ ...EMPTY_DTO, ...dto }) : NO_STYLE;
}

/** As a theme keeps it (null: none at all). */
export function lookToTheme(look: CoupleStyle): Partial<StyleDto> | null {
  return isEmptyLook(look) ? null : toDto(look);
}

export function isEmptyLook(look: CoupleStyle): boolean {
  return !look.colors && !look.background && !look.material;
}

const EMPTY_DTO: StyleDto = {
  colors: null, accentHue: null, accentSat: null, tintHue: null, tintSat: null, glintHue: null, glintSat: null,
  kind: null, assetId: null, hue1: null, sat1: null, hue2: null, sat2: null, pattern: null, material: null,
};

/**
 * Its page in this look. `backdrop` "page": its background behind the whole screen (the profile
 * shown); "inline": inside this box (an editor's preview). Without a background of its own, the
 * page's (PageBackdrop) stays as it was.
 */
export function LookScope({ look, backdrop, className = "", style, children }: {
  look: CoupleStyle;
  backdrop: "page" | "inline";
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const colors = look.colors;
  return (
    <div
      className={"mc-look " + className}
      data-style-colors={colors ? colors.count : undefined}
      data-material={look.material ?? undefined}
      style={{ ...(colors ? (styleVars(colors) as CSSProperties) : undefined), ...style }}
    >
      {look.background && (backdrop === "page" ? <PageLookBackdrop look={look} /> : <StyleBackdrop background={look.background} inline />)}
      {children}
    </div>
  );
}

/** Behind the whole screen, over the app's shared one, for as long as the page is shown. */
function PageLookBackdrop({ look }: { look: CoupleStyle }) {
  // Tells the glass cards a background shows (see glass.css).
  useEffect(() => {
    document.documentElement.dataset.profileBg = "";
    return () => {
      delete document.documentElement.dataset.profileBg;
    };
  }, []);
  return createPortal(<StyleBackdrop background={look.background} />, document.body);
}
