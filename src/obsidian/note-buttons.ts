import { MarkdownView, Workspace } from "obsidian";

/** What one button needs: its picture, its name (read again whenever it is needed) and what a press does. */
export interface NoteButtonSpec {
  icon: string;
  title(): string;
  run(view: MarkdownView): void;
}

/**
 * The button the plugin adds to the header of every Markdown note pane ("Open as mind map").
 * Note panes belong to Obsidian, so the plugin remembers the buttons it added and takes them away when it is disabled.
 */
export class NoteButtons {
  private buttons = new Map<MarkdownView, HTMLElement>();

  constructor(
    private workspace: Workspace,
    private spec: NoteButtonSpec,
  ) {}

  /** Gives the button to the note panes that do not have it yet, and forgets the panes that are gone. */
  sync(): void {
    const open = new Set<MarkdownView>();
    for (const leaf of this.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view;
      // A tab in the background is not a real view until it comes to the front; it gets the button then
      if (!(view instanceof MarkdownView)) continue;
      open.add(view);
      if (this.buttons.has(view)) continue;
      this.buttons.set(
        view,
        view.addAction(this.spec.icon, this.spec.title(), () => this.spec.run(view)),
      );
    }
    for (const view of this.buttons.keys()) {
      if (!open.has(view)) this.buttons.delete(view);
    }
  }

  /** Names the buttons again (after the language changed). */
  rename(): void {
    for (const button of this.buttons.values()) button.setAttribute("aria-label", this.spec.title());
  }

  /** Takes every button away. */
  clear(): void {
    for (const button of this.buttons.values()) button.remove();
    this.buttons.clear();
  }
}
