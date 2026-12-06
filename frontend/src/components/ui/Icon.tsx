import type { SVGProps } from "react";

// Small hand-made inline icon set (stroke = currentColor). No external dependency.
export type IconName =
  | "home"
  | "images"
  | "eye-off"
  | "chat"
  | "user"
  | "heart"
  | "sparkles"
  | "camera"
  | "plus"
  | "send"
  | "sliders"
  | "sun"
  | "moon"
  | "logout"
  | "x"
  | "arrowUp"
  | "arrowDown"
  | "chevronLeft"
  | "clock"
  | "calendar"
  | "gift"
  | "music"
  | "trash"
  | "gamepad"
  | "trophy"
  | "bell"
  | "search"
  | "menu"
  | "chevronDown"
  | "smile"
  | "refresh"
  | "paperclip"
  | "file"
  | "download"
  | "mic"
  | "play"
  | "pause"
  | FamilyName;

/** The family drawn to replace the emojis of the screens (below). */
type FamilyName =
  | "reply"
  | "edit"
  | "copy"
  | "select"
  | "check"
  | "thought"
  | "hearts"
  | "paw"
  | "lock"
  | "phone"
  | "laptop"
  | "place"
  | "note"
  | "folder"
  | "video"
  | "film"
  | "gear"
  | "bellOff"
  | "vibrate"
  | "palette"
  | "news"
  | "shield"
  | "warn"
  | "reset"
  | "pin"
  | "tag"
  | "book"
  | "bookOpen"
  | "letter"
  | "cards"
  | "key"
  | "eraser"
  | "undo"
  | "redo"
  | "minus"
  | "bulb"
  | "target";

// The family drawn to replace the emojis of the screens (actions, menus, states). Their body is
// marked « ic-b »: with `glass`, it takes a veil of the colour, like the glass of the bubbles.
const FAMILY: Record<FamilyName, JSX.Element> = {
  reply: <path d="M9 6.5 4 11.5l5 5M4 11.5h10a6 6 0 0 1 6 6V19" />,
  edit: (
    <>
      <path className="ic-b" d="M15.5 4.5l4 4L9 19l-5 1 1-5z" />
      <path d="M13.3 6.7l4 4" />
    </>
  ),
  copy: (
    <>
      <rect className="ic-b" x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5" />
      <path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  // A text cursor between two handles: « Sélectionner » (a message's text, freely).
  select: (
    <>
      <rect className="ic-b" x="3.5" y="9" width="17" height="6" rx="2" />
      <path d="M9 4.5h2.2M12.8 4.5H15M9 19.5h2.2M12.8 19.5H15M12 4.5v15" />
    </>
  ),
  thought: (
    <>
      <path className="ic-b" d="M7 15.5a4 4 0 0 1-.6-7.9 5 5 0 0 1 9.3-1.5A4.2 4.2 0 1 1 17.5 15.5z" />
      <circle className="ic-b" cx="7.5" cy="19" r="1.4" />
      <circle className="ic-b" cx="4.5" cy="21.5" r=".7" />
    </>
  ),
  hearts: (
    <>
      <path className="ic-b" d="M15 21 8.9 15.1a3.8 3.8 0 0 1 5.4-5.4l.7.7.7-.7a3.8 3.8 0 0 1 5.4 5.4z" />
      <path d="M10 6.7l-.5-.5a3.3 3.3 0 0 0-4.7 4.7l2.7 2.7" />
    </>
  ),
  paw: (
    <>
      <path className="ic-b" d="M12 12.5c2.6 0 5 2.3 5 4.6 0 1.8-1.4 2.9-3 2.9-.8 0-1.4-.4-2-.4s-1.2.4-2 .4c-1.6 0-3-1.1-3-2.9 0-2.3 2.4-4.6 5-4.6z" />
      <ellipse className="ic-b" cx="5.6" cy="11" rx="1.8" ry="2.3" />
      <ellipse className="ic-b" cx="9.3" cy="6.6" rx="1.8" ry="2.4" />
      <ellipse className="ic-b" cx="14.7" cy="6.6" rx="1.8" ry="2.4" />
      <ellipse className="ic-b" cx="18.4" cy="11" rx="1.8" ry="2.3" />
    </>
  ),
  lock: (
    <>
      <rect className="ic-b" x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5V17" />
    </>
  ),
  phone: (
    <>
      <rect className="ic-b" x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <path d="M10.5 18.5h3" />
    </>
  ),
  laptop: (
    <>
      <rect className="ic-b" x="4" y="5" width="16" height="11" rx="1.8" />
      <path d="M2.5 19.5h19" />
    </>
  ),
  place: (
    <>
      <path className="ic-b" d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.3" />
    </>
  ),
  note: (
    <>
      <path className="ic-b" d="M5 4.5A1.5 1.5 0 0 1 6.5 3H15l4 4v12.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5z" />
      <path d="M8.5 11h7M8.5 14.5h7M8.5 18h4" />
    </>
  ),
  folder: <path className="ic-b" d="M3 6.5a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  video: (
    <>
      <rect className="ic-b" x="3" y="6.5" width="12.5" height="11" rx="2.5" />
      <path className="ic-b" d="M15.5 10.5l5-3v9l-5-3z" />
    </>
  ),
  film: (
    <>
      <rect className="ic-b" x="3" y="4.5" width="18" height="15" rx="2.5" />
      <path d="M7.5 4.5v15M16.5 4.5v15M3 9.5h4.5M3 14.5h4.5M16.5 9.5H21M16.5 14.5H21" />
    </>
  ),
  gear: (
    <>
      <path className="ic-b" d="M10.3 3h3.4l.6 2.4 1.9.8 2.1-1.3 2.4 2.4-1.3 2.1.8 1.9 2.4.6v3.4l-2.4.6-.8 1.9 1.3 2.1-2.4 2.4-2.1-1.3-1.9.8-.6 2.4h-3.4l-.6-2.4-1.9-.8-2.1 1.3-2.4-2.4 1.3-2.1-.8-1.9-2.4-.6v-3.4l2.4-.6.8-1.9-1.3-2.1 2.4-2.4 2.1 1.3 1.9-.8z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  bellOff: (
    <>
      <path className="ic-b" d="M6 16.5V11a6 6 0 0 1 9.5-4.9M18 11v5.5l1.5 2H8" />
      <path d="M10 21a2.2 2.2 0 0 0 4 0M3.5 3.5l17 17" />
    </>
  ),
  vibrate: (
    <>
      <rect className="ic-b" x="7.5" y="3.5" width="9" height="17" rx="2" />
      <path d="M4 8.5v7M20 8.5v7M1.5 10.5v3M22.5 10.5v3" />
    </>
  ),
  palette: (
    <>
      <path className="ic-b" d="M12 3a9 9 0 0 0 0 18c1.2 0 1.8-.9 1.8-1.8 0-.5-.2-.9-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8h2.1A4.3 4.3 0 0 0 21 10.5C21 6.4 17 3 12 3z" />
      <circle cx="7.5" cy="11" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="10.5" cy="7.2" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="7.5" r="1.1" fill="currentColor" stroke="none" />
    </>
  ),
  news: (
    <>
      <rect className="ic-b" x="3" y="4.5" width="14.5" height="15" rx="2" />
      <path d="M17.5 8.5h3V18a1.5 1.5 0 0 1-3 0M6.5 8.5h7.5M6.5 12h7.5M6.5 15.5h5" />
    </>
  ),
  shield: (
    <>
      <path className="ic-b" d="M12 3l8 3v6c0 5-3.5 8-8 9.5C7.5 20 4 17 4 12V6z" />
      <path d="M8.5 12l2.5 2.5 4.5-5" />
    </>
  ),
  warn: (
    <>
      <path className="ic-b" d="M10.3 4.5a2 2 0 0 1 3.4 0l7.6 13a2 2 0 0 1-1.7 3H4.4a2 2 0 0 1-1.7-3z" />
      <path d="M12 9.5V14M12 17.2v.1" />
    </>
  ),
  reset: <path d="M4 11a8 8 0 1 1 2.3 5.7M4 4v7h7" />,
  pin: (
    <>
      <path className="ic-b" d="M9 3.5h6l-1 5 3 3v2H7v-2l3-3z" />
      <path d="M12 13.5V21" />
    </>
  ),
  tag: (
    <>
      <path className="ic-b" d="M3.5 12.6V5a1.5 1.5 0 0 1 1.5-1.5h7.6l8 8a1.5 1.5 0 0 1 0 2.1l-7.5 7.5a1.5 1.5 0 0 1-2.1 0z" />
      <circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  book: (
    <>
      <path className="ic-b" d="M5 3.5h11.5a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5z" />
      <path d="M8.5 3.5v17M11.5 8h4M11.5 11h4" />
    </>
  ),
  bookOpen: (
    <>
      <path className="ic-b" d="M2.5 5.5c3-1 6.5-1 9.5 1.5v13c-3-2.5-6.5-2.5-9.5-1.5zM21.5 5.5c-3-1-6.5-1-9.5 1.5v13c3-2.5 6.5-2.5 9.5-1.5z" />
    </>
  ),
  letter: (
    <>
      <rect className="ic-b" x="3" y="5.5" width="18" height="13" rx="2.5" />
      <path d="M3.5 7l8.5 6 8.5-6" />
    </>
  ),
  cards: (
    <>
      <rect className="ic-b" x="7.5" y="3.5" width="13" height="13" rx="2.5" />
      <path d="M16.5 20.5h-10a3 3 0 0 1-3-3v-10" />
    </>
  ),
  key: (
    <>
      <circle className="ic-b" cx="8" cy="15.5" r="4.5" />
      <path d="M11.3 12.2 20 3.5M16.5 7l2.5 2.5M14.2 9.3l2 2" />
    </>
  ),
  eraser: (
    <>
      <path className="ic-b" d="M8.5 20.5 3.6 15.6a2 2 0 0 1 0-2.8l9.2-9.2a2 2 0 0 1 2.8 0l4.9 4.9a2 2 0 0 1 0 2.8l-9.4 9.2z" />
      <path d="M8.5 20.5h12M9 9.5l5.5 5.5" />
    </>
  ),
  undo: <path d="M8 5 3.5 9.5 8 14M3.5 9.5H14a6 6 0 0 1 0 12h-3" />,
  redo: <path d="M16 5l4.5 4.5L16 14M20.5 9.5H10a6 6 0 0 0 0 12h3" />,
  minus: <path d="M5 12h14" />,
  bulb: (
    <>
      <path className="ic-b" d="M9 17.5v-1.7a6.5 6.5 0 1 1 6 0v1.7z" />
      <path d="M9.5 20.5h5M12 11v3" />
    </>
  ),
  target: (
    <>
      <circle className="ic-b" cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
    </>
  ),
};

const PATHS: Record<IconName, JSX.Element> = {
  ...FAMILY,
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </>
  ),
  play: <path d="M7 4.5v15l12-7.5z" fill="currentColor" />,
  pause: <path d="M8 5v14M16 5v14" strokeWidth={3.5} />,
  paperclip: <path d="m21 11.5-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9" />,
  file: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v11M7 10l5 5 5-5" />
      <path d="M5 20h14" />
    </>
  ),
  home: (
    <>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
    </>
  ),
  images: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="8.5" cy="8.5" r="1.6" />
      <path d="m21 15-5-5L5 21" />
    </>
  ),
  "eye-off": (
    <>
      <path d="m3 3 18 18" />
      <path d="M10.6 5.1A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7c1.6 0 3-.4 4.3-1" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </>
  ),
  chat: <path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-4 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  heart: <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 1 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z" />,
  sparkles: (
    <>
      <path d="M12 3l1.8 4.6L18.5 9l-4.7 1.8L12 15l-1.8-4.2L5.5 9l4.7-1.4L12 3z" />
      <path d="M19 14l.8 2 2 .8-2 .8L19 20l-.8-2-2-.8 2-.8.8-2z" />
    </>
  ),
  camera: (
    <>
      <path d="M3 8a2 2 0 0 1 2-2h2l1.2-1.6A1 1 0 0 1 11 4h2a1 1 0 0 1 .8.4L15 6h4a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </>
  ),
  send: (
    <>
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22l-4-9-9-4 20-7z" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3" />
      <path d="M1 14h6M9 8h6M17 16h6" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  moon: <path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z" />,
  logout: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5" />
      <path d="M21 12H9" />
    </>
  ),
  x: <path d="M6 6l12 12M18 6 6 18" />,
  arrowUp: <path d="M12 19V5M5 12l7-7 7 7" />,
  arrowDown: <path d="M12 5v14M19 12l-7 7-7-7" />,
  chevronLeft: <path d="m15 18-6-6 6-6" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2.5" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  gift: (
    <>
      <path d="M20 12v9H4v-9M2 8h20v4H2zM12 8v13" />
      <path d="M12 8S9.5 8 8.5 6.8 9 4 10 4s2 4 2 4 1-4 2-4 1.7.6 1.5 2.8S12 8 12 8z" />
    </>
  ),
  music: (
    <>
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </>
  ),
  trash: (
    <>
      <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M6 6l1 14a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-14" />
    </>
  ),
  gamepad: (
    <>
      <path d="M6 8h12a4 4 0 0 1 4 4v4a3 3 0 0 1-5.2 2l-1.3-1.3a2 2 0 0 0-1.4-.6H9.9a2 2 0 0 0-1.4.6L7.2 18A3 3 0 0 1 2 16v-4a4 4 0 0 1 4-4z" />
      <path d="M8 11v3M6.5 12.5h3M15 12h.01M17.5 14h.01" />
    </>
  ),
  trophy: (
    <>
      <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
      <path d="M8 6H5a2 2 0 0 0 0 4h1M16 6h3a2 2 0 0 1 0 4h-1M10 14h4M9 20h6M12 14v6" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 1 0-2.3 5.7" />
      <path d="M20 4v7h-7" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  bell: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </>
  ),
  menu: <path d="M3 6h18M3 12h18M3 18h18" />,
  chevronDown: <path d="m6 9 6 6 6-6" />,
  smile: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 14.5s1.3 1.8 3.5 1.8 3.5-1.8 3.5-1.8" />
      <path d="M9 9.5h.01M15 9.5h.01" />
    </>
  ),
};

/** `glass`: the body of the family's icons takes a veil of their colour (global.css, .ic-glass). */
export function Icon({
  name,
  size = 22,
  strokeWidth = 2,
  glass = false,
  className,
  ...rest
}: { name: IconName; size?: number; strokeWidth?: number; glass?: boolean } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={glass ? `ic-glass ${className ?? ""}` : className}
      aria-hidden="true"
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}
