import { useEffect, useRef } from "react";
import { kaomojiAlone, lookOf, type Look } from "./kaomoji";
import { lifeOf, signsOf } from "./kaomojiAnatomy";
import { exitOf, isExit, playExit } from "./kaomojiExits";
import { kaoHtml } from "./KaomojiDrawer";
import { lessMotion } from "./scene/palette";
import { onScene } from "./scene/sceneBus";

/** What flies off it while it lives, by mood. */
const BITS: Record<string, string[]> = {
  dodo: ["z", "Z", "z", "☾"], calins: ["♡", "♥", "♡"], amour: ["♡", "♥"], bisous: ["♡", "💋"], content: ["✧", "☆"],
  rire: ["✧", "!"], fete: ["✧", "♪", "☆"], chat: ["🐾", "✧"], animaux: ["🐾", "✧"], boude: ["💢"], table: ["💢", "┻"],
  pleure: ["💧"], triste: ["💧"], musique: ["♪", "♬"], magie: ["✧", "★", "☆"], miam: ["♨", "✧"], courage: ["✧", "!"],
  coucou: ["✧", "~"], timide: ["♡", "~"], nous: ["★", "✧"],
};

const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

/**
 * (◕ᴗ◕) Out of the screen: a message that is a kaomoji alone, as it arrives (mine or the other's, live
 * only), or a capsule touched in any bubble, leaves its bubble its own way, the one that goes with
 * how it lives (kaomojiExits.ts: it runs across, a table flies, a kiss flies to the other's bubble…;
 * else drawn big sign by sign), then goes back into its capsule. One at a time; not at all when the
 * phone asks for less motion.
 */
export function KaomojiBurst({ contentOf }: { contentOf: (id: number) => string | null }) {
  const stage = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const content = useRef(contentOf);
  content.current = contentOf;

  useEffect(() => {
    const play = async (capsule: HTMLElement, k: string, given?: Look, preview = false) => {
      const st = stage.current;
      if (!st || busy.current || lessMotion()) return;
      const look = given ?? lookOf(k);
      // One of ours may have its own way out (or none).
      if (look.exit === "none") return;
      const id = look.exit && isExit(look.exit) ? look.exit : exitOf(lifeOf(k, look.body));
      busy.current = true;
      try {
        if (id === "draw") await burst(st, capsule, k, look);
        else {
          await playExit(id, { stage: st, capsule, k, look, target: preview ? null : otherBubble(capsule), thread: preview ? null : scrollerOf(capsule) });
          replay(capsule);
        }
      } finally {
        busy.current = false;
      }
    };
    // « ▶ Sa sortie » in the workshop: the one being made, tried.
    const onTry = (e: Event) => {
      const d = (e as CustomEvent<{ el: HTMLElement; k: string; look: Look }>).detail;
      if (d?.el) void play(d.el, d.k, d.look, true);
    };
    window.addEventListener("kao-try", onTry);
    // A message that is a kaomoji alone, as it arrives.
    const stop = onScene((e) => {
      if (e.type !== "msg") return;
      window.setTimeout(() => {
        const text = content.current(e.id);
        const k = text ? kaomojiAlone(text) : null;
        const capsule = document.querySelector<HTMLElement>(`#msg-${e.id} .msg-kao`);
        if (k && capsule) void play(capsule, k);
      }, 120);
    });
    // A capsule touched.
    const onClick = (e: MouseEvent) => {
      const capsule = (e.target as Element | null)?.closest?.<HTMLElement>(".msg-kao[data-kao]");
      if (capsule?.dataset.kao) void play(capsule, capsule.dataset.kao);
    };
    document.addEventListener("click", onClick);
    return () => {
      stop();
      document.removeEventListener("click", onClick);
      window.removeEventListener("kao-try", onTry);
    };
  }, []);

  return <div ref={stage} className="kao-stage pointer-events-none fixed inset-0 z-[60] grid place-items-center" aria-hidden="true" />;
}

async function burst(st: HTMLDivElement, capsule: HTMLElement, k: string, look: Look): Promise<void> {
  st.style.setProperty("--h", String(look.hue));
  const veil = document.createElement("div");
  veil.className = "kao-veil";
  st.appendChild(veil);
  const n = signsOf(k).length;
  const big = document.createElement("div");
  big.className = "kao-big";
  big.innerHTML = `${kaoHtml(k, look, (inner, i) => `<span class="kao-draw" style="animation-delay:${i * 85}ms">${inner}</span>`)}<span class="kao-trace"></span>`;
  const room = Math.min(st.clientWidth, 520) - 48;
  big.style.fontSize = `${Math.min(64, room / Math.max(4, n * 0.62))}px`;
  capsule.style.visibility = "hidden";
  st.appendChild(big);
  if (big.offsetWidth > room) big.style.fontSize = `${(parseFloat(big.style.fontSize) * room) / big.offsetWidth}px`;
  requestAnimationFrame(() => veil.classList.add("kao-veil--on"));
  await wait(n * 85 + 500);

  // Alive a moment: little bits fly off.
  const bits = BITS[look.mood ?? ""] ?? ["✧"];
  for (let i = 0; i < 16; i++) {
    const b = document.createElement("span");
    b.className = "kao-bit";
    b.textContent = bits[i % bits.length];
    st.appendChild(b);
    const a = (Math.PI * 2 * i) / 16 + Math.random() * 0.4;
    const d = 70 + Math.random() * 90;
    b.animate(
      [{ transform: "translate(-50%,-50%) scale(.4)", opacity: 0 }, { opacity: 1, offset: 0.2 },
        { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d - 40}px)) scale(1.1)`, opacity: 0 }],
      { duration: 1500 + Math.random() * 700, delay: i * 70, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" },
    );
  }
  await wait(1900);

  // Back into its capsule (if it is still on screen; else it just fades).
  const from = big.getBoundingClientRect();
  capsule.style.visibility = "visible";
  const to = capsule.isConnected ? capsule.getBoundingClientRect() : null;
  capsule.style.visibility = "hidden";
  veil.classList.remove("kao-veil--on");
  const move = to && to.width > 0
    ? `translate(${to.left + to.width / 2 - (from.left + from.width / 2)}px, ${to.top + to.height / 2 - (from.top + from.height / 2)}px) scale(${to.width / from.width})`
    : "scale(.6)";
  await big.animate([{ transform: "none", opacity: 1 }, { transform: move, opacity: to ? 0.85 : 0 }], { duration: 650, easing: "cubic-bezier(.55,0,.35,1)", fill: "forwards" }).finished;
  big.remove();
  st.querySelectorAll(".kao-bit").forEach((b) => b.remove());
  veil.remove();
  capsule.style.visibility = "";
  replay(capsule);
}

/** Back in its capsule, it flashes and plays its few turns again (like a GIF touched). */
function replay(capsule: HTMLElement) {
  capsule.removeAttribute("data-live");
  void capsule.offsetWidth;
  capsule.setAttribute("data-live", "");
  capsule.classList.add("kao-flash");
  window.setTimeout(() => capsule.classList.remove("kao-flash"), 700);
}

/** The other's last bubble (mine: hers; hers: mine): a kiss flies to it. */
function otherBubble(capsule: HTMLElement): HTMLElement | null {
  const mine = !!capsule.closest(".msg-out");
  const all = document.querySelectorAll<HTMLElement>(mine ? ".msg-in .msg-bubble" : ".msg-out .msg-bubble");
  return all[all.length - 1] ?? null;
}

/** The thread around it (what a hug squeezes, what anger shakes). */
function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
  }
  return null;
}
