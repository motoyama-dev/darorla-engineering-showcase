import * as THREE from 'three';
import type { FocusRenderer, SurfaceSources } from './focusCanvas';
import { guideSegments, type FocusScene } from './presentation';

const vertex = `
varying vec2 vDisc;
void main() {
  vDisc = uv * 2. - 1.;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

const fragment = `
varying vec2 vDisc;
uniform sampler2D uMap;
uniform vec3 uTint, uLight;
uniform mat3 uAxes;
uniform float uAngle;
uniform bool uMapReady, uHaze;
void main() {
  float r = length(vDisc);
  float width = fwidth(r);
  float alpha = 1. - smoothstep(1. - width, 1., r);
  if (alpha <= 0.) discard;
  vec2 xy = vDisc * mat2(cos(uAngle), -sin(uAngle), sin(uAngle), cos(uAngle));
  float z = sqrt(max(0., 1. - r*r));
  vec3 local = vec3(xy, z) * uAxes;
  float u = atan(local.z, -local.x) / 6.28318530718;
  float v = .5 + asin(clamp(local.y, -1., 1.)) / 3.14159265359;
  vec3 base = uMapReady ? texture2D(uMap, vec2(fract(u), v)).rgb : uTint;
  float direct = pow(clamp((dot(vec3(xy,z), uLight) + .13) / 1.07, 0., 1.), .74);
  vec3 haze = uHaze ? vec3(.085,.038,.009) * (1. - z)*(1. - z) : vec3(0.);
  gl_FragColor = vec4(base * pow((.45 + .57 * direct) * (.80 + .20 * sqrt(z)), 2.2) + haze, alpha);
  #include <colorspace_fragment>
}
`;

function linework(color: number, opacity: number) {
  const line = new THREE.LineSegments(new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({color,opacity,transparent:true,depthWrite:false}));
  line.frustumCulled = false;
  return line;
}

export function webglFocus(canvas: HTMLCanvasElement, sources: SurfaceSources): FocusRenderer {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:true, powerPreference:'low-power' });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0,1,1,0,1,2500);
  camera.position.z=1200;
  const globe = new THREE.PlaneGeometry(2,2);
  const guides = linework(0x8ca8bd,.40), rings = linework(0xdabb8e,.55);
  guides.renderOrder=-4;
  rings.renderOrder=-3;
  scene.add(guides,rings);
  const textures = new Map(Array.from(sources, ([id,image]) => {
    const texture = new THREE.Texture(image);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.needsUpdate = true;
    return [id,texture];
  }));
  const meshes = new Map<number,THREE.Mesh<THREE.PlaneGeometry,THREE.ShaderMaterial>>();
  let savedGuides: FocusScene['guides'] | undefined;
  let width=0, height=0, density=0;
  const vector = new THREE.Vector3();
  const setTracks = (layer: typeof guides, tracks: FocusScene['guides'], backdrop: boolean) => {
    const points = guideSegments(tracks).map(([x,y,z]) =>
      new THREE.Vector3(x,height-y,backdrop ? -900 : z));
    const before = layer.geometry;
    layer.geometry = new THREE.BufferGeometry().setFromPoints(points);
    before.dispose();
  };
  return {
    draw(frame,dpr) {
      if (width!==frame.width || height!==frame.height || density!==dpr) {
        width=frame.width; height=frame.height; density=dpr;
        renderer.setPixelRatio(density);
        renderer.setSize(width,height,false);
        camera.right=width; camera.top=height; camera.updateProjectionMatrix();
        savedGuides=undefined;
      }
      if (savedGuides!==frame.guides) {
        setTracks(guides,frame.guides,true);
        setTracks(rings,frame.rings,false);
        savedGuides=frame.guides;
      }
      frame.bodies.forEach((body,index) => {
        let mesh=meshes.get(body.id);
        if (!mesh) {
          const texture=textures.get(body.id);
          const uniforms = { uMap:{value:texture ?? null}, uMapReady:{value:!!texture},
            uTint:{value:new THREE.Color(body.color)}, uAngle:{value:0}, uAxes:{value:new THREE.Matrix3()},
            uLight:{value:new THREE.Vector3()},uHaze:{value:body.id===606} };
          mesh = new THREE.Mesh(globe,new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
            uniforms,transparent:true,toneMapped:false}));
          mesh.frustumCulled=false;
          scene.add(mesh);
          meshes.set(body.id,mesh);
        }
        const {center:[x,y,z],radius,shape:[sx,sy,angle],axes:[a,b,c]}=body;
        mesh.position.set(x,height-y,z);
        mesh.rotation.z=angle;
        mesh.scale.set(radius*sx,radius*sy,1);
        mesh.renderOrder=index;
        mesh.material.uniforms.uAngle.value=angle;
        mesh.material.uniforms.uLight.value.copy(vector.set(...body.light));
        mesh.material.uniforms.uAxes.value.set(a[0],b[0],c[0],a[1],b[1],c[1],a[2],b[2],c[2]);
      });
      renderer.render(scene,camera);
      canvas.dataset.drawCalls=String(renderer.info.render.calls);
    },
    dispose() {
      for (const mesh of meshes.values()) mesh.material.dispose();
      for (const texture of textures.values()) texture.dispose();
      globe.dispose();
      for (const layer of [guides,rings]) { layer.geometry.dispose(); layer.material.dispose(); }
      renderer.dispose();
      queueMicrotask(() => { if (!canvas.isConnected) renderer.forceContextLoss(); });
    },
  };
}
