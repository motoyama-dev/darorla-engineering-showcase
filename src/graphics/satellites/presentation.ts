import type { Axes, Vec3 } from '../solar/astronomy';

export type FocusBody = {
  id: number;
  center: Vec3;
  radius: number;
  shape: readonly [number, number, number];
  axes: Axes;
  light: Vec3;
  color: string;
};
export type FocusScene = { width: number; height: number; bodies: FocusBody[]; guides: Vec3[][]; rings: Vec3[][] };
export function guideSegments(tracks: readonly Vec3[][]) {
  return tracks.flatMap(track => track.slice(1).flatMap((point,index) => [track[index],point]));
}
