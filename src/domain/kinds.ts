/** Rules for kinds: the kind of a new node, conversion to fit the place, and renumbering. */
import { THEMATIC } from "./markdown/line";
import { MAX_LEVEL, MapNode, NodeKind, ReadonlyNode, isBlock, isContainer, isListItem, levelOf } from "./tree";

/** Borrows the bullet marker or the number delimiter from the neighboring sibling. */
export function borrowMarker(node: MapNode, kind: "bullet" | "ordered"): string {
  const sibs = node.parent?.children ?? [];
  const i = sibs.indexOf(node);
  for (const s of [sibs[i - 1], sibs[i + 1], node.parent]) {
    if (s && s !== node && s.parent && s.kind === kind && s.marker) return s.marker;
  }
  return kind === "bullet" ? "-" : ".";
}

/**
 * Changes the kind of a node, and adjusts the values that go with the kind (marker, skipped levels and so on).
 * A node whose text would be read as a rule when written as a bullet (like "- ---") becomes a rule
 * (written as a bullet, it would be something else when re-parsed, and its children would show up under another parent).
 */
export function setKind(node: MapNode, kind: NodeKind): void {
  if (node.kind === kind) return;
  if (kind === "bullet") {
    const marker = borrowMarker(node, kind);
    if (THEMATIC.test(`${marker} ${node.text}`)) kind = "rule";
  }
  if (kind === "bullet" || kind === "ordered") node.marker = borrowMarker(node, kind);
  else {
    node.marker = "";
    node.checked = null;
  }
  node.kind = kind;
  if (kind === "heading") {
    const sibs = node.parent?.children ?? [];
    const i = sibs.indexOf(node);
    const neighbour = [sibs[i - 1], sibs[i + 1]].find((s) => s && s.kind === "heading");
    node.skip = neighbour ? neighbour.skip : 0;
  } else {
    node.skip = 0;
  }
}

/**
 * The kind of a new node when there is nothing to match: text under the root and headings, bullet under list items.
 * (An indented text line under a list item is read as a continuation of the parent in Markdown, so it is not the default for a child.)
 */
function defaultKind(parent: MapNode | null): NodeKind {
  return !parent || isContainer(parent) ? "text" : "bullet";
}

/** The kind of a node to add: a sibling matches the node it is added after, a child matches the last child. */
export function kindForSibling(node: MapNode): NodeKind {
  return isBlock(node) ? defaultKind(node.parent) : node.kind;
}

export function kindForChild(parent: MapNode): NodeKind {
  const last = parent.children[parent.children.length - 1];
  if (!last || isBlock(last)) return defaultKind(parent);
  if (last.kind === "heading") {
    return levelOf(parent) + 1 + last.skip > MAX_LEVEL ? "bullet" : "heading";
  }
  return last.kind;
}

/**
 * Brings the tree into a shape that can be written as Markdown. Always run after an operation that changes the tree.
 * A moved or pasted node keeps its kind wherever that can be written (it does not follow its neighbors). It changes only in these cases:
 * - A heading can only be a child of the root or of a heading, and cannot be at level 7 or deeper. A heading that cannot stay one becomes a bullet
 * - Children of a heading are ordered "non-headings first, headings after". Where this breaks, the kind of moved (the node just moved) is changed to fix it.
 *   A rule cannot become a heading, so it is not fixed here (written out and re-parsed, it goes into the heading just before it)
 * - A text node cannot have children. When it gets one, it becomes a bullet
 * - A text node moved (moved) to become a child of a list item or of a text node becomes a list item
 * Returns false when a shape that cannot be fixed remains (a block after a heading, a block with children).
 */
export function normalizeKinds(root: MapNode, moved: MapNode | null = null): boolean {
  let ok = true;
  if (moved && moved.kind === "text" && moved.parent && !isContainer(moved.parent)) {
    // The moved text node became a child of a list item or of a text node. Left as text there, Markdown would read it as a continuation of the parent, so make it a list item.
    // When it lands among existing text lines (continuation lines of a list item), leave it as it is
    const sibs = moved.parent.children;
    const i = sibs.indexOf(moved);
    const near = [sibs[i - 1], sibs[i + 1]].filter((s): s is MapNode => !!s);
    if (!near.some((s) => s.kind === "text")) setKind(moved, near.find(isListItem)?.kind ?? "bullet");
  }
  const visit = (parent: MapNode, level: number) => {
    const kids = parent.children;
    if (kids.length) {
      if (isBlock(parent)) ok = false;
      else if (parent.kind === "text" && parent.parent) {
        setKind(parent, "bullet");
        // A node whose text cannot be a bullet (it would be read as a rule) cannot have children
        if (isBlock(parent)) ok = false;
      }
    }
    const container = isContainer(parent);
    for (const k of kids) {
      if (k.kind !== "heading") continue;
      if (!container || level + 1 + k.skip > MAX_LEVEL) {
        // Keep it a heading if it fits within 6 levels once the skipped levels are closed up
        if (container && level + 1 <= MAX_LEVEL) k.skip = MAX_LEVEL - level - 1;
        else setKind(k, "bullet");
      }
    }
    if (container) {
      // Fix any non-heading that comes after a heading
      for (let guard = 0; guard < kids.length + 1; guard++) {
        const firstHeading = kids.findIndex((k) => k.kind === "heading");
        if (firstHeading < 0) break;
        let lastContent = -1;
        for (let i = kids.length - 1; i > firstHeading; i--) {
          if (kids[i].kind !== "heading" && kids[i].kind !== "rule") {
            lastContent = i;
            break;
          }
        }
        const movedIndex = moved ? kids.indexOf(moved) : -1;
        // The last non-heading, counting rules
        let lastAny = kids.length - 1;
        while (lastAny > firstHeading && kids[lastAny].kind === "heading") lastAny--;
        if (moved && movedIndex >= 0 && moved.kind === "heading" && movedIndex < lastAny) {
          // The moved heading landed before a non-heading. Match the kind of its neighbor
          // (the same when only rules follow: left as a heading, the rules after it would go inside this heading)
          const neighbour = [kids[movedIndex - 1], kids[movedIndex + 1]].find(
            (s) => s && s.kind !== "heading" && !isBlock(s),
          );
          const kind = neighbour ? neighbour.kind : "bullet";
          setKind(moved, kind === "text" && moved.children.length ? "bullet" : kind);
          continue;
        }
        if (lastContent < 0) break;
        // Turn the non-headings after a heading into headings
        const k = kids[lastContent];
        if (isBlock(k) || level + 1 > MAX_LEVEL) {
          ok = false;
          break;
        }
        // The level follows the heading just before (skipping rules in between)
        let before = lastContent - 1;
        while (before > firstHeading && kids[before].kind === "rule") before--;
        const prev = kids[before];
        k.kind = "heading";
        k.marker = "";
        k.checked = null;
        k.skip = prev && prev.kind === "heading" ? prev.skip : 0;
        if (level + 1 + k.skip > MAX_LEVEL) k.skip = 0;
      }
      // Heading levels of siblings must "not get deeper toward the end".
      // Otherwise a later sibling would become a child of an earlier one when re-parsed.
      let prevSkip = Infinity;
      for (const k of kids) {
        if (k.kind !== "heading") continue;
        k.skip = Math.min(k.skip, prevSkip);
        prevSkip = k.skip;
      }
    }
    for (const k of kids) visit(k, k.kind === "heading" && container ? level + 1 + k.skip : level);
  };
  visit(root, 0);
  return ok;
}

/**
 * Renumbers the run of numbered items that contains the position index (and the one before it).
 * The first number is the smallest number in the run. skip (the node just added or moved) is not counted.
 * lead is the number of the node that was first in the run, when that node has been removed from index.
 */
export function renumberAround(
  parent: MapNode,
  index: number,
  skip: MapNode | null = null,
  lead?: number,
): void {
  const kids = parent.children;
  for (const at of [index - 1, index]) {
    if (at < 0 || at >= kids.length || kids[at].kind !== "ordered") continue;
    let start = at;
    while (start > 0 && kids[start - 1].kind === "ordered") start--;
    let end = at;
    while (end + 1 < kids.length && kids[end + 1].kind === "ordered") end++;
    const run = kids.slice(start, end + 1);
    const others = run.filter((k) => k !== skip);
    let n = others.length ? Math.min(...others.map((k) => k.number)) : 1;
    if (lead !== undefined && start === index) n = lead;
    const like = others.find((k) => k.marker);
    for (const k of run) {
      k.number = n++;
      if (!k.marker || k === skip) k.marker = like ? like.marker : k.marker || ".";
    }
  }
}

/** The number of nodes whose kind changed across a command (per kind of change). */
export interface KindChange {
  from: NodeKind;
  to: NodeKind;
  count: number;
}

/**
 * Compares two trees by id and counts the nodes whose kind changed, per kind of change (most frequent first).
 * Used to tell the user on screen that a kind changed automatically to fit the place. except is the nodes the user rewrote (not counted).
 * pasted is the kind each pasted node had when it was copied, by the id of the pasted copy (these nodes are not in the tree before).
 */
export function kindChanges(
  before: ReadonlyNode,
  after: ReadonlyNode,
  except: number | null = null,
  pasted: ReadonlyMap<number, NodeKind> | null = null,
): KindChange[] {
  const was = new Map<number, NodeKind>(pasted ?? []);
  const collect = (n: ReadonlyNode): void => {
    if (n.parent) was.set(n.id, n.kind);
    n.children.forEach(collect);
  };
  collect(before);
  const counts = new Map<string, KindChange>();
  const compare = (n: ReadonlyNode): void => {
    const from = n.parent && n.id !== except ? was.get(n.id) : undefined;
    if (from !== undefined && from !== n.kind) {
      const key = `${from}>${n.kind}`;
      const hit = counts.get(key);
      if (hit) hit.count++;
      else counts.set(key, { from, to: n.kind, count: 1 });
    }
    n.children.forEach(compare);
  };
  compare(after);
  return [...counts.values()].sort((a, b) => b.count - a.count);
}
