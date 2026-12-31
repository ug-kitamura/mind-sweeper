import type { Editor, MarkdownView } from "obsidian";

/**
 * A line with less than this part of it left at the top of the pane is not the first one shown; the next one is. A view that was asked
 * to show a line comes to rest a little above or below it, because the browser rounds the scroll position.
 */
const LINE_SLACK = 0.25;
/** How far from the end (px) the reading view still counts as scrolled to its end. */
const END_SLACK_PX = 2;
/** The element the reading view scrolls. */
const READING_VIEW = ".markdown-preview-view";

/** What is used of the CodeMirror view behind Obsidian's editor. It is not in the typed API, so every part is looked for before it is used. */
type CodeMirrorView = {
  scrollDOM?: { getBoundingClientRect(): { top: number; bottom: number } };
  /** Where the document begins, in the coordinates of the window. */
  documentTop?: unknown;
  /** The place of the line at an offset, from the beginning of the document. */
  lineBlockAt?: (offset: number) => { top: number; bottom: number };
};

/** Whether any part of a line is on screen in the editing view. true when that cannot be found out. */
function isOnScreen(editor: Editor, line: number): boolean {
  try {
    const { cm } = editor as unknown as { cm?: CodeMirrorView };
    if (!cm?.scrollDOM || typeof cm.documentTop !== "number" || typeof cm.lineBlockAt !== "function") return true;
    const pane = cm.scrollDOM.getBoundingClientRect();
    // A tab that is not in front has no size, and nothing in it is on screen
    if (pane.bottom <= pane.top) return true;
    const block = cm.lineBlockAt(editor.posToOffset({ line, ch: 0 }));
    return cm.documentTop + block.bottom > pane.top && cm.documentTop + block.top < pane.bottom;
  } catch {
    // An editor of another shape
    return true;
  }
}

/** The first line shown at the top of the pane. null when it is not known (the text is not drawn yet). */
function topLine(view: MarkdownView): number | null {
  const scroll: unknown = view.currentMode.getScroll();
  return typeof scroll === "number" && Number.isFinite(scroll) ? Math.max(0, Math.floor(scroll + LINE_SLACK)) : null;
}

/** Whether the reading view is scrolled to its end. false when that cannot be found out. */
function isAtEnd(view: MarkdownView): boolean {
  const pane = view.previewMode.containerEl?.querySelector(READING_VIEW);
  return !!pane && pane.scrollHeight - pane.clientHeight - pane.scrollTop <= END_SLACK_PX;
}

/**
 * Where a note in the Markdown view is, as a line of its file (0-based): the place to go to when its pane is switched to the map.
 *
 * In the editing view it is the line of the cursor, or the first line with text at the top of the pane when the cursor has been scrolled
 * out of sight. The reading view has no cursor, so there it is the first line shown.
 */
export class NotePlaces {
  /** The line each note pane was asked to show by the last switch from the map, with the text it was counted in. */
  private asked = new WeakMap<MarkdownView, { path: string | undefined; text: string; line: number }>();

  /** A switch from the map has just made this view show the line. */
  shown(view: MarkdownView, line: number): void {
    this.asked.set(view, { path: view.file?.path, text: view.getViewData(), line });
  }

  /** The current line of the note. null when it has none to tell. */
  current(view: MarkdownView): number | null {
    return view.getMode() === "preview" ? this.inReading(view) : this.inEditing(view);
  }

  private inEditing(view: MarkdownView): number | null {
    const { editor } = view;
    const cursor = editor.getCursor("head").line;
    if (isOnScreen(editor, cursor)) return cursor;
    let line = topLine(view) ?? cursor;
    // What was above a blank line at the top has scrolled away. What is read is below it
    while (line < editor.lastLine() && !editor.getLine(line).trim()) line++;
    return line;
  }

  /**
   * The reading view cannot scroll the last lines of a note to the top of the pane. While it is at its end, a line the switch showed there
   * is still the place, so that going to the note and straight back is where one was.
   */
  private inReading(view: MarkdownView): number | null {
    // A tab that is not in front shows no line
    if (!view.contentEl.clientHeight) return null;
    const top = topLine(view);
    const asked = this.asked.get(view);
    if (!asked || asked.path !== view.file?.path || asked.text !== view.getViewData()) return top;
    return top === null || (asked.line > top && isAtEnd(view)) ? asked.line : top;
  }
}
