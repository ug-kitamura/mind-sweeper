/** Writes the tree back to Markdown. Unchanged nodes use their original lines as they are. */
import { IndentUnit, MapDoc, MapNode, isBlock, isContainer, isListItem } from "../tree";
import { EMPTY_TEXT, colsOf, frontMatterEnd, isFenceOpen, parseItem, stripCols } from "./line";

/** Whether this is a list whose sibling items are separated by blank lines. */
function isLoose(parent: MapNode): boolean {
  const kids = parent.children;
  for (let i = 0; i + 1 < kids.length; i++) {
    const a = kids[i];
    const b = kids[i + 1];
    const wasItem = (n: MapNode) => n.raw !== null && (n.raw.kind === "bullet" || n.raw.kind === "ordered");
    if (wasItem(a) && wasItem(b) && a.raw!.kind === b.raw!.kind && isListItem(a) && isListItem(b) && a.raw!.nextKey === b.raw!.key && a.raw!.blanks.length) {
      return true;
    }
  }
  return false;
}

/**
 * Writes the tree out as Markdown.
 * A node whose text, kind and position are all unchanged is output as its original lines,
 * so the formatting of unedited parts does not change.
 * detached is for writing out part of the tree lined up under a temporary root (copy). Nodes right under the root do not care about their original parent.
 */
const STEP: Record<IndentUnit, string> = { tab: "\t", space4: "    ", space2: "  " };

export function serializeMarkdown(doc: MapDoc, detached = false): string {
  return write(doc, detached).join(doc.eol);
}

/**
 * The line each node is written on: its id and the number of its first line (0-based, front matter included), in document order.
 * The numbers are those of the file as `serializeMarkdown` writes it.
 */
export function nodeLines(doc: MapDoc): [id: number, line: number][] {
  const starts: [number, number][] = [];
  write(doc, false, starts);
  return starts;
}

function write(doc: MapDoc, detached: boolean, starts?: [number, number][]): string[] {
  const out: string[] = [...doc.frontMatter];
  /** Writes a node's lines after the blank lines that separate it from the one before, and notes where they start. */
  const put = (k: MapNode, blanks: string[], lines: string[]) => {
    out.push(...blanks);
    starts?.push([k.id, out.length]);
    out.push(...lines);
  };
  /** The indent of newly written nested lines: what the note uses, or the setting's value when it has none. */
  const unit = doc.indent ?? doc.defaultIndent;
  let prev: MapNode = doc.root;
  /** Whether the indent of the node written just before was kept as in its original line. */
  let prevKept = true;

  /** Whether a blank line is needed between a and b when b is written after a in document order. */
  const needBlank = (a: MapNode, b: MapNode): boolean => {
    if (!a.parent) return doc.frontMatter.length > 0;
    if (b.parent === a) {
      if (isBlock(b)) return true;
      if (a.kind !== "heading") return false;
      // In a note that writes content right below a heading with no blank line, follow that
      const raw = a.raw;
      if (raw && raw.kind === "heading" && !raw.blanks.length) {
        const first = a.children.find((c) => c.raw !== null && c.raw.key === raw.nextKey);
        if (first && first.raw!.parentKey === raw.key && first.raw!.kind !== "heading") return false;
      }
      return true;
    }
    if (b.kind === "heading") return true;
    let s = a;
    while (s.parent && s.parent !== b.parent) s = s.parent;
    if (isBlock(a) || isBlock(b)) return true;
    if (b.kind === "text") return !(a.kind === "text" && s === a);
    if (s.kind !== b.kind) return true;
    return b.parent ? isLoose(b.parent) : false;
  };

  /**
   * The code that is written on the line of the item k, right after its marker (`` - ```js ``): the first child of an item with no text.
   * Below a line with only a marker, Markdown would not read it as part of the item. Code that the note has on a line of its own there stays on it,
   * and a checkbox keeps its line, unless the two were on one line already.
   */
  const codeOnLine = (k: MapNode): MapNode | null => {
    const first = k.children[0];
    if (!isListItem(k) || k.text !== "" || first?.kind !== "code" || !isFenceOpen(first.text.split("\n")[0])) return null;
    if (k.raw?.shared && first.raw?.shared) return first;
    if (k.checked !== null) return k.raw?.shared ? first : null;
    const asRead = k.raw !== null && first.raw !== null && k.raw.nextKey === first.raw.key && inPlace(k) && inPlace(first);
    return asRead ? null : first;
  };

  /** Whether both kind and parent are as they were when read. */
  const inPlace = (n: MapNode): boolean => {
    if (!n.raw || n.kind !== n.raw.kind) return false;
    const p = n.parent;
    if (!p || (detached && !p.parent)) return true;
    return p.raw !== null && n.raw.parentKey === p.raw.key && p.kind === p.raw.kind;
  };

  const separator = (b: MapNode): string[] => {
    const a = prev;
    if (a.raw && b.raw && a.raw.nextKey === b.raw.key && inPlace(a) && inPlace(b)) return a.raw.blanks;
    return needBlank(a, b) ? [""] : [];
  };

  const ownLines = (k: MapNode, indent: string): string[] => {
    const raw = k.raw;
    // When a checkbox is added or removed, the line is rebuilt. When only the state changed, just one character of the original line is rewritten
    const same =
      raw !== null && raw.kind === k.kind && raw.text === k.text && (raw.checked === null) === (k.checked === null);
    if (same) {
      const markerSame = !isListItem(k) || (raw.marker === k.marker && (k.kind !== "ordered" || raw.number === k.number));
      if (raw.indent === indent && markerSame && raw.checked === k.checked) return raw.lines;
      if (isBlock(k)) {
        const n = colsOf(raw.indent);
        return raw.lines.map((l) => (l.trim() === "" ? l : indent + stripCols(l, n)));
      }
      let rest = raw.lines[0].slice(raw.indent.length);
      if (k.kind === "ordered") rest = rest.replace(/^\d+[.)]/, String(k.number) + k.marker);
      else if (k.kind === "bullet") rest = k.marker + rest.slice(1);
      if (raw.checked !== k.checked) {
        rest = rest.replace(/^((?:[-*+]|\d+[.)])[ \t]+\[)[ xX]\]/, "$1" + (k.checked ? "x" : " ") + "]");
      }
      return [indent + rest];
    }
    if (isBlock(k)) return k.text.split("\n").map((l) => (l === "" ? "" : indent + l));
    const box = k.checked === null ? "" : k.checked ? " [x]" : " [ ]";
    if (k.kind === "bullet") return [indent + k.marker + box + (k.text ? " " + k.text : "")];
    if (k.kind === "ordered") return [indent + String(k.number) + k.marker + box + (k.text ? " " + k.text : "")];
    // A text node with no text cannot stay as a line (a whitespace-only line is read as a blank line), so use the placeholder text
    return [indent + (k.text || EMPTY_TEXT)];
  };

  /** codeIndent: set when the first child is written on the line of its parent; the indent of its other lines. */
  const emitKids = (parent: MapNode, level: number, ctx: { cols: number; indent: string; codeIndent?: string }) => {
    const kids = parent.children;
    const praw = parent.raw;
    const container = isContainer(parent);
    const valid = (k: MapNode): boolean =>
      praw !== null && k.raw !== null && k.raw.parentKey === praw.key && k.raw.parentCols === ctx.cols;

    // The reference indent of the siblings. Moving a sibling that is not aligned would change parents when re-parsed,
    // so an indent that differs from the reference is kept only when "the link to the previous line is as in the original"
    let base = ctx.indent;
    if (!container) {
      const lead = kids.find((k) => valid(k) && !k.raw!.shared && colsOf(k.raw!.indent) >= ctx.cols);
      if (lead) base = lead.raw!.indent;
    }

    for (const k of kids) {
      if (k.kind === "heading") {
        const lv = level + 1 + k.skip;
        const raw = k.raw;
        const line =
          raw && raw.kind === "heading" && raw.text === k.text && raw.level === lv
            ? raw.lines[0]
            : "#".repeat(lv) + (k.text ? " " + k.text : "");
        put(k, separator(k), [line]);
        prev = k;
        prevKept = true;
        emitKids(k, lv, { cols: 0, indent: "" });
        continue;
      }
      if (ctx.codeIndent !== undefined && k === kids[0]) {
        const [first, ...rest] = ownLines(k, ctx.codeIndent);
        out[out.length - 1] += first.slice(ctx.codeIndent.length);
        starts?.push([k.id, out.length - 1]);
        out.push(...rest);
        prev = k;
        prevKept = k.raw !== null && k.raw.indent === ctx.codeIndent;
        continue;
      }
      let indent = base;
      if (valid(k) && k.raw!.indent !== base) {
        const a = prev;
        // When the previous line's indent was fixed, keeping the original indent on this line alone would change parents, so align it to the reference
        if (a.raw !== null && a.raw.nextKey === k.raw!.key && inPlace(a) && inPlace(k) && prevKept) indent = k.raw!.indent;
      }
      const lines = [...ownLines(k, indent)];
      const code = codeOnLine(k);
      if (code && !/[ \t]$/.test(lines[0])) lines[0] += " ";
      else if (!code && k.raw?.shared && k.text === "") lines[0] = lines[0].trimEnd();
      put(k, separator(k), lines);
      prev = k;
      prevKept = k.raw !== null && k.raw.indent === indent;
      if (k.children.length) {
        const item = parseItem(lines[0].slice(indent.length) + (code ? code.text.split("\n")[0] : ""), colsOf(indent));
        const cols = item ? item.contentCols : colsOf(indent) + 2;
        // Add one unit to the parent's indent. When that does not reach the parent's content column (2 spaces under a numbered item), add until it does
        let childIndent = indent + STEP[unit];
        while (colsOf(childIndent) < cols) childIndent += unit === "tab" ? "\t" : " ";
        emitKids(k, 0, { cols, indent: childIndent, codeIndent: code ? indent + " ".repeat(cols - colsOf(indent)) : undefined });
      }
    }
  };

  emitKids(doc.root, 0, { cols: 0, indent: "" });

  const tail = prev;
  if (tail.raw && tail.raw.nextKey === -1 && inPlace(tail)) out.push(...tail.raw.blanks);
  // Keep the trailing newline from being lost when nodes are moved
  if (doc.endsWithNewline && out.length && out[out.length - 1] !== "") out.push("");

  // A first `---` with another one after it would be read back as front matter, and the nodes in between would vanish.
  // Front matter starts only on the very first line, so one blank line keeps the rule a rule
  if (!detached && !doc.frontMatter.length && frontMatterEnd(out)) {
    out.unshift("");
    starts?.forEach((start) => start[1]++);
  }

  return out;
}

