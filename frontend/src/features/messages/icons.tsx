import type { SVGProps } from "react";

/** The few line icons Messages needs beyond the shared set (same stroke style). */
const PATHS = {
  reply: "M10 8 4 13l6 5M4 13h11a5 5 0 0 1 5 5",
  edit: "M4 20h4L19 9l-4-4L4 16z",
  video: "M3 7h12v10H3zM15 11l6-4v10l-6-4",
  check: "M5 12.5 10 17.5 19 7",
  dots: "M12 5h.01M12 12h.01M12 19h.01",
  phone: "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z",
  hangup: "M4.5 13.5c-1-.9-1.1-2.4-.2-3.4C6.4 7.8 9.1 6.6 12 6.6s5.6 1.2 7.7 3.5c.9 1 .8 2.5-.2 3.4l-1.4 1.2c-.8.7-2 .7-2.8 0l-.7-.7a1.6 1.6 0 0 1-.4-1.7l.3-.9a9 9 0 0 0-5 0l.3.9c.2.6 0 1.3-.4 1.7l-.7.7c-.8.7-2 .7-2.8 0z",
  micOff: "M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3M4 4l16 16",
  flip: "M4 8h3l2-3h6l2 3h3v11H4zM9.5 13a2.5 2.5 0 0 1 4.3-1.7M14.5 13a2.5 2.5 0 0 1-4.3 1.7",
  lock: "M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3",
  speaker: "M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12",
  // Options' sections (the same drawings as their mock-up).
  scene: "M12 3v2M12 19v2M4.2 7.5l1.7 1M18.1 15.5l1.7 1M4.2 16.5l1.7-1M18.1 8.5l1.7-1M7.5 12a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0",
  bubbles: "M4 6.5a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H9l-4 3v-3.4A3 3 0 0 1 4 10.5zM19.5 10.5a2.5 2.5 0 0 1 1 2v3a2.5 2.5 0 0 1-1 2v2.5l-3-2h-4M21 3.5l-1 1M22 6.5h-1.4",
  dove: "M3.5 13.5c3 0 5-1.5 6.5-4 1-1.8 2.6-3 4.5-3 1.5 0 2.5.8 3 1.8l2.5.7-2.2 1.2c-.3 4.8-3.8 8.3-8.8 8.3H5.5l2-2.5c-2 0-3.3-1-4-2.5zM10 10c1.2 2.2 3.5 3.5 6 3.5M17 8.2h.01",
} as const;

export function MsgIcon({ name, size = 20, ...rest }: { name: keyof typeof PATHS; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d={PATHS[name]} />
    </svg>
  );
}
