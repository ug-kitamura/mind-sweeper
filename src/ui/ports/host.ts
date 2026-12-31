// Port types to the outside: what the map asks of the Obsidian view around it, by purpose, and the values passed with it.
// The ports between parts are in parts.ts.
import type { RangeMark } from "../../domain/markdown";
import type { IndentUnit, ReadonlyNode } from "../../domain/tree";
import type { HostCommand } from "../rules/commands";
import type { Device } from "../rules/device";
import type { Translate } from "../rules/i18n";

// ------------------------------------------------------------------ Settings and values passed around

export interface MapOptions {
  /** The number of characters per line (full-width). Longer text wraps inside the node. */
  nodeMaxChars: number;
  /** 0 means no limit. */
  bodyMaxHeight: number;
  animate: boolean;
  /** Whether the tools and icons panel is open. */
  paletteOpen: boolean;
  /** The indent used for newly written nested lines in a note that has none. */
  defaultIndent: IndentUnit;
}

/** The view state remembered per file. */
export interface ViewState {
  scale: number;
  /** The point on the map seen at the center of the screen. */
  x: number;
  y: number;
  /** The selected node: the list of child indexes from the root. */
  selected: number[];
}

/** A message shown at the bottom right of the map. */
export interface MapMessage {
  /** Replaces the text in place. If ms is greater than 0, it starts to disappear after that time. */
  set(message: string, ms?: number): void;
  /** Dismisses it with a fade-out. */
  hide(): void;
}

export type EditAction = "delete" | "selectAll" | RangeMark;

/** The current state and operations passed to the menu of the input field being edited. */
export interface EditMenu {
  /** Whether a range is selected. If not, only "Select all" is enabled. */
  hasSelection: boolean;
  /** Whether bold, italic, highlight and inline code are offered (not in code blocks or on the root). */
  formats: boolean;
  /** The selected text (for cut and copy). */
  selectedText: string;
  run(action: EditAction): void;
  /** Inserts text at the caret (paste). */
  insert(text: string): void;
  /** The menu closed. Return focus and the range to the input field. */
  close(): void;
}

/** A link target suggested for "[[". */
export interface LinkSuggestion {
  /** The name shown in the list (without the extension). */
  title: string;
  /** The parts of the name that match the typed text (from a character to before another), in order and apart. Shown bold. */
  matches: readonly (readonly [from: number, to: number])[];
  /** The dimmed note shown below the name (the folder, with a "/" at its end). Empty if none. */
  note: string;
  /** The small label at the top right of the row (the extension of a file that is not a note). Empty if none. */
  label: string;
  /** Makes the text that replaces from "[[" when chosen: a link ([[name]]), or an embed (![[name]]) for an image or a video. */
  insert: () => string;
}

// ------------------------------------------------------------------ Ports to the outside (by purpose)

export interface MarkdownPort {
  /** Renders Markdown into el. done resolves when rendering finishes; dispose cleans up. */
  renderMarkdown(markdown: string, el: HTMLElement): { done: Promise<unknown>; dispose: () => void };
}

export interface ResourcePort {
  /** Gets the URL used to display the target of an image or video embed. null if not found. */
  resolveMedia(link: string): string | null;
  /** Reads the image file an embed points to, to make the reduced copy kept for its thumbnail. null for outside addresses and files not found. */
  readMedia(link: string): Promise<ArrayBuffer | null>;
}

export interface FilePort {
  /**
   * Turns imported files into the text to write in a node, one per file (![[name.png]] for images and videos, [[name.pdf]] and the like for others).
   * Files outside the vault are copied into the vault. pasted is whether they came from the clipboard (the naming differs).
   */
  importFiles(files: File[], pasted: boolean): Promise<string[]>;
  /**
   * The text to write in a node for vault files dragged from inside Obsidian (from the file explorer, for example).
   * null if nothing like that is being dragged. Nothing is copied.
   */
  draggedLinks(event: DragEvent): string[] | null;
  /** The label the outside shows beside the pointer while something is dragged. null if there is none or it cannot be read. */
  draggedLabel(): HTMLElement | null;
}

export interface MenuPort {
  /** Opens the node menu at the screen position at. */
  showNodeMenu(node: ReadonlyNode, at: { x: number; y: number }): void;
  /** Opens the menu of the whole map (undo, redo, search, fit, folds, presentation, Markdown) at the screen position at. */
  showMapMenu(at: { x: number; y: number }): void;
  /** Opens the menu of the input field being edited at the screen position at. */
  showEditMenu(menu: EditMenu, at: { x: number; y: number }): void;
}

export interface LinkPort {
  /** Link targets matching query, the text typed after "[[": notes and every other file, best first. As many as are to be listed. */
  suggestLinks(query: string): LinkSuggestion[];
}

/** What the outside remembers. */
export interface StorePort {
  /** The document's content changed (a save is needed). */
  onChange(): void;
  onFoldChange(): void;
  /** The zoom, position or selection changed (once, batched after a short wait). */
  onViewChange(): void;
  /** The panel was opened or collapsed. */
  onPaletteToggle(open: boolean): void;
}

export interface NotePort {
  /** The title of the root (the file name) was edited. */
  renameRoot(title: string): void;
}

export interface DisplayPort {
  /** The zoom changed (1 is 100%). Used for the zoom display in the header. */
  onScaleChange(scale: number): void;
}

export interface PresentationPort {
  /** Esc was pressed while presenting (please end it). */
  exit(): void;
}

export interface HostCommandPort {
  /** Carries out a command of the catalog that is not the map's own (rules/commands.ts). node is the node it was asked for. */
  run(command: HostCommand, node: ReadonlyNode): void;
}

/** What the map asks the outside (the Obsidian view) to do. */
export interface MapHost {
  markdown: MarkdownPort;
  resources: ResourcePort;
  files: FilePort;
  menus: MenuPort;
  /** Not `commands`: the coordinator puts these ports in one table with the parts, and that name is the part's. */
  hostCommands: HostCommandPort;
  links: LinkPort;
  store: StorePort;
  note: NotePort;
  presentation: PresentationPort;
  display: DisplayPort;
  device: Device;
  t: Translate;
}
