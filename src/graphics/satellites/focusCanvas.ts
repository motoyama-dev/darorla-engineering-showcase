import { bounded, TAU } from '../solar/astronomy';
import type { FocusBody, FocusScene } from './presentation';

export type SurfaceSources = Map<number, HTMLImageElement>;
export type FocusRenderer = { draw: (scene: FocusScene, dpr: number) => void; dispose: () => void };

export async function loadSurface(path: string) {
  const image = new Image();
  image.src = path;
  await image.decode();
  return image;
}

type Raster = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; buffer: ImageData; normals: Float32Array };
function raster(size: number): Raster {
  const canvas = document.createElement('canvas');
  canvas.height = canvas.width = size;
  const ctx = canvas.getContext('2d')!;
  const buffer = ctx.createImageData(size,size);
  const normals = new Float32Array(size * size * 3);
  const r = (size - 2) / 2;
  for (let i = 0; i < size*size; i++) {
    const x = (i % size + .5 - size/2) / r;
    const y = (size/2 - .5 - Math.floor(i / size)) / r;
    const dist = Math.hypot(x,y);
    const alpha = bounded(.5 + (1-dist)*r,0,1);
    buffer.data[i*4+3] = 255 * alpha;
    if (alpha) normals.set([x,y,Math.sqrt(Math.max(0,1-dist**2))],i*3);
  }
  return { canvas,ctx,buffer,normals };
}

function readPixels(sources: SurfaceSources) {
  const sheet = document.createElement('canvas');
  sheet.width = 512;
  sheet.height = 256;
  const ctx = sheet.getContext('2d', {willReadFrequently:true})!;
  return new Map(Array.from(sources, ([id,img]) => {
    ctx.clearRect(0,0,sheet.width,sheet.height);
    ctx.drawImage(img,0,0,sheet.width,sheet.height);
    return [id,ctx.getImageData(0,0,sheet.width,sheet.height)];
  }));
}

function paintSurface(raster: Raster, map: ImageData, body: FocusBody) {
  const {buffer,normals} = raster;
  const {shape:[,,angle], axes:[a,b,c], light:[litX,litY,litZ]} = body;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const pixels = map.data, output = buffer.data;
  for (let i = 0, n = 0; i < output.length; i += 4, n += 3) {
    if (!output[i+3]) continue;
    const nx = normals[n], ny = normals[n+1], z = normals[n+2];
    const x = nx * cos - ny * sin, y = nx*sin + ny*cos;
    const u = Math.atan2(x*c[0]+y*c[1]+z*c[2], -(x*a[0]+y*a[1]+z*a[2])) / TAU;
    const lat = .5 - Math.asin(bounded(x*b[0]+y*b[1]+z*b[2],-1,1)) / Math.PI;
    const col = (u - Math.floor(u)) * map.width, row = lat * (map.height-1);
    const xi = Math.floor(col), yi = Math.floor(row), f = col - xi, g = row - yi;
    const right = (xi+1) % map.width, below = Math.min(yi+1,map.height-1);
    const lum = bounded((x*litX + y*litY + z*litZ + .13)/1.07,0,1);
    const lighting = (.45 + .57 * lum**.74) * (.80 + .20 * Math.sqrt(z));
    for (let channel=0; channel<3; channel++) {
      const top = pixels[4*(yi*map.width+xi)+channel]*(1-f) + pixels[4*(yi*map.width+right)+channel]*f;
      const bot = pixels[4*(below*map.width+xi)+channel]*(1-f) + pixels[4*(below*map.width+right)+channel]*f;
      const haze = body.id === 606 ? (1-z)**2 * [.40,.22,.085][channel]*30 : 0;
      output[i+channel] = lighting * (top*(1-g) + bot*g) + haze;
    }
  }
  raster.ctx.putImageData(buffer,0,0);
}

function trackLines(ctx: CanvasRenderingContext2D, tracks: FocusScene['guides'], color: string, near?: boolean) {
  ctx.strokeStyle = color;
  ctx.beginPath();
  for (const ring of tracks) for (let i = 1; i < ring.length; i++) {
    const [x,y,z] = ring[i-1], [nx,ny,nz] = ring[i];
    if (near !== undefined && ((z+nz) >= 0) !== near) continue;
    ctx.moveTo(x,y);
    ctx.lineTo(nx,ny);
  }
  ctx.stroke();
}

export function canvasFocus(canvas: HTMLCanvasElement, sources: SurfaceSources, economy: boolean): FocusRenderer {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D недоступен');
  const textures = readPixels(sources);
  const rasters = new Map<number,Raster>();
  return {
    draw(scene,dpr) {
      const {width,height,bodies,guides,rings} = scene;
      const w = Math.ceil(width*dpr), h = Math.ceil(height*dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      ctx.setTransform(w/width,0,0,h/height,0,0);
      ctx.clearRect(0,0,width,height);
      ctx.lineWidth = .68;
      trackLines(ctx,guides,'rgba(140,168,189,.40)');
      trackLines(ctx,rings,'rgba(218,187,142,.47)',false);
      for (const body of bodies) {
        const {center:[x,y],radius,id,shape:[sx,sy,angle]} = body;
        const map = textures.get(id);
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(-angle);
        if (map) {
          const size = Math.max(10,Math.min(economy ? 96 : 174,Math.ceil(radius*dpr*2/4)*4));
          let sprite = rasters.get(id);
          if (!sprite || sprite.canvas.width !== size) {
            sprite = raster(size);
            rasters.set(id,sprite);
          }
          paintSurface(sprite,map,body);
          const r = radius * size / (size-2);
          ctx.drawImage(sprite.canvas,-r*sx,-r*sy,2*r*sx,2*r*sy);
        } else {
          ctx.fillStyle=body.color;
          ctx.beginPath();
          ctx.ellipse(0,0,radius*sx,radius*sy,0,0,TAU);
          ctx.fill();
        }
        ctx.restore();
      }
      trackLines(ctx,rings,'rgba(218,187,142,.55)',true);
    },
    dispose() { rasters.clear(); textures.clear(); },
  };
}
