import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { Euler, PerspectiveCamera, Vector3 } from 'three';
import ts from 'typescript';

const temporary = mkdtempSync(join(tmpdir(), 'darorla-camera-'));
after(() => rmSync(temporary, { recursive: true, force: true }));
const require = createRequire(import.meta.url);
// Keep the source directory hierarchy: navigation now imports the mobile
// zoom controller from ../solar/mobileSolar. No runtime code is stubbed.
for (const name of ['spatial/camera', 'spatial/navigation', 'solar/mobileSolar']) {
  const file = new URL(`../src/graphics/${name}.ts`, import.meta.url);
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  mkdirSync(join(temporary, name.split('/')[0]), { recursive: true });
  writeFileSync(join(temporary, name + '.js'), outputText);
}
const { cameraView, cameraApertureGain, coverScale, liftPoint, origin, planeMatrix, projectPoint } = require(join(temporary, 'spatial/camera.js'));
const { pointerTarget, SpatialNavigation } = require(join(temporary, 'spatial/navigation.js'));

const lens = { distance: 12, fov: 43 };
const sizes = [[2560,1440],[1920,1080],[1366,768],[1024,768],[768,1024],[430,932],
  [390,844],[360,800],[320,568],[844,390],[932,430]];
const edges = [[1,0],[-1,0],[0,-1],[0,1]];
const near = (a, b, tolerance = 1e-7) => assert.ok(Math.abs(a - b) < tolerance, `${a} ≠ ${b}`);
const viewport = (width, visibleHeight, compact = width < 940) => ({
  width, height: Math.max(visibleHeight, compact ? 1100 : 950), visibleHeight, compact,
});

function state(size = viewport(1366, 768), reduced = false) {
  const camera = new SpatialNavigation(lens);
  camera.setGeometry(size);
  camera.setAccess(false, reduced);
  times.set(camera, 0);
  return camera;
}
const times = new WeakMap();
function steer(camera, target) {
  camera.steer(target, times.get(camera));
}
function tick(camera, seconds, fps = 60) {
  for (let i = 0; i < Math.round(seconds * fps); i++) {
    const time = times.get(camera) + 1000 / fps;
    times.set(camera, time);
    if (camera.pointerMoving) camera.advancePointer(time);
    else camera.advance(1 / fps);
  }
}

test('Every viewport starts at its original screen coordinates', () => {
  for (const [w, h] of sizes) {
    const camera = state(viewport(w, h));
    assert.deepEqual(camera.position, origin);
    for (const [x, y] of [[0,0],[w / 2,h / 2],[w,h]]) {
      for (const z of [-29,-15,-.5,.3]) {
        const screen = projectPoint(camera.view, liftPoint(camera.view, x, y, z));
        near(screen.x, x);
        near(screen.y, y);
      }
    }
    assert.equal(camera.moving, false);
  }
});

test('A bounded dead zone and diagonals assign a signed target', () => {
  assert.deepEqual(pointerTarget(.18, -.18), origin);
  assert(pointerTarget(.191, 0).x > 0 && pointerTarget(.191, 0).x < .001);
  for (const [x, y] of edges) assert.deepEqual(pointerTarget(x, y), {x,y});
  for (const [x, y] of [[1,1],[1,-1],[-1,1],[-1,-1]]) {
    const diagonal = pointerTarget(x, y);
    near(Math.hypot(diagonal.x, diagonal.y), 1);
    assert.equal(Math.sign(diagonal.x), x);
    assert.equal(Math.sign(diagonal.y), y);
  }
});

test('Center, right, center, left, center, up, center, down and center at 30, 60 and 120 Hz', () => {
  for (const fps of [30,60,120]) {
    const camera = state();
    for (const [x, y] of edges) {
      steer(camera, pointerTarget(x,y));
      tick(camera, .65, fps);
      assert(Math.hypot(camera.position.x,camera.position.y) > .6 && !camera.centered);
      tick(camera, 2, fps);
      assert.deepEqual(camera.position, {x,y});
      steer(camera, pointerTarget(0,0));
      assert.deepEqual(camera.target, origin);
      tick(camera, .65, fps);
      assert(Math.hypot(camera.position.x,camera.position.y) < .30 && !camera.centered);
      tick(camera, 2, fps);
      assert.deepEqual(camera.position, origin);
      assert.equal(camera.view.yaw, 0);
      assert.equal(camera.view.pitch, 0);
      assert.equal(camera.moving, false);
    }
  }
});

test('Edge hold does not accumulate and caps the angular aperture on every viewport', () => {
  for (const [w, h] of sizes) {
    const camera = state(viewport(w,h));
    const target = pointerTarget(1,-1);
    steer(camera, target);
    tick(camera, 3);
    const view = camera.view;
    tick(camera, 4);
    assert.equal(camera.view, view);
    assert.deepEqual(camera.position, target);
    assert(view.yaw <= .075 * cameraApertureGain);
    assert(Math.abs(view.pitch) <= .046 * cameraApertureGain);
  }
});

test('Analytic smoothing is rate independent at equal elapsed time', () => {
  const states = [30,60,120].map(fps => {
    const camera = state();
    steer(camera, { x: .9, y: -.45 });
    tick(camera, .4, fps);
    return camera;
  });
  for (const camera of states.slice(1)) {
    near(camera.position.x, states[0].position.x);
    near(camera.position.y, states[0].position.y);
    near(camera.velocity.x, states[0].velocity.x);
  }
});

test('Fast reversals respect bounds and settle without retained motion', () => {
  const camera = state();
  for (const [x, y] of [[1,1],[-1,1],[-1,-1],[1,-1],[0,0]]) {
    steer(camera, pointerTarget(x,y));
    tick(camera, .1);
    assert(Math.hypot(camera.position.x,camera.position.y) <= 1);
  }
  tick(camera, 2.5);
  assert.deepEqual(camera.position, origin);
  assert.deepEqual(camera.velocity, origin);
});

test('Pointer exit and control hover preserve the last assigned target; reentry is continuous', () => {
  const camera = state();
  steer(camera, {x:1,y:0});
  tick(camera, .45);
  const position = camera.position;
  const velocity = camera.velocity;
  camera.pausePointer(times.get(camera));
  const target = camera.target;
  assert.deepEqual(target, {x:1,y:0});
  assert.deepEqual(camera.velocity, velocity);
  assert.deepEqual(camera.position, position);
  tick(camera, .1);
  assert(camera.position.x > position.x);
  assert(camera.velocity.x > 0 && camera.velocity.x < velocity.x);
  camera.pausePointer(times.get(camera));
  assert.deepEqual(camera.target, target);
  tick(camera, 2.5);
  assert.deepEqual(camera.position, target);
  steer(camera, {x:-1,y:0});
  assert.deepEqual(camera.position,target);
  tick(camera, .0167);
  assert(camera.position.x > .99);
  tick(camera,2.5);
  assert.deepEqual(camera.position,{x:-1,y:0});
  assert.deepEqual(camera.velocity, origin);
  camera.setAccess(true,false);
  camera.dragTo({x:-1,y:1});
  tick(camera, .5);
  assert.deepEqual(camera.position, {x:-1,y:0});
  camera.center(true);
  assert.deepEqual(camera.position, origin);
});

test('Focusing the exit control does not cancel an explicit recenter after a touch gesture', () => {
  const camera = state(viewport(390,844));
  camera.dragTo({x:.4,y:-.5});
  tick(camera,.6);
  camera.center();
  camera.pausePointer(times.get(camera));
  tick(camera,2.5);
  assert.deepEqual(camera.position,origin);
});

test('Repeated touch, cancellation, keyboard, and reduced-motion control use the same targets', () => {
  const camera = state(viewport(390,844));
  camera.dragTo({x:.5,y:-.6});
  tick(camera, .15);
  const position = camera.position;
  camera.hold();
  tick(camera, .4);
  assert.deepEqual(camera.position, position);
  camera.dragTo({x:2,y:.2});
  tick(camera, 1.5);
  assert.deepEqual(camera.position, {x:1,y:.2});
  camera.setAccess(false,true);
  steer(camera, {x:-1,y:0});
  assert.deepEqual(camera.position, {x:1,y:.2});
  camera.stepBy({x:-.2,y:0});
  assert.deepEqual(camera.position, {x:.8,y:.2});
  camera.center();
  assert.deepEqual(camera.position, origin);
});

test('Viewport and orientation changes recalculate optics without losing the input position', () => {
  const camera = state(viewport(390,844));
  camera.dragTo({x:.8,y:-.4});
  tick(camera, 1.5);
  const previous = camera.view;
  camera.setGeometry({ ...viewport(844,390), height: 890 });
  assert.deepEqual(camera.position, {x:.8,y:-.4});
  assert.notEqual(camera.view.focal, previous.focal);
  assert.notEqual(camera.view.yaw, previous.yaw);
  steer(camera, origin);
  tick(camera, 2.5);
  assert.deepEqual(camera.position, origin);
});

test('Far and near planes show genuine depth and perspective variation across each plate', () => {
  const view = cameraView(lens, viewport(1366,768), {x:.9,y:-.32});
  const get = (x,y,z) => projectPoint(view, liftPoint(view,x,y,z));
  const nearShift = get(650,400,-.5).x - 650;
  const farShift = get(650,400,-29).x - 650;
  assert(Math.abs(nearShift - farShift) > 12);
  const left = get(250,420,-.5), right = get(1050,420,-.5);
  assert.notEqual(left.depth, right.depth);
  assert(Math.abs((right.x - left.x) - 800) > 1);
  assert(Math.abs(left.y - right.y) > .2);
});

test('The DOM matrix maps the four corners to the Three.js perspective camera including gallery extension', () => {
  for (const [width, height] of sizes) {
    const size = viewport(width, height);
    for (const look of [{x:0,y:0},{x:.85,y:-.63},{x:-.4,y:.75}]) {
      const view = cameraView(lens,size,look);
      const extendedHeight = size.height + 127;
      const three = new PerspectiveCamera(lens.fov, width / size.height, .15, 70);
      three.setViewOffset(width,size.height,0,0,width,extendedHeight);
      three.position.set(view.position[0],view.position[1],lens.distance+view.position[2]);
      three.quaternion.setFromEuler(new Euler(-view.pitch,-view.yaw,0,'YXZ'));
      three.updateMatrixWorld();
      const box = {x:width*.13,y:size.height*.19,w:width*.68,h:size.height*.63};
      for (const z of [-29,-15,-9,-.5,.3,.45]) {
        const m = planeMatrix(view,box,z);
        for (const [x,y] of [[0,0],[box.w,0],[0,box.h],[box.w,box.h]]) {
          const p = new Vector3(...liftPoint(view,box.x+x,box.y+y,z)).project(three);
          const w = m[3]*x+m[7]*y+m[15];
          near(box.x+(m[0]*x+m[4]*y+m[12])/w,(p.x+1)*width/2,1e-6);
          near(box.y+(m[1]*x+m[5]*y+m[13])/w,(1-p.y)*extendedHeight/2,1e-6);
        }
      }
    }
  }
});

test('Subscribers are demand-driven and detached listeners receive no updates', () => {
  const camera = state();
  let count = 0;
  const detach = camera.subscribe(() => count++);
  tick(camera, 1);
  assert.equal(count,0);
  steer(camera, {x:1,y:0});
  tick(camera, .2);
  assert(count>0);
  detach();
  const prior = count;
  tick(camera, .5);
  assert.equal(count,prior);
});

test('Mouse input splits the elapsed interval at its timestamp without publishing twice', () => {
  const single = state();
  const divided = state();
  for (const camera of [single, divided]) {
    camera.steer({x:1,y:0}, 100);
    if (camera === divided) camera.advancePointer(120);
    camera.steer({x:-1,y:0}, 141);
    if (camera === divided) camera.advancePointer(160);
    camera.advancePointer(241);
  }
  near(single.position.x, divided.position.x);
  near(single.velocity.x, divided.velocity.x);
});

test('A pointer event arriving at the paint timestamp still publishes that pose', () => {
  const changed = state();
  const unchanged = state();
  for (const camera of [changed, unchanged]) {
    camera.steer({x:1,y:0}, 0);
    camera.advancePointer(50);
  }
  changed.steer({x:-1,y:0}, 100);
  changed.advancePointer(100);
  unchanged.advancePointer(100);
  near(changed.position.x, unchanged.position.x);
  near(changed.velocity.x, unchanged.velocity.x);
});

test('A renderer change leaves the active pointer trajectory available to the fallback', () => {
  const camera = state();
  let render = 0;
  let fallback = 0;
  camera.onPointerRendererChange(() => { fallback++; });
  steer(camera, {x:1,y:0});
  const disconnect = camera.connectPointerRenderer(() => { render++; });
  assert.equal(render, 1);
  assert.equal(camera.requestPointerFrame(), true);
  assert.equal(render, 2);
  camera.advancePointer(90);
  const position = camera.position.x;
  disconnect();
  assert.equal(fallback, 1);
  assert.equal(camera.requestPointerFrame(), false);
  camera.advancePointer(180);
  assert(camera.position.x > position);
});

test('Aperture is exactly 2.5 times the previous angular range in both axes across viewport sizes', () => {
  for (const [w,h] of sizes) {
    const v = viewport(w,h);
    const view = cameraView(lens,v,{x:1,y:1});
    near(view.yaw,2.5*Math.min(.075,Math.atan(w*(v.compact?.10:.115)/view.focal)));
    near(view.pitch,2.5*Math.min(.046,Math.atan(h*(v.compact?.041:.065)/view.focal)));
  }
});

test('Cover plates contain every corner at all edge and diagonal positions, including gallery extension', () => {
  for (const [w,h] of sizes) {
    const v = viewport(w,h);
    for (const x of [-1,-.5,0,.5,1]) for (const y of [-1,-.5,0,.5,1]) {
      const view = cameraView(lens,v,{x,y});
      for (const z of [-29,-22]) for (const extension of [0,127]) {
        const box = {x:0,y:0,w,h:v.height};
        const g = coverScale(view,box,z,v.height+extension,w)+1e-6;
        const left=w*(1-g)/2, top=v.height*(1-g)/2;
        const corners = [[left,top],[left+w*g,top],[left+w*g,top+v.height*g],[left,top+v.height*g]]
          .map(([px,py])=>projectPoint(view,liftPoint(view,px,py,z)));
        for (const p of [{x:0,y:0},{x:w,y:0},{x:w,y:v.height+extension},{x:0,y:v.height+extension}]) {
          for (let i=0;i<4;i++) {
            const a=corners[i], b=corners[(i+1)%4];
            assert((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)>-1e-5);
          }
        }
      }
    }
  }
});

test('Touch release adds at most 0.1 normalized units, settles, and never exceeds aperture', () => {
  const camera = state(viewport(390,844));
  camera.dragTo({x:.5,y:.5});
  tick(camera,.15);
  const position = camera.position;
  camera.releaseDrag({x:100,y:100});
  assert.deepEqual(camera.position,position);
  near(Math.hypot(camera.target.x-.5,camera.target.y-.5),.1);
  tick(camera,1.5);
  assert.deepEqual(camera.position,camera.target);
  const held=camera.position;
  tick(camera,3);
  assert.deepEqual(camera.position,held);
  camera.dragTo({x:.99,y:-.99});
  camera.releaseDrag({x:100,y:-100});
  assert.deepEqual(camera.target,{x:1,y:-1});
});
