/** 木を Markdown に書き戻す。変わっていないノードは、元の行をそのまま使う。 */
import { IndentUnit, MapDoc, MapNode, isBlock, isContainer, isListItem } from "../tree";
import { EMPTY_TEXT, colsOf, parseItem, stripCols } from "./line";

/** 兄弟の項目どうしが空行で区切られているリストかどうか。 */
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
 * ツリーを Markdown に書き出す。
 * 文字も種類も位置も変わっていないノードは元の行をそのまま出力するので、
 * 編集していない部分の書式は変わらない。
 * detached は、木の一部だけを仮のルートの下に並べて書き出すとき（コピー）。ルートの直下のノードは、元の親を問わない。
 */
const STEP: Record<IndentUnit, string> = { tab: "\t", space4: "    ", space2: "  " };

export function serializeMarkdown(doc: MapDoc, detached = false): string {
  const out: string[] = [...doc.frontMatter];
  /** 新しく書く入れ子の行の字下げ。ノートが使っている物、無ければ設定の値。 */
  const unit = doc.indent ?? doc.defaultIndent;
  let prev: MapNode = doc.root;
  /** 直前に書いたノードの字下げが、元の行のままだったか。 */
  let prevKept = true;

  /** 文書の順で a の次に b を書くとき、間に空行が必要かどうか。 */
  const needBlank = (a: MapNode, b: MapNode): boolean => {
    if (!a.parent) return doc.frontMatter.length > 0;
    if (b.parent === a) {
      if (isBlock(b)) return true;
      if (a.kind !== "heading") return false;
      // 見出しのすぐ下に空行なしで中身を書いているノートでは、それに合わせる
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

  /** 種類も親も、読み込んだときのままかどうか。 */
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
    // チェックの有無が変わったときは行を作り直す。状態だけ変わったときは、元の行の 1 文字だけを書き換える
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
    // 文字の無い文は行として残せない（空白だけの行は空行として読む）ので、仮の文字にする
    return [indent + (k.text || EMPTY_TEXT)];
  };

  const emitKids = (parent: MapNode, level: number, ctx: { cols: number; indent: string }) => {
    const kids = parent.children;
    const praw = parent.raw;
    const container = isContainer(parent);
    const valid = (k: MapNode): boolean =>
      praw !== null && k.raw !== null && k.raw.parentKey === praw.key && k.raw.parentCols === ctx.cols;

    // 兄弟の字下げの基準。そろっていない兄弟を動かすと、読み直したときに親子が変わるので、
    // 基準と違う字下げは「直前の行とのつながりが元のまま」のときだけ残す
    let base = ctx.indent;
    if (!container) {
      const lead = kids.find((k) => valid(k) && colsOf(k.raw!.indent) >= ctx.cols);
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
        out.push(...separator(k), line);
        prev = k;
        prevKept = true;
        emitKids(k, lv, { cols: 0, indent: "" });
        continue;
      }
      let indent = base;
      if (valid(k) && k.raw!.indent !== base) {
        const a = prev;
        // 直前の行の字下げを直したときは、この行だけ元の字下げを残すと親子が変わるので、基準にそろえる
        if (a.raw !== null && a.raw.nextKey === k.raw!.key && inPlace(a) && inPlace(k) && prevKept) indent = k.raw!.indent;
      }
      const lines = ownLines(k, indent);
      out.push(...separator(k), ...lines);
      prev = k;
      prevKept = k.raw !== null && k.raw.indent === indent;
      if (k.children.length) {
        const item = parseItem(lines[0].slice(indent.length), colsOf(indent));
        const cols = item ? item.contentCols : colsOf(indent) + 2;
        // 親の字下げに単位を 1 つ足す。親の中身の桁に届かないとき（番号つきの下の空白 2 つ）は、届くまで足す
        let childIndent = indent + STEP[unit];
        while (colsOf(childIndent) < cols) childIndent += unit === "tab" ? "\t" : " ";
        emitKids(k, 0, { cols, indent: childIndent });
      }
    }
  };

  emitKids(doc.root, 0, { cols: 0, indent: "" });

  const tail = prev;
  if (tail.raw && tail.raw.nextKey === -1 && inPlace(tail)) out.push(...tail.raw.blanks);
  // ノードの移動で末尾の改行がなくならないようにする
  if (doc.endsWithNewline && out.length && out[out.length - 1] !== "") out.push("");

  return out.join(doc.eol);
}

