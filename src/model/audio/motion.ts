/** Passive input observer; never consumes/captures a pointer or alters gesture semantics.
 * A multitouch gesture is represented by the one fastest observed finger, not a sum.
 * No raw positions leave this module and no work runs when input is idle.
 */
export const motionInterval=32;
export const motionIdle=140;
export const motionDuration=4;
export const motionPeak=.045;
const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v));
type Sample={x:number;y:number;t:number;speed:number};
export function speedIntensity(speed:number){
  // px/s: very gentle drift is audible, brisk motion grows sublinearly, then saturates.
  return Math.sqrt(clamp((speed-16)/1250,0,1));
}
export class MotionInput{
  private contacts=new Map<number,Sample>();
  private mouse:Sample|undefined;
  private lastEmit=-Infinity;
  private idle?:ReturnType<typeof setTimeout>;
  constructor(private readonly deliver:(level:number)=>void,private readonly allowed:()=>boolean){}
  down(id:number,x:number,y:number,t:number,mouse:boolean){
    if(!this.allowed())return;
    if(mouse)this.mouse={x,y,t,speed:0};
    else this.contacts.set(id,{x,y,t,speed:0});
  }
  move(id:number,x:number,y:number,t:number,mouse:boolean){
    if(!this.allowed()){this.reset();return;}
    const old=mouse?this.mouse:this.contacts.get(id);
    if(!mouse&&!old)return;
    const dt=old?Math.max(8,t-old.t):0;
    const speed=old&&dt<280?Math.min(3200,Math.hypot(x-old.x,y-old.y)*1000/dt):0;
    const sample={x,y,t,speed};
    if(mouse)this.mouse=sample;else this.contacts.set(id,sample);
    if(t-this.lastEmit>=motionInterval){
      this.lastEmit=t;
      const effective=mouse?speed:Math.max(...Array.from(this.contacts.values(),s=>t-s.t<100?s.speed:0));
      this.deliver(speedIntensity(effective));
    }
    clearTimeout(this.idle);
    this.idle=setTimeout(()=>{this.lastEmit=-Infinity;this.deliver(0);},motionIdle);
  }
  up(id:number,mouse:boolean){
    if(mouse)return; // mouse continues moving with no buttons down
    this.contacts.delete(id);
    if(!this.contacts.size){clearTimeout(this.idle);this.lastEmit=-Infinity;this.deliver(0);}
  }
  reset(){
    this.contacts.clear();this.mouse=undefined;this.lastEmit=-Infinity;clearTimeout(this.idle);this.deliver(0);
  }
}
export function observeMotion(root:HTMLElement,deliver:(level:number)=>void,allowed:()=>boolean){
  const input=new MotionInput(deliver,allowed);
  const inside=(e:PointerEvent)=>e.composedPath().includes(root);
  const mouse=(e:PointerEvent)=>e.pointerType==='mouse';
  const down=(e:PointerEvent)=>{if(inside(e))input.down(e.pointerId,e.clientX,e.clientY,performance.now(),mouse(e));};
  const move=(e:PointerEvent)=>{if(inside(e))input.move(e.pointerId,e.clientX,e.clientY,performance.now(),mouse(e));else if(mouse(e))input.reset();};
  const up=(e:PointerEvent)=>input.up(e.pointerId,mouse(e));
  const cancel=(e:PointerEvent)=>{if(mouse(e))input.reset();else input.up(e.pointerId,false);};
  const leave=(e:PointerEvent)=>{if(mouse(e)&&!e.relatedTarget)input.reset();};
  const reset=()=>input.reset();
  const options={capture:true,passive:true} as const;
  window.addEventListener('pointerdown',down,options);window.addEventListener('pointermove',move,options);
  window.addEventListener('pointerup',up,options);window.addEventListener('pointercancel',cancel,options);
  window.addEventListener('pointerout',leave,options);window.addEventListener('blur',reset);
  document.addEventListener('visibilitychange',reset);
  return()=>{window.removeEventListener('pointerdown',down,options);window.removeEventListener('pointermove',move,options);window.removeEventListener('pointerup',up,options);window.removeEventListener('pointercancel',cancel,options);window.removeEventListener('pointerout',leave,options);window.removeEventListener('blur',reset);document.removeEventListener('visibilitychange',reset);input.reset();};
}
