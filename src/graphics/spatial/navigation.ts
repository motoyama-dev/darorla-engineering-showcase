import { SolarZoom } from '../solar/mobileSolar';
import { cameraView, origin, type CameraLens, type CameraViewport, type Point } from './camera';

export type { Point } from './camera';
export type NavigationSource = 'idle' | 'pointer' | 'drag' | 'keys' | 'return';
const clamp = (value: number, limit = 1) => Math.max(-limit, Math.min(limit, value));
const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
const initialViewport = { width: 1, height: 1, visibleHeight: 1, compact: false };
const settled = .00065;

export const pointerRate = 6.8;
export const dragRate = 10;
export const returnRate = 7;
type PointerPose = { position: Point; follow: Point; lead: Point };
type PointerMotion = { pose: PointerPose; at: number; paused: boolean };

export function pointerTarget(x: number, y: number): Point {
  const weight = (value: number) => {
    const t = Math.min(1, Math.max(0, (Math.abs(value) - .19) / .72));
    return Math.sign(value) * t * t * (3 - 2 * t);
  };
  const horizontal = weight(x), vertical = weight(y);
  const magnitude = Math.max(1, Math.hypot(horizontal, vertical));
  return { x: horizontal / magnitude || 0, y: vertical / magnitude || 0 };
}

function spring(position: number, velocity: number, target: number, dt: number, rate: number) {
  const error = position - target;
  const movement = (velocity + rate * error) * dt;
  const decay = Math.exp(-rate * dt);
  const next = position === target && velocity === 0 ? target : target + (error + movement) * decay;
  const bounded = clamp(next);
  return [bounded, bounded === next ? (velocity - rate * movement) * decay : 0] as const;
}

function samplePointer({ pose, at }: PointerMotion, target: Point, time: number): PointerPose {
  const t = Math.min(40, Math.max(0, time - at) * pointerRate / 1000);
  if (t === 0) return pose;
  const decay = Math.exp(-t);
  const quadratic = t * t / 2;
  function axis(key: keyof Point) {
    const end = target[key];
    const lead = pose.lead[key] - end;
    const follow = pose.follow[key] - end;
    const position = pose.position[key] - end;
    return [
      end + decay * (position + t * follow + quadratic * lead),
      end + decay * (follow + t * lead),
      end + decay * lead,
    ];
  }
  // One analytic third-order response. Keeping all three states through a target
  // change preserves position, velocity and acceleration, even on a reversal.
  const [x, fx, lx] = axis('x');
  const [y, fy, ly] = axis('y');
  return { position: { x, y }, follow: { x: fx, y: fy }, lead: { x: lx, y: ly } };
}

export class SpatialNavigation {
  readonly solarZoom=new SolarZoom();
  position: Point = origin;
  target: Point = origin;
  velocity: Point = origin;
  source: NavigationSource = 'idle';
  blocked = true;
  reduced = false;
  private viewport: CameraViewport = initialViewport;
  private listeners = new Set<() => void>();
  private pointer: PointerMotion | undefined;
  private pointerRenderer: (() => void) | undefined;
  private wakePointer: (() => void) | undefined;
  view;

  constructor(private readonly lens: CameraLens) {
    this.view = cameraView(lens, this.viewport, origin);
  }

  get centered() { return same(this.position, origin); }
  get moving() { return this.source !== 'idle' && !this.blocked; }
  get pointerMoving() { return this.source === 'pointer' && this.moving; }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  onPointerRendererChange(wake: () => void) {
    this.wakePointer = wake;
    return () => { this.wakePointer = undefined; };
  }

  connectPointerRenderer(request: () => void) {
    this.pointerRenderer = request;
    if (this.pointerMoving) request();
    return () => {
      if (this.pointerRenderer !== request) return;
      this.pointerRenderer = undefined;
      if (this.pointerMoving) this.wakePointer?.();
    };
  }

  requestPointerFrame() {
    if (!this.pointerRenderer) return false;
    this.pointerRenderer();
    return true;
  }

  setGeometry(viewport: CameraViewport) {
    this.viewport = viewport;
    this.publish(this.position, true);
  }

  setAccess(blocked: boolean, reduced: boolean) {
    if (blocked || (reduced && this.pointerMoving)) this.hold();
    this.blocked = blocked;
    this.reduced = reduced;
  }

  steer(target: Point, time: number) {
    if (this.blocked || this.reduced) return;
    const next = { x: clamp(target.x) || 0, y: clamp(target.y) || 0 };
    const pointer = this.pointer;
    if (pointer && !pointer.paused && same(next, this.target)) return;
    if (!pointer && same(this.position, next) && same(this.velocity, origin)) return;
    const at = Math.max(time, pointer?.at ?? time);
    const position = this.position;
    const pose = pointer ? samplePointer(pointer, this.target, at) : { position, follow: position, lead: position };
    this.pointer = { pose, at, paused: false };
    this.target = next;
    this.source = 'pointer';
  }

  pausePointer(time: number) {
    const pointer = this.pointer;
    if (!pointer || pointer.paused) return;
    const at = Math.max(time, pointer.at);
    const pose = samplePointer(pointer, this.target, at);
    // Controls and pointer exit stop accepting input, not the trajectory.
    // Finish at the last assigned target with continuous braking.
    this.pointer = { pose, at, paused: true };
  }

  hold() {
    this.pointer = undefined;
    this.target = this.position;
    this.velocity = origin;
    this.source = 'idle';
  }

  dragTo(target: Point) { this.aim(target, 'drag'); }

  // A short continuation along the last finger motion, bounded in both
  // magnitude and aperture. The same critically damped spring brakes it.
  releaseDrag(releaseVelocity: Point) {
    if (this.source !== 'drag' || this.reduced || this.blocked) return;
    const length = Math.hypot(releaseVelocity.x, releaseVelocity.y);
    const gain = length ? Math.min(.12, .10 / length) : 0;
    this.dragTo({ x: this.target.x + gain * releaseVelocity.x,
      y: this.target.y + gain * releaseVelocity.y });
  }

  stepBy(difference: Point) {
    const base = this.source === 'keys' ? this.target : this.position;
    this.aim({ x: base.x + difference.x, y: base.y + difference.y }, 'keys');
  }

  center(immediate = false) {
    if (immediate) {
      this.hold();
      this.publish(origin);
      this.target = origin;
      return;
    }
    this.aim(origin, 'return');
  }

  advance(seconds: number) {
    if (!this.moving || this.pointerMoving || seconds <= 0) return;
    const dt = Math.min(seconds, .05);
    const rate = this.source === 'drag' ? dragRate : returnRate;
    const [x, vx] = spring(this.position.x, this.velocity.x, this.target.x, dt, rate);
    const [y, vy] = spring(this.position.y, this.velocity.y, this.target.y, dt, rate);
    this.velocity = { x: vx, y: vy };
    if (Math.hypot(this.target.x - x, this.target.y - y) <= settled && Math.hypot(vx, vy) <= .012) {
      this.publish(this.target);
      this.hold();
    } else this.publish({ x, y });
  }

  advancePointer(time: number) {
    const pointer = this.pointer;
    if (!pointer) return;
    const at = Math.max(time, pointer.at);
    const pose = samplePointer(pointer, this.target, at);
    const { position, follow, lead } = pose;
    this.pointer = { ...pointer, pose, at };
    this.velocity = { x: pointerRate * (follow.x - position.x), y: pointerRate * (follow.y - position.y) };
    const acceleration = pointerRate ** 2 * Math.hypot(
      (lead.x - follow.x) - (follow.x - position.x),
      (lead.y - follow.y) - (follow.y - position.y),
    );
    if (Math.hypot(this.target.x - position.x, this.target.y - position.y) <= .00015 &&
      Math.hypot(this.velocity.x, this.velocity.y) <= .004 && acceleration <= .065) {
      this.publish(this.target);
      this.hold();
    } else this.publish(position);
  }

  private aim(target: Point, source: 'drag' | 'keys' | 'return') {
    if (this.blocked) return;
    this.pointer = undefined;
    this.target = { x: clamp(target.x) || 0, y: clamp(target.y) || 0 };
    this.source = source;
    if (this.reduced || (same(this.position, this.target) && same(this.velocity, origin))) {
      this.publish(this.target);
      this.hold();
    }
  }

  private publish(position: Point, refresh = false) {
    if (!refresh && same(position, this.position)) return;
    this.position = position;
    this.view = cameraView(this.lens, this.viewport, position);
    for (const listener of this.listeners) listener();
  }
}
