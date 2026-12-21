/** Find the nearest unobstructed HUD dock, in viewport CSS pixels.
 * Keep the preferred dock whenever possible; never move the scene or links. */
export type Rect = { left: number; top: number; right: number; bottom: number };
export type Offset = { x: number; y: number };

export function hudAvoidance(base: Rect, viewport: Rect, obstacles: Rect[], gap = 8): Offset {
  const width = base.right - base.left, height = base.bottom - base.top;
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
  const minX = viewport.left + gap, maxX = Math.max(minX, viewport.right - width - gap);
  const minY = viewport.top + gap, maxY = Math.max(minY, viewport.bottom - height - gap);
  const visible = obstacles.filter(r => r.right > viewport.left && r.left < viewport.right
    && r.bottom > viewport.top && r.top < viewport.bottom);
  const xs = [base.left, minX, maxX, ...visible.flatMap(r => [r.left - width - gap, r.right + gap])];
  const ys = [base.top, minY, maxY, ...visible.flatMap(r => [r.top - height - gap, r.bottom + gap])];
  let best: Offset = { x: 0, y: 0 }, score = Infinity;
  for (const rawX of xs) for (const rawY of ys) {
    const x = clamp(rawX, minX, maxX), y = clamp(rawY, minY, maxY);
    if (visible.some(r => x < r.right + gap - .01 && x + width > r.left - gap + .01
      && y < r.bottom + gap - .01 && y + height > r.top - gap + .01)) continue;
    // Prefer vertical travel to keep the left-hand control location familiar.
    const distance = (x - base.left) ** 2 * 2 + (y - base.top) ** 2;
    if (distance < score) { score = distance; best = { x: x - base.left, y: y - base.top }; }
  }
  return best;
}
