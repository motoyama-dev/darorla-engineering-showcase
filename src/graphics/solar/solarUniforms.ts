import type { ShaderMaterial } from 'three';

export function updateSolarUniforms(material: ShaderMaterial, radius: number, time: number, detail?: 0 | 1) {
  // React Three Fiber copies the uniform wrappers supplied as JSX props.
  // Frame values belong to the mounted material Three.js is about to render.
  const uniforms = material.uniforms;
  uniforms.uRadius.value = radius;
  uniforms.uTime.value = time;
  if (detail !== undefined) uniforms.uDetail.value = detail;
}
