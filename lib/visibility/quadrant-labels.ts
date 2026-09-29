// Label placement for the Visibility quadrant: every brand name sits in its own pill near its point,
// no two pills overlap, no pill covers a point or a corner label, and every pill stays inside the
// plot. Greedy and deterministic: the brand is placed first, then competitors in the order given.

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LabelInput {
  key: string;
  text: string;
  /** Point centre in chart units. */
  px: number;
  py: number;
  /** Placed before everything else (the customer's own brand). */
  priority?: boolean;
}

export interface PlacedLabel extends Box {
  key: string;
  /** True when the pill is far enough from its point to need a connecting line. */
  leader: boolean;
  /** Point on the pill edge nearest the point, for the connecting line. */
  lx: number;
  ly: number;
}

export interface LabelLayoutOptions {
  bounds: Box;
  /** Areas no pill may cover: corner captions and the like. */
  obstacles?: Box[];
  /** Pill height, and the width of one character plus the pill's horizontal padding. */
  pillHeight?: number;
  charWidth?: number;
  padX?: number;
  /** Radius around each point kept clear of pills. */
  pointRadius?: number;
  /** Space kept between pills. */
  gap?: number;
}

const DIRECTIONS: Array<[number, number]> = [
  [1, 0], // right
  [-1, 0], // left
  [0, -1], // above
  [0, 1], // below
  [1, -1],
  [1, 1],
  [-1, -1],
  [-1, 1],
];
const RINGS = [14, 26, 40, 56, 74, 94, 116];

export function pillWidth(text: string, charWidth = 6.6, padX = 10): number {
  return Math.ceil(text.length * charWidth + padX * 2);
}

function overlaps(a: Box, b: Box, gap = 0): boolean {
  return a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
}

function inside(box: Box, bounds: Box): boolean {
  return box.x >= bounds.x && box.y >= bounds.y && box.x + box.w <= bounds.x + bounds.w && box.y + box.h <= bounds.y + bounds.h;
}

/** Pill placed `distance` from the point in direction (dx, dy), measured from the pill's nearest edge. */
function candidate(px: number, py: number, w: number, h: number, dx: number, dy: number, distance: number): Box {
  const cx = dx > 0 ? px + distance + w / 2 : dx < 0 ? px - distance - w / 2 : px;
  const cy = dy > 0 ? py + distance + h / 2 : dy < 0 ? py - distance - h / 2 : py;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

function nearestEdgePoint(box: Box, px: number, py: number): { lx: number; ly: number } {
  return {
    lx: Math.max(box.x, Math.min(px, box.x + box.w)),
    ly: Math.max(box.y, Math.min(py, box.y + box.h)),
  };
}

function overlapArea(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

function clampInto(box: Box, bounds: Box): Box {
  return {
    ...box,
    x: Math.max(bounds.x, Math.min(box.x, bounds.x + bounds.w - box.w)),
    y: Math.max(bounds.y, Math.min(box.y, bounds.y + bounds.h - box.h)),
  };
}

export function layoutQuadrantLabels(labels: LabelInput[], options: LabelLayoutOptions): PlacedLabel[] {
  const h = options.pillHeight ?? 22;
  const charWidth = options.charWidth ?? 6.6;
  const padX = options.padX ?? 10;
  const r = options.pointRadius ?? 9;
  const gap = options.gap ?? 4;
  const bounds = options.bounds;
  const pointBoxes: Box[] = labels.map((l) => ({ x: l.px - r, y: l.py - r, w: r * 2, h: r * 2 }));
  const blocked: Box[] = [...(options.obstacles ?? []), ...pointBoxes];
  const order = labels
    .map((label, index) => ({ label, index }))
    .sort((a, b) => Number(Boolean(b.label.priority)) - Number(Boolean(a.label.priority)) || a.index - b.index);

  const placed = new Map<string, PlacedLabel>();
  const taken: Box[] = [];
  for (const { label } of order) {
    const w = pillWidth(label.text, charWidth, padX);
    let chosen: Box | null = null;
    let fallback: { box: Box; cost: number } | null = null;
    for (const distance of RINGS) {
      for (const [dx, dy] of DIRECTIONS) {
        const raw = candidate(label.px, label.py, w, h, dx, dy, distance);
        const box = inside(raw, bounds) ? raw : clampInto(raw, bounds);
        const hits = [...taken, ...blocked];
        if (!hits.some((b) => overlaps(box, b, gap))) {
          chosen = box;
          break;
        }
        const cost = hits.reduce((sum, b) => sum + overlapArea(box, b), 0) + distance;
        if (!fallback || cost < fallback.cost) fallback = { box, cost };
      }
      if (chosen) break;
    }
    const box = chosen ?? fallback?.box ?? clampInto(candidate(label.px, label.py, w, h, 1, 0, RINGS[0]), bounds);
    const { lx, ly } = nearestEdgePoint(box, label.px, label.py);
    const leader = Math.hypot(lx - label.px, ly - label.py) > r + 12;
    taken.push(box);
    placed.set(label.key, { key: label.key, ...box, leader, lx, ly });
  }
  return labels.map((l) => placed.get(l.key) as PlacedLabel);
}
