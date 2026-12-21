/** R31, resolution policy only; never changes the authored layout or clock. */
export const detailSunPath='/art/solar/detail/sun-photosphere.webp';
export const lodBlend=(value:number,low:number,high:number)=>{
 const t=Math.max(0,Math.min(1,(value-low)/(high-low)));return t*t*(3-2*t);
};
export const mobileDetailLevel=(relative:number)=>relative>=7?2:relative>=2.6?1:0;
export const detailGuideSteps=(relative:number,base:number)=>relative>=8?base*6:relative>=2?base*3:base;
export type ClipRect={left:number;top:number;right:number;bottom:number};
export function intersects(rect:ClipRect,x:number,y:number,rx:number,ry=rx){
 return x+rx>=rect.left&&x-rx<=rect.right&&y+ry>=rect.top&&y-ry<=rect.bottom;
}
export function transformedClip(width:number,height:number,t:{a:number;d:number;e:number;f:number}):ClipRect{
 return {left:-t.e/t.a,top:-t.f/t.d,right:(width-t.e)/t.a,bottom:(height-t.f)/t.d};
}
export type SphereTile={size:number;x:number;y:number;width:number;height:number};
/** Screen-space virtual sphere with a clipped, quantized sampling rectangle.
 * The tile is rendered again from the spherical UVs, not an enlarged bitmap.
 * Budget is in sampled pixels, independent of virtual full sphere diameter. */
export function sphereTile(diameter:number,rx:number,ry:number,x:number,y:number,angle:number,clip:ClipRect,budget:number):SphereTile|null{
 if(!intersects(clip,x,y,Math.hypot(rx,ry),Math.hypot(rx,ry)))return null;
 const c=Math.cos(angle),s=Math.sin(angle);
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 for(const a of [clip.left,clip.right])for(const b of [clip.top,clip.bottom]){
  const dx=a-x,dy=b-y,u=.5+(.5*(dx*c+dy*s))/rx,v=.5+(.5*(-dx*s+dy*c))/ry;
  left=Math.min(left,u);right=Math.max(right,u);top=Math.min(top,v);bottom=Math.max(bottom,v);
 }
 left=Math.max(0,left);right=Math.min(1,right);top=Math.max(0,top);bottom=Math.min(1,bottom);
 if(right<=left||bottom<=top)return null;
 const area=(right-left)*(bottom-top);
 const desired=Math.max(18,Math.min(diameter,4096,Math.sqrt(budget/Math.max(.00001,area))));
 // Bucket changes are small near the lower limit and ~6% at deep zoom.
 const size=Math.max(18,Math.floor(desired/Math.max(6,Math.floor(desired*.055)))*Math.max(6,Math.floor(desired*.055)));
 const tile=8,pad=3/size;
 const lo=(n:number)=>Math.max(0,Math.floor((n-pad)*size/tile)*tile);
 const hi=(n:number)=>Math.min(size,Math.ceil((n+pad)*size/tile)*tile);
 const ix=lo(left),iy=lo(top),w=hi(right)-ix,h=hi(bottom)-iy;
 return w>0&&h>0?{size,x:ix,y:iy,width:w,height:h}:null;
}
