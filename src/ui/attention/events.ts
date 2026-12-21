/** ART-06 semantic boundary. No audio, analytics, raw coordinates or user data. */
export type AttentionInput = 'mouse' | 'touch' | 'pen' | 'keyboard' | 'system';
export type AttentionKind = 'space' | 'portal' | 'plaque' | 'planetarium' | 'celestial' | 'navigation' | 'control' | 'drag' | 'area';
export type AttentionPhase = 'enter' | 'leave' | 'focus' | 'blur' | 'press' | 'release' | 'activation' | 'cancel' | 'open' | 'close';
export type AttentionEvent = Readonly<{
  phase: AttentionPhase; contextId: string; kind: AttentionKind; input: AttentionInput;
  action: 'observe' | 'navigate' | 'select' | 'operate' | 'drag' | 'area';
}>;
const subscriptions = new Set<(event: AttentionEvent) => void>();
export function subscribeAttention(listener: (event: AttentionEvent) => void): () => void {
  subscriptions.add(listener);
  return () => { subscriptions.delete(listener); };
}
export function emitAttention(event: AttentionEvent) {
  const snapshot = Object.freeze({ ...event });
  for (const listener of subscriptions) {
    // An optional consumer must never interfere with navigation or gestures.
    try { listener(snapshot); } catch { /* isolated subscriber */ }
  }
  // An unprivileged semantic event is also available for DOM integrations/QA.
  window.dispatchEvent(new CustomEvent('darorla:attention', { detail: snapshot }));
}
export type CelestialHit = { id: number; color: string };
const hitTests = new WeakMap<Element, (x: number, y: number) => CelestialHit | undefined>();
export function registerCelestialHitTest(element: Element, hit: (x: number, y: number) => CelestialHit | undefined) {
  hitTests.set(element, hit);
  return () => { hitTests.delete(element); };
}
export function celestialHit(element: Element, x: number, y: number) {
  return hitTests.get(element)?.(x, y);
}
/** Only the existing canvas selection handler may confirm its own action. */
export function confirmCelestialSelection(element: Element, id: number, pointerId: number) {
  element.dispatchEvent(new CustomEvent('darorla:celestial-selection', { bubbles: true, detail: { id, pointerId } }));
}
