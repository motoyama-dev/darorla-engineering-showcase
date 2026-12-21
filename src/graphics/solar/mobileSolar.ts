/** Independent mobile artistic profile. Desktop values remain the r26 defaults. */
import type { BodyId } from './astronomyData';
export const mobileSpin: Partial<Record<BodyId, number>> = {
 sun: 176, mercury: 438, venus: 680, earth: 84, mars: 94,
 jupiter: 44, saturn: 51, uranus: 72, neptune: 66, pluto: 230,
};
export const mobileSolarRate=1.62;
export const mobileFieldProfiles={
 full:{hz:15,solar:[80,40],arcade:[48,36],far:[72,36],corona:[44,44]},
 economy:{hz:11,solar:[56,28],arcade:[32,24],far:[52,28],corona:[32,32]},
} as const;
// ART-05 R31: neutral remains the R30 responsive frame. The ceiling is
// an absolute 48x of the underlying authored orbital projection.
export const MOBILE_ABSOLUTE_MAX_ZOOM=48;
export const mobileMaxZoom=(baseScale:number)=>Math.max(1,MOBILE_ABSOLUTE_MAX_ZOOM/baseScale);
export type ZoomPose={scale:number;x:number;y:number}; // normalized center-relative screen translation
export const neutralZoom:ZoomPose={scale:1,x:0,y:0};
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
export function limitZoom(p:ZoomPose,baseScale:number):ZoomPose{
 const maximum=mobileMaxZoom(baseScale);
 const scale=clamp(Number.isFinite(p.scale)?p.scale:1,1,maximum);
 if(scale===1)return {...neutralZoom};
 // Any point of the framed system, including the extreme edges, can reach
 // the viewport center. Extra travel preserves an off-center pinch anchor.
 const limit=(scale-1)*1.24;
 return {scale,x:clamp(Number.isFinite(p.x)?p.x:0,-limit,limit),y:clamp(Number.isFinite(p.y)?p.y:0,-limit,limit)};
}
/** First enlarge about the projected solar center, then apply the existing
 * gesture transform in normalized stage coordinates. Every renderer uses
 * this same composition; the base is never stored in gesture state. */
export function mobileSolarProjection(p:ZoomPose,center:{x:number;y:number},base:number):ZoomPose{
 const pose=limitZoom(p,base);
 return {scale:base*pose.scale,
  x:pose.x+pose.scale*(1-base)*center.x,
  y:pose.y+pose.scale*(1-base)*center.y};
}
/** Center of the pinch is conserved in normalized stage coordinates. */
export function pinchPose(base:ZoomPose, start:{x:number;y:number}, current:{x:number;y:number}, ratio:number,baseScale:number):ZoomPose{
 const scale=clamp(base.scale*ratio,1,mobileMaxZoom(baseScale)),k=scale/base.scale;
 return limitZoom({scale,x:current.x+(base.x-start.x)*k,y:current.y+(base.y-start.y)*k},baseScale);
}
export class SolarZoom {
 pose:ZoomPose={...neutralZoom};
 engaged=false;
 private responsiveBase=1;
 get baseScale(){return this.responsiveBase;}
 private listeners=new Set<()=>void>();
 private frame=0;
 subscribe(fn:()=>void){this.listeners.add(fn);return ()=>{this.listeners.delete(fn);};}
 set(p:ZoomPose){this.pose=limitZoom(p,this.responsiveBase);for(const cb of this.listeners)cb();}
 setBaseScale(base:number){
  if(base===this.responsiveBase)return;
  // A resize retains neutral 1x, or preserves the user's absolute
  // magnification as far as the new responsive range allows.
  const atMinimum=this.pose.scale===1;
  const absolute=this.pose.scale*this.responsiveBase;
  this.cancel();
  this.responsiveBase=base;
  this.set(atMinimum?neutralZoom:{...this.pose,scale:absolute/base});
 }
 cancel(){if(this.frame)cancelAnimationFrame(this.frame);this.frame=0;}
 reset(immediately=false){
  this.cancel();const from=this.pose;
  if(immediately||from.scale===1){this.set(neutralZoom);return;}
  const start=performance.now();
  const tick=(now:number)=>{const a=Math.min(1,(now-start)/330),q=(1-a)**3;
   this.set({scale:1+(from.scale-1)*q,x:from.x*q,y:from.y*q});
   this.frame=a<1?requestAnimationFrame(tick):0;
  };this.frame=requestAnimationFrame(tick);
 }
}
