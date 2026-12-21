export type Vec3 = readonly [number, number, number];
export type Axes = readonly [Vec3, Vec3, Vec3];
export const TAU = 2 * Math.PI;
export const radians = (degrees: number) => degrees * Math.PI / 180;
export const bounded = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
