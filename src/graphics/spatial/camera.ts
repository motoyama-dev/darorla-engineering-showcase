import type { ArtBox } from '../types';

export type Point = Readonly<{ x: number; y: number }>;
type Vector = readonly [number, number, number];

export type CameraLens = Readonly<{ distance: number; fov: number }>;
export type CameraViewport = Readonly<{ width: number; height: number; visibleHeight: number; compact: boolean }>;
export type CameraView = Readonly<{
  center: Point;
  focal: number;
  distance: number;
  width: number;
  height: number;
  yaw: number;
  pitch: number;
  position: Vector;
  right: Vector;
  up: Vector;
  forward: Vector;
  focus: Vector;
}>;

export const cameraApertureGain = 2.5;
export const origin: Point = { x: 0, y: 0 };
export const artDepth = { sky: -29, stars: -22, landscape: -7.8, eagle: -.5 } as const;
export const portalDepth = (index: number) => .3 + index * .05;

export function cameraView(lens: CameraLens, viewport: CameraViewport, look: Point): CameraView {
  const { width, height, visibleHeight, compact } = viewport;
  const focal = height / (2 * Math.tan(lens.fov * Math.PI / 360));
  const yaw = look.x * cameraApertureGain * Math.min(.075, Math.atan(width * (compact ? .10 : .115) / focal));
  const pitch = look.y * cameraApertureGain * Math.min(.046, Math.atan(visibleHeight * (compact ? .041 : .065) / focal));
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const position: Vector = [-7.2 * sy, 6.4 * sp, 0];
  const right: Vector = [cy, 0, sy];
  const up: Vector = [sy * sp, cp, -cy * sp];
  const forward: Vector = [sy * cp, -sp, -cy * cp];
  const focusDistance = lens.distance + 5;
  const focus: Vector = [
    position[0] + forward[0] * focusDistance,
    position[1] + forward[1] * focusDistance,
    lens.distance + position[2] + forward[2] * focusDistance,
  ];
  return { width, height, center: { x: width / 2, y: height / 2 },
    focal, distance: lens.distance, yaw, pitch, position, right, up, forward, focus };
}

function dot(a: Vector, b: Vector) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cameraSpace(view: CameraView, world: Vector) {
  const relative: Vector = [
    world[0] - view.position[0], world[1] - view.position[1], world[2] - view.distance - view.position[2],
  ];
  return [dot(view.right, relative), dot(view.up, relative), dot(view.forward, relative)] as const;
}

export function liftPoint(view: CameraView, x: number, y: number, z: number): Vector {
  const ratio = (view.distance - z) / view.focal;
  return [(x - view.center.x) * ratio, (view.center.y - y) * ratio, z];
}

export function projectPoint(view: CameraView, world: Vector) {
  const [x, y, depth] = cameraSpace(view, world);
  return { x: view.center.x + view.focal * x / depth, y: view.center.y - view.focal * y / depth, depth };
}

/** Screen-space homography of the same world plane, relative to the DOM element's own top-left. */
export function planeMatrix(view: CameraView, box: ArtBox, worldZ: number) {
  const [x, y, w] = cameraSpace(view, liftPoint(view, box.x, box.y, worldZ));
  const ratio = (view.distance - worldZ) / view.focal;
  const dx = view.center.x - box.x, dy = view.center.y - box.y;
  const wx = view.forward[0] * ratio, wy = -view.forward[1] * ratio;
  const scale = 1 / w;
  return [
    (view.focal * view.right[0] * ratio + dx * wx) * scale,
    (-view.focal * view.up[0] * ratio + dy * wx) * scale, 0, wx * scale,
    (-view.focal * view.right[1] * ratio + dx * wy) * scale,
    (view.focal * view.up[1] * ratio + dy * wy) * scale, 0, wy * scale,
    0, 0, 1, 0,
    (view.focal * x + dx * w) * scale, (-view.focal * y + dy * w) * scale, 0, 1,
  ];
}

/** Minimum centred overscan of a background plate, by intersecting the four
 * viewport corner rays with its original world plane. No texture is replaced.
 * At neutral framing the authored plate size remains the lower bound. */
export function coverScale(view: CameraView, box: ArtBox, z: number,
  height = view.height, width = view.width): number {
  const ratio = (view.distance - z) / view.focal;
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  let scale = 1;
  for (const x of [0, width]) for (const y of [0, height]) {
    const u = (x - view.center.x) / view.focal;
    const v = (view.center.y - y) / view.focal;
    const ray = view.forward.map((f, i) => f + u * view.right[i] + v * view.up[i]);
    const t = (z - view.distance - view.position[2]) / ray[2];
    const px = view.center.x + (view.position[0] + t * ray[0]) / ratio;
    const py = view.center.y - (view.position[1] + t * ray[1]) / ratio;
    scale = Math.max(scale, 2 * Math.abs(px - cx) / box.w, 2 * Math.abs(py - cy) / box.h);
  }
  return scale;
}
