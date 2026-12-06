import type { ReactNode } from "react";
import { urls } from "../../components/rich/links";

/**
 * 🔗 A link in a MemoChat bubble: never the raw address (a long Amazon link filled the screen), but a
 * little pill, « amazon.es · TBOSEN Juego tapones madera orgánica », that opens it. Its name comes
 * from the address itself (at once, nothing fetched); the card under the bubble (LinkPreview) shows
 * the page's own title and picture when the site gives them. « Copier » keeps the full address.
 */

/** Path pieces that say nothing about the page. */
const BLAND = /^(dp|gp|ref|p|s|product|products|item|items|search|watch|index|amp|share|status|post|posts|en|fr|es|de|it)$/i;

/** The site (without www.) and, if the address has one, the words of its page (« TBOSEN Juego tapones… »). */
export function linkName(href: string): { site: string; page: string | null } {
  try {
    const u = new URL(href);
    const site = u.hostname.replace(/^www\./i, "");
    const words = u.pathname
      .split("/")
      .map((seg) => {
        try {
          return decodeURIComponent(seg);
        } catch {
          return seg;
        }
      })
      .filter((seg) => /[-_+ ]/.test(seg) && /\p{L}{3,}/u.test(seg) && !seg.includes("=") && !BLAND.test(seg))
      .map((seg) => seg.replace(/\.(html?|php|aspx?)$/i, "").replace(/[-_+]+/g, " ").trim())
      .sort((a, b) => b.length - a.length)[0];
    return { site, page: words && words.length >= 4 ? words : null };
  } catch {
    return { site: href, page: null };
  }
}

/** The pill itself: a link icon, the site in bold, the page's words; one line, cut with « … ». */
export function LinkPill({ href }: { href: string }) {
  const { site, page } = linkName(href);
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      onClick={(e) => e.stopPropagation()}
      className="msg-link"
      title={href}
      aria-label={`Lien : ${site}${page ? `, ${page}` : ""}`}
    >
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" className="shrink-0">
        <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span className="msg-link-text">
        <b>{site}</b>
        {page && <span className="opacity-80"> · {page}</span>}
      </span>
    </a>
  );
}

/** A bubble's text with each of its links as a pill (the rest of the text as it is). */
export function linkPills(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const { url, href, index } of urls(text)) {
    if (index > last) out.push(text.slice(last, index));
    out.push(<LinkPill key={`l${index}`} href={href} />);
    last = index + url.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
