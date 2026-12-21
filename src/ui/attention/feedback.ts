/** Separate optical feedback channel: never an activation and never changes hit testing.
 * Coordinates are deliberately omitted; input is the already validated R35 contact.
 */
import type { AttentionInput } from './events';
export type DecorativeTap = Readonly<{input: Extract<AttentionInput,'mouse'|'touch'|'pen'>}>;
const listeners=new Set<(tap:DecorativeTap)=>void>();
export function subscribeDecorativeTap(listener:(tap:DecorativeTap)=>void){
  listeners.add(listener);return()=>{listeners.delete(listener);};
}
export function emitDecorativeTap(tap:DecorativeTap){
  const value=Object.freeze({...tap});
  for(const listener of listeners)try{listener(value);}catch{/* optional audio consumer */}
}
