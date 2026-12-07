/*
 * (✦) The companion's drawing, kept: each image its bodies describe themselves in a small part of
 * SVG (g, path, ellipse, circle, rect, text), and this brings the SVG already on the page to it,
 * reusing its elements and touching only the attributes that changed. Nothing rebuilt 30 times a
 * second (no new element, no style to compute again, no text to parse into a document).
 */

interface Node {
  tag: string;
  attrs: [string, string][];
  kids: Node[];
  text: string;
}

const TAG = /<(\/?)(\w+)((?:\s+[\w-]+="[^"]*")*)\s*(\/?)>|([^<]+)/g;
const ATTR = /([\w-]+)="([^"]*)"/g;
const SVGNS = "http://www.w3.org/2000/svg";
/** What each element had last time (its attributes), not to write them again. */
const had = new WeakMap<Element, Map<string, string>>();

/** A description's tree. */
function parse(markup: string): Node[] {
  const root: Node = { tag: "", attrs: [], kids: [], text: "" }, stack = [root];
  TAG.lastIndex = 0;
  for (let m = TAG.exec(markup); m; m = TAG.exec(markup)) {
    const [, close, tag, attrText, selfClose, text] = m, top = stack[stack.length - 1];
    if (text !== undefined) {
      top.text += text;
      continue;
    }
    if (close) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const attrs: [string, string][] = [];
    ATTR.lastIndex = 0;
    for (let a = ATTR.exec(attrText); a; a = ATTR.exec(attrText)) attrs.push([a[1], a[2]]);
    const node: Node = { tag, attrs, kids: [], text: "" };
    top.kids.push(node);
    if (!selfClose) stack.push(node);
  }
  return root.kids;
}

function sync(parent: Element, nodes: Node[]) {
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    let el = parent.children[i] as Element | undefined;
    if (!el || el.localName !== n.tag) {
      const fresh = document.createElementNS(SVGNS, n.tag);
      if (el) parent.replaceChild(fresh, el);
      else parent.appendChild(fresh);
      el = fresh;
    }
    let before = had.get(el);
    if (!before) had.set(el, (before = new Map()));
    const now = new Set<string>();
    for (const [k, v] of n.attrs) {
      now.add(k);
      if (before.get(k) !== v) {
        el.setAttribute(k, v);
        before.set(k, v);
      }
    }
    for (const k of before.keys()) if (!now.has(k)) {
      el.removeAttribute(k);
      before.delete(k);
    }
    if (n.tag === "text") {
      if (el.textContent !== n.text) el.textContent = n.text;
    } else if (n.kids.length || el.childElementCount) sync(el, n.kids);
  }
  while (parent.childElementCount > nodes.length) parent.lastElementChild!.remove();
}

/** Brings `group` to the description `markup`. */
export function patch(group: Element, markup: string): void {
  sync(group, markup ? parse(markup) : []);
}
