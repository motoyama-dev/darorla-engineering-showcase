/** ART-09: presentation only; no route, simulation, input or audio events. */
export const revealTiming = {
  sky: { offset: 0, duration: 1380 },
  eagle: { offset: 180, duration: 2160 },
  cocoon: { offset: 560, duration: 1560 },
  brand: { offset: 0, duration: 880 },
  plaque: { offset: 120, duration: 920 },
  cocoonStagger: 100, completionMargin: 40,
  deadline: 6600, mobileScale: .78, handoff: 560, travel: 1.25,
  route: 840, returning: 920, modal: 560, plasma: 1370,
} as const;
export type RevealPart = 'sky' | 'eagle' | 'cocoon' | 'brand' | 'plaque';
export const revealEase = 'cubic-bezier(.22,.62,.27,1)';
export function phaseTiming(kind: RevealPart, mobile: boolean, index = 0) {
  const rate = mobile ? revealTiming.mobileScale : 1;
  const p = revealTiming[kind];
  return { offset: Math.round((p.offset + (kind === 'cocoon' ? index * revealTiming.cocoonStagger : 0)) * rate), duration: Math.round(p.duration * rate) };
}
export function opticalProgress(elapsed: number, duration: number) {
  const p = Math.max(0, Math.min(1, elapsed / Math.max(1, duration)));
  return p * p * (3 - 2 * p);
}
/** An entry is one-shot. Readiness may arrive in any order; all queued work
 * is cancelled atomically on input, route change, background or disposal. */
export class RevealSession {
  private stopped = false;
  private pending = new Set<ReturnType<typeof setTimeout>>();
  private deadline: ReturnType<typeof setTimeout>;
  private start: number;
  constructor(private readonly onSettle: (reason: string) => void, private readonly clock = () => performance.now(),
    private readonly limit: number = revealTiming.deadline) {
    this.start = clock();
    this.deadline = setTimeout(() => this.finish('deadline'), limit);
  }
  /** A late decode starts immediately, but never leaves an optical phase
   *  extending past the one-shot entry deadline. No additional wait. */
  durationWithinDeadline(duration: number, margin = revealTiming.completionMargin) {
    return Math.max(0, Math.min(duration, this.limit - (this.clock() - this.start) - margin));
  }
  ready(offset: number, show: () => void) {
    if (this.stopped) return;
    const run = () => {
      if (this.stopped) return;
      if (this.clock() - this.start >= this.limit) { this.finish('deadline'); return; }
      show();
    };
    const remaining = Math.max(0, offset - (this.clock() - this.start));
    if (!remaining) { run(); return; }
    const task = setTimeout(() => { this.pending.delete(task); run(); }, remaining);
    this.pending.add(task);
  }
  finish(reason: string) {
    if (this.stopped) return;
    this.stopped = true;
    clearTimeout(this.deadline);
    for (const task of this.pending) clearTimeout(task);
    this.pending.clear();
    this.onSettle(reason);
  }
}
