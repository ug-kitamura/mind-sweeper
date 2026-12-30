// The camera: the computations of the view, and what stops its automatic motions (openspec/specs/architecture). Numbers in, numbers out:
// the viewport part (parts/viewport.ts) reads the sizes from the screen, asks here and applies the answer. How a swipe or a pinch dies
// away after the fingers are lifted is in momentum.ts.

/** The zoom, and where the origin of the map is on the pane (px from the top left corner of the pane). */
export interface View {
  tx: number;
  ty: number;
  scale: number;
}

/** A rectangle on the map (a node, or the whole map). */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The limits of the zoom. */
export const MIN_SCALE = 0.2;
export const MAX_SCALE = 2.5;
/** The space left around a map that is fitted (px). */
export const FIT_PAD = 32;
/** The space left between a node brought into view and the edge of the pane (px). */
export const REVEAL_MARGIN = 24;
/** Less height than this above an on-screen keyboard is a sliver, not a place to show a node in (px). */
export const MIN_VISIBLE_HEIGHT = 80;
/** How long the map is kept fitted after entering or leaving the presentation (switching to fullscreen changes the pane's size a little later) and after "Expand all" (unfolded nodes render a little later) (ms). */
export const SETTLE_MS = 1500;
/** The longest to wait for nodes that come back by "Expand all", or by undoing or redoing it or "Collapse all", to be rendered before they are placed and the view is set (ms). */
export const UNFOLD_RENDER_WAIT_MS = 300;
/** How long a centered node is kept centered (thumbnails loading at the destination change sizes) (ms). */
export const CENTER_KEEP_MS = 1500;
/** How long after the view state changes before the outside is told (ms). */
export const VIEW_NOTIFY_MS = 400;

// ------------------------------------------------------------------ What stops the automatic motions

/**
 * The motions of the view that go on by themselves. Several can be going at once, so they are not one state.
 * pan: the animated pan. glide: what is carried on after a fast swipe or pinch. centerKeep: a centered node is kept centered.
 * refit: the whole map is fitted again on every layout.
 */
export type Motion = "pan" | "glide" | "centerKeep" | "refit";

/**
 * What happens to the view, and the motions it stops. The viewport stops a motion only through this table (its `stop`), also a motion that
 * has come to its own end (refitting alone ends without a row: its time is over). Situations that stop the same motions have a row each.
 * A motion that is not in a row goes on: an arrow key, for example, does not stop a glide itself; the first frame of the pan it starts does
 * (`panTakesOver`).
 */
export const STOPS = {
  /** Another note is loaded: it is not kept fitted for what was asked on the previous one. */
  noteLoaded: ["glide", "refit"],
  /** The view the note had last time is put back on the first layout, or a view that was handed back on the next one. */
  viewRestored: ["pan", "glide"],
  /** Undoing or redoing "Expand all" or "Collapse all" hands back the view of that moment, for the next layout. */
  viewHandedBack: ["centerKeep"],
  /** "Fit to view" was asked for, or the presentation was entered or left. */
  fitAsked: ["refit"],
  /** The whole map was fitted, whatever asked for it. After that the selected node is not kept centered (as it is after a jump from the search or the viewer). */
  fitted: ["pan", "glide", "centerKeep"],
  /** The next layout fits only once ("Collapse all"). */
  fitOnceAsked: ["refit"],
  /** The pane has another size, and the time of the refitting is over. */
  paneResized: ["refit"],
  /** The tree changed (a fold, an edit, an undo): the zoom does not change under the user's hands. */
  treeChanged: ["refit"],
  /** The map was pressed: with any button but back and forward, and also on the input field. */
  pressed: ["centerKeep", "glide", "refit"],
  /** The view was taken hold of: a drag of the background began, or a second finger landed. */
  grabbed: ["pan", "glide"],
  /** Two fingers moved. The zoom that follows is `zoomed`. */
  pinched: ["glide", "centerKeep", "refit"],
  /** The wheel turned, to scroll or to zoom. */
  wheelTurned: ["glide", "centerKeep", "refit"],
  /** The wheel scrolls. */
  wheelScrolled: ["pan"],
  /** The view was zoomed around a point (the wheel, a pinch, and every frame of a zoom that is carried on). */
  zoomed: ["pan"],
  /** An arrow key pans the view where there is no node to go to. The view stays where the key put it, as after the wheel. */
  keyPanned: ["centerKeep", "refit"],
  /** A node was centered at once. (With the animation, the pan to it starts instead.) */
  centered: ["pan", "glide"],
  /** A swipe or a pinch ended fast: the glide is about to start. */
  glideStarts: ["pan"],
  /** A frame of the glide found a pan: the pan has the view now. */
  panTakesOver: ["glide"],
  /** The glide has slowed down to nothing. */
  glideEnded: ["glide"],
  /** The last frame of the pan. */
  panEnded: ["pan"],
  /** A centered node was kept long enough, or another node is selected. */
  centerKeepEnded: ["centerKeep"],
} as const satisfies Record<string, readonly Motion[]>;

export type StopEvent = keyof typeof STOPS;

// ------------------------------------------------------------------ The computations

/**
 * The view that shows the whole map, with pad free around it: as large as fits, up to maxScale. null when there is nothing to fit, or no pane.
 * If the map does not fit even at minScale, each direction is decided on its own: centered where the map fits. Where it does not,
 * the root goes to the left edge (the root is the leftmost node) or to the middle height (the root's center is y = 0).
 */
export function fitTransform(map: Box, width: number, height: number, minScale: number, maxScale: number, pad: number): View | null {
  if (!width || !height || !map.w || !map.h) return null;
  const ideal = Math.min((width - pad * 2) / map.w, (height - pad * 2) / map.h, maxScale);
  const scale = Math.max(minScale, ideal);
  const fitsAcross = map.w * scale <= width - pad * 2 + 0.5;
  const fitsDown = map.h * scale <= height - pad * 2 + 0.5;
  return {
    tx: fitsAcross ? width / 2 - (map.x + map.w / 2) * scale : pad - map.x * scale,
    ty: fitsDown ? height / 2 - (map.y + map.h / 2) * scale : height / 2,
    scale,
  };
}

/** The view zoomed by factor, within the limits, around the point (x, y) of the pane: what is seen there stays there. */
export function zoomAround(view: View, x: number, y: number, factor: number, minScale: number, maxScale: number): View {
  const scale = Math.min(maxScale, Math.max(minScale, view.scale * factor));
  return {
    tx: x - ((x - view.tx) * scale) / view.scale,
    ty: y - ((y - view.ty) * scale) / view.scale,
    scale,
  };
}

/**
 * How far the view moves so that a node is seen with margin free around it. 0 in a direction in which it already is.
 * Of a node larger than the pane, the left (the top) is shown.
 */
export function revealShift(node: Box, view: View, width: number, height: number, margin: number): { dx: number; dy: number } {
  const left = view.tx + node.x * view.scale;
  const top = view.ty + node.y * view.scale;
  const w = node.w * view.scale;
  const h = node.h * view.scale;
  let dx = 0;
  let dy = 0;
  if (left < margin || w > width - margin * 2) dx = margin - left;
  else if (left + w > width - margin) dx = width - margin - (left + w);
  if (top < margin || h > height - margin * 2) dy = margin - top;
  else if (top + h > height - margin) dy = height - margin - (top + h);
  return { dx, dy };
}

/** The position of the view at which a node is in the middle of the pane. The zoom does not change. */
export function centerPosition(node: Box, scale: number, width: number, height: number): { tx: number; ty: number } {
  return {
    tx: width / 2 - (node.x + node.w / 2) * scale,
    ty: height / 2 - (node.y + node.h / 2) * scale,
  };
}

/**
 * The height of the pane that can be seen while an on-screen keyboard may cover its lower part (the page keeps its size there; only the
 * visual viewport, `seen`, shrinks). top is where the pane begins on the page. Where less than least is left, the pane is treated as it is.
 */
export function visibleHeight(height: number, top: number, seen: { offsetTop: number; height: number }, least: number): number {
  const visible = seen.offsetTop + seen.height - top;
  return visible < least ? height : Math.min(height, visible);
}

/** An animated pan: from where to where, and when it began. */
export interface PanAnimation {
  start: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

/** Where an animated pan that takes duration ms is at the time now, and whether this is its last frame. It starts fast and slows down. */
export function panFrame(pan: PanAnimation, now: number, duration: number): { tx: number; ty: number; last: boolean } {
  const t = Math.min(1, (now - pan.start) / duration);
  const k = 1 - Math.pow(1 - t, 3);
  return { tx: pan.fromX + (pan.toX - pan.fromX) * k, ty: pan.fromY + (pan.toY - pan.fromY) * k, last: !(t < 1) };
}

// ------------------------------------------------------------------ What is drawn on a large map

/** More nodes shown than this are many: their positions are not animated, and only what is near the pane is drawn. */
export const MANY_NODES = 400;
/**
 * How far outside the pane things are still drawn (px on the screen). Nothing would arrive late without it: it covers what is drawn outside
 * the box of a node (the fold mark, the ring of the selection), and keeps nodes at the edge from being hidden and drawn on small movements.
 */
export const DRAW_MARGIN = 200;

/** The part of the map that is drawn: the pane with margin around it, in the coordinates of the map. */
export function drawnArea(view: View, width: number, height: number, margin: number): Box {
  return {
    x: (-margin - view.tx) / view.scale,
    y: (-margin - view.ty) / view.scale,
    w: (width + margin * 2) / view.scale,
    h: (height + margin * 2) / view.scale,
  };
}

/** Whether a box reaches into the area. A shared edge counts. */
export function touches(box: Box, area: Box): boolean {
  return box.x <= area.x + area.w && box.x + box.w >= area.x && box.y <= area.y + area.h && box.y + box.h >= area.y;
}

/** The box around the branch to a child: its curve starts at the right edge of the parent, and its underline ends at the right edge of the child. */
export function branchBox(parent: Box, child: Box): Box {
  const x = parent.x + parent.w;
  const y = Math.min(parent.y, child.y);
  return { x, y, w: child.x + child.w - x, h: Math.max(parent.y + parent.h, child.y + child.h) - y };
}
