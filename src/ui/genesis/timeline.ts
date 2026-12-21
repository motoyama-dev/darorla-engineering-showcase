/** One document, one prologue. Geometry uses the visual viewport's diagonal
 * rather than width, so even extreme portrait and landscape corners open. */
export const genesisTiming = {
  darkness: 450, ignition: 2100, energy: 4000, breakthrough: 5900,
  maxWait: 6500, opening: 2420, entryOverlap: 780, bootDeadline: 10000,
} as const;
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export function smooth(a: number, b: number, x: number) {
  const p = clamp01((x - a) / (b - a));
  return p * p * (3 - 2 * p);
}
export const directions = Array.from({length: 8}, (_, i) => i * Math.PI / 4);
export function shouldOpen(elapsed: number, criticalSettled: boolean) {
  return elapsed >= genesisTiming.breakthrough && (criticalSettled || elapsed >= genesisTiming.maxWait);
}
/** A continuous impulse: gentle initial resistance, rising acceleration,
 * a broad culmination, then a soft, extended deceleration. The mix keeps
 * the late movement readable, while velocity reaches exactly zero at both ends. */
export function openingEase(time: number) {
  const x = clamp01(time);
  const u = x + .10 * x * (1 - x);
  const cubic = u * u * (3 - 2 * u);
  const quintic = u * u * u * (10 + u * (-15 + 6 * u));
  return .40 * cubic + .60 * quintic;
}

/** Light is not the mask: the main pressure disperses first, then the
 * diffuse participating medium and a faint remainder of the original beams
 * extinguish continuously. No light is added after the gate is complete. */
export function lightEnvelope(elapsed: number, openingTime: number) {
  // Preserve R45's residual-light oscillator at the corresponding stage of
  // the accepted opening, rather than shifting its phase by the longer prologue.
  const u = clamp01(openingTime), t = (elapsed - (genesisTiming.breakthrough - 3400)) / 1000;
  const pressure = smooth(genesisTiming.energy - 160, genesisTiming.breakthrough - 180, elapsed)
    * (1 - smooth(0, .35, u));
  const breath = 1 + .037 * Math.sin(t * 1.65 + .22) + .018 * Math.sin(t * .81 - .4);
  const flow = 1 + .037 * Math.sin(t * 1.28 - .6) + .018 * Math.sin(t * 2.19 + .3);
  const beamFade = .80 * (1 - smooth(.08, .83, u)) + .20 * (1 - smooth(.50, 1, u));
  const coreFade = 1 - smooth(.04, .66, u);
  const hazeFade = .76 * (1 - smooth(.11, .77, u)) + .24 * (1 - smooth(.46, 1, u));
  const edgeLight = smooth(0, .15, u) * (1 - smooth(.56, .985, u));
  return { pressure, breath, flow, beamFade, coreFade, hazeFade, edgeLight };
}
export function frameAt(elapsed: number, openAt: number | null) {
  const openingTime = openAt === null ? 0 : clamp01((elapsed - openAt) / genesisTiming.opening);
  const opening = openingEase(openingTime);
  const spark = smooth(genesisTiming.darkness, genesisTiming.ignition, elapsed);
  const charge = smooth(genesisTiming.ignition - 180, genesisTiming.energy, elapsed);
  const rays = smooth(genesisTiming.energy - 280, genesisTiming.breakthrough, elapsed);
  const phase = opening > 0 ? 'opening' : elapsed < genesisTiming.darkness ? 'darkness' :
    elapsed < genesisTiming.ignition ? 'ignition' : elapsed < genesisTiming.energy ? 'energy' : 'breakthrough';
  return { elapsed, opening, openingTime, spark, charge, rays, phase, ...lightEnvelope(elapsed, openingTime) } as const;
}
export type GenesisFrame = ReturnType<typeof frameAt>;
export function aperture(angle: number, progress: number, radius: number) {
  if (progress <= 0) return 0;
  const p = clamp01(progress);
  const lobe = .72 * Math.pow(1 - Math.abs(Math.sin(4 * angle)), 1.6) + .28 * Math.pow((1 + Math.cos(8 * angle)) * .5, 2.4);
  const depth = .56 * (1 - smooth(.16, .95, p));
  // Perfect eightfold directionality; the same radial profile drives paint and hit tests.
  const expansion = 1.17 * (Math.pow(p, 1.25) * (1.3 - .3 * p));
  return radius * expansion * (1 - depth * (1 - lobe));
}
/** The old R44 aperture is unchanged. Calibrate its *travel* against
 * the last real viewport corner instead of spending the tail on invisible
 * off-screen expansion. A small overscan clears the scattering rim as well.
 * The same transform is used for painting and pointer hit testing. */
export function maskProgress(opening: number, width: number, height: number) {
  if (opening <= 0) return 0;
  const r = Math.hypot(width, height) / 2;
  if (!r) return 0;
  const a = Math.atan2(height, width);
  const target = r + Math.min(18, Math.max(15, r * .035));
  let lo = 0, hi = 1;
  for (let i = 0; i < 17; i++) {
    const mid = (lo + hi) / 2;
    if (aperture(a, mid, r) < target) lo = mid; else hi = mid;
  }
  return clamp01(opening) * hi;
}
export function exposed(x: number, y: number, width: number, height: number, p: number, margin = 14) {
  if (p >= 1) return true;
  if (p <= 0) return false;
  const dx = x - width / 2, dy = y - height / 2;
  return Math.hypot(dx, dy) + margin < aperture(Math.atan2(dy, dx), p, Math.hypot(width, height) / 2);
}
