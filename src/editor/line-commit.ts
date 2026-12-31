import { EMPTY_TEXT, LineInfo, blockKind, normalizeTitle, parseLine } from "../domain/markdown";
import { MapNode, isMultiline } from "../domain/tree";

/** Decides how one line of input is applied to a node. */
export interface LinePlan {
  /** Do not read it as a marker; only fix the text (when the content of a text node could be read as other syntax). */
  literal: boolean;
  /** The result of reading the line that was typed. */
  line: LineInfo;
  /** The text to put in the node. */
  text: string;
  /** Whether there is content that can stay in the file. */
  filled: boolean;
  /** Whether the text or the marker changed from before the input. */
  changed: boolean;
}

/**
 * Reads one typed line and decides how to apply it to the node.
 * shown is the line shown when input started (with marker), explicit is whether it was committed with Enter or Tab, isDraft is whether the node was just added.
 */
export function planLine(
  node: Pick<MapNode, "kind" | "text"> & Partial<Pick<MapNode, "children">>,
  shown: string,
  input: string,
  explicit: boolean,
  isDraft: boolean,
): LinePlan {
  const before = parseLine(shown);
  const line = parseLine(input);
  // When the content of a text node could be read as other syntax ("# " inside a list, for example), it is not treated as a marker; only the text is fixed
  const literal = !isDraft && !isMultiline(node) && before.kind !== node.kind;
  // Text cannot stay as an empty line, so text committed empty with Enter or Tab becomes the placeholder "..."
  if (explicit && !literal && line.kind === "text" && line.text === "") line.text = EMPTY_TEXT;
  // One line that is a block by itself (a quote, a fence, a comment). A single table row is only text, and a node with children cannot be a block
  const block = line.kind === "text" && !node.children?.length ? blockKind(line.text) : null;
  if (block && block !== "table") line.kind = block;
  const text = literal ? normalizeTitle(input, "text") || (explicit ? EMPTY_TEXT : "") : line.text;
  // A marker-only line ("- ", "# ") can stay in the file with empty text. An empty node is created only when committed with Enter or Tab
  const filled = text !== "" || (explicit && !literal);
  const changed =
    text !== node.text ||
    (!literal &&
      (line.kind !== before.kind ||
        line.level !== before.level ||
        line.marker !== before.marker ||
        line.checked !== before.checked));
  return { literal, line, text, filled, changed };
}
